import { getAppsScriptUrl } from '../config/api';
import { EXPENSE_CATEGORIES, guessCategoryId } from '../data/categories';
import { compressImage, fileToBase64 } from './imageCompress';

/** Максимальный размер электронного чека (PDF) или фото, принимаемого сканером. */
export const MAX_RECEIPT_FILE_MB = 4;

/** Таймаут запроса к Google Apps Script, мс. */
export const RECEIPT_REQUEST_TIMEOUT_MS = 90_000;

export interface ReceiptVisionItem {
  name: string;
  price: number;
  quantity: number;
  categoryId: string;
  categoryConfidence?: number;
}

export interface ReceiptVisionResult {
  merchant: string;
  date: string;
  total: number;
  fiscalNumber?: string;
  items: ReceiptVisionItem[];
  engine: 'gemini';
  raw?: string;
}

type ProgressFn = (step: string) => void;

const CATEGORY_IDS = EXPENSE_CATEGORIES.map((c) => c.id);

function buildPrompt(): string {
  const categories = EXPENSE_CATEGORIES.map((c) => `${c.id} (${c.label})`).join(', ');
  return [
    'Ты — финансовый OCR-ассистент. Разбирай и бумажные кассовые чеки, и электронные банковские PDF-квитанции (Сбер, Т-Банк, Озон, ОФД, выписки по карте).',
    'Верни ТОЛЬКО валидный JSON без markdown-разметки и пояснений, строго по схеме:',
    '{',
    '  "merchant": "Название магазина, продавца или получателя",',
    '  "date": "YYYY-MM-DD",',
    '  "total": 123.45,',
    '  "fiscalNumber": "ФД/ФП, номер чека или номер операции, либо пустая строка",',
    '  "items": [',
    '    { "name": "Название товара/позиции или описание операции", "price": 12.34, "quantity": 1, "categoryId": "groceries" }',
    '  ]',
    '}',
    'Правила:',
    '1. Разбей чек на отдельные позиции. Сумма всех позиций (price × quantity) должна быть близка к total.',
    '2. Банковские справки по операции (PDF или скриншоты СберБанк Онлайн, Т-Банк и др.) часто не содержат списка товаров — только магазин/получатель, дату и общую сумму. Если детализации по товарам нет или она неполная, ОБЯЗАТЕЛЬНО создай одну общую позицию:',
    '   • name: "Покупка: <магазин/получатель>" (например, "Покупка: AliExpress");',
    '   • price: общая сумма операции (например, 9473), quantity: 1;',
    '   • categoryId: определи по смыслу операции/магазина из справочника (например, AliExpress → trinkets — «Безделушки / Импульсивные покупки»).',
    '   Массив items НИКОГДА не может быть пустым: если товаров нет, верни ровно одну такую позицию на сумму total.',
    '3. Для каждой позиции выбери categoryId СТРОГО из списка: ' + categories + '.',
    '4. Ориентиры: продукты (молоко, хлеб, мясо, овощи, супермаркеты) → groceries; коммуналка/связь → utilities; транспорт/такси/бензин → transport; бытовая химия/посуда → household; чипсы/газировка/сладости → junkfood; бургеры/пицца/шаурма → fastfood; орешки/батончики/печенье → snacks; сувениры/игрушки/аксессуары/маркетплейсы без уточнения (AliExpress и т.п.) → trinkets; кофе на вынос → coffee; алкоголь → alcohol; не уверен → other.',
    '5. Дату приводи к YYYY-MM-DD. Если распознать не удалось — оставь пустую строку.',
    '6. Никакого текста вне JSON.',
  ].join('\n');
}

function normalizeDate(value: unknown): string {
  if (!value) return new Date().toISOString().slice(0, 10);
  const s = String(value).trim();
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const dmy = s.match(/^(\d{1,2})[./](\d{1,2})[./](\d{2,4})/);
  if (dmy) {
    let y = dmy[3];
    if (y.length === 2) y = '20' + y;
    return `${y}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  return new Date().toISOString().slice(0, 10);
}

/** Приводит categoryId от модели к валидному из справочника, иначе угадывает по названию. */
export function normalizeCategoryId(id?: unknown, itemName?: string): string {
  const cid = String(id ?? '').trim();
  if (cid && CATEGORY_IDS.includes(cid)) return cid;
  return itemName ? guessCategoryId(itemName) : 'other';
}

/** Парсинг JSON-ответа модели (устойчив к markdown-обёртке и лишнему тексту). */
export function parseReceiptJson(raw: string, fallbackMerchant?: string): ReceiptVisionResult {
  const cleaned = raw.replace(/```json/gi, '').replace(/```/g, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  const jsonText = start >= 0 && end > start ? cleaned.slice(start, end + 1) : cleaned;

  let parsed: any;
  try {
    parsed = JSON.parse(jsonText);
  } catch (e) {
    throw new Error('Некорректный JSON от модели: ' + (e instanceof Error ? e.message : String(e)));
  }

  const merchant = String(parsed.merchant ?? fallbackMerchant ?? '').trim();
  const rawItems: any[] = Array.isArray(parsed.items) ? parsed.items : [];
  const items: ReceiptVisionItem[] = rawItems
    .map((it) => {
      const name = String(it.name ?? '').trim();
      return {
        name,
        price: Number(it.price ?? it.amount ?? 0) || 0,
        quantity: Number(it.quantity ?? it.qty ?? 1) || 1,
        categoryId: normalizeCategoryId(it.categoryId ?? it.category, name),
        categoryConfidence: typeof it.categoryConfidence === 'number' ? it.categoryConfidence : undefined,
      };
    })
    .filter((it) => it.name || it.price > 0);

  const computedTotal = items.reduce((s, it) => s + it.price * it.quantity, 0);
  const total = Number(parsed.total) || computedTotal;
  if (items.length === 0) {
    items.push({ name: merchant || 'Позиция чека', price: total, quantity: 1, categoryId: 'other' });
  }

  return {
    merchant,
    date: normalizeDate(parsed.date),
    total,
    fiscalNumber: parsed.fiscalNumber ? String(parsed.fiscalNumber) : undefined,
    items,
    engine: 'gemini',
    raw,
  };
}

/**
 * Распознавание чека: PDF передаётся как есть (base64 + application/pdf, без canvas-сжатия),
 * изображение — сжимается на клиенте → relay через Apps Script (без VPN),
 * где GEMINI_API_KEY хранится в PropertiesService → строгий JSON с позициями.
 */
export async function recognizeReceipt(file: File, onProgress?: ProgressFn): Promise<ReceiptVisionResult> {
  const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
  const maxBytes = MAX_RECEIPT_FILE_MB * 1024 * 1024;
  if (file.size > maxBytes) {
    throw new Error(
      `Файл слишком большой (${(file.size / 1024 / 1024).toFixed(1)} МБ). Максимум для чека — ${MAX_RECEIPT_FILE_MB} МБ.`,
    );
  }

  let base64 = '';
  let mimeType = 'image/jpeg';

  if (isPdf) {
    onProgress?.('Чтение электронного PDF-чека…');
    const pdf = await fileToBase64(file);
    base64 = pdf.base64;
    mimeType = 'application/pdf';
  } else {
    onProgress?.('Сжатие изображения…');
    const img = await compressImage(file);
    base64 = img.base64;
    mimeType = img.mimeType || file.type || 'image/jpeg';
  }

  const prompt = buildPrompt();
  const appsScriptUrl = getAppsScriptUrl();
  if (!appsScriptUrl) {
    throw new Error('Не задан URL скрипта в Настройках (Google Apps Script).');
  }

  onProgress?.(isPdf ? 'Разбор PDF-квитанции нейросетью…' : 'Распознавание позиций чека нейросетью…');

  console.info('[ReceiptVision] Отправка запроса в Apps Script', {
    action: 'ocrReceipt',
    mimeType,
    base64Chars: base64.length,
    url: appsScriptUrl,
  });

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), RECEIPT_REQUEST_TIMEOUT_MS);
  let res: Response;
  let rawText = '';
  try {
    res = await fetch(appsScriptUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'ocrReceipt',
        image: base64,
        data: base64,
        mimeType,
        prompt,
        responseMimeType: 'application/json',
      }),
      signal: controller.signal,
    });
    rawText = await res.text();
  } catch (e) {
    const errorName = (e as { name?: string } | null)?.name;
    const errorMessage = e instanceof Error ? e.message : String(e);
    const aborted = errorName === 'AbortError' || /abort/i.test(errorMessage);
    const message = aborted
      ? `Apps Script не ответил за ${RECEIPT_REQUEST_TIMEOUT_MS / 1000} секунд (таймаут). Проверьте развёртывание скрипта и интернет.`
      : 'Не удалось связаться с OCR-шлюзом Apps Script: ' + errorMessage;
    console.error('[ReceiptVision] Ошибка запроса к Apps Script', { aborted, error: e });
    throw new Error(message);
  } finally {
    clearTimeout(timeoutId);
  }

  console.info('[ReceiptVision] Ответ Apps Script', {
    httpStatus: res.status,
    ok: res.ok,
    raw: rawText,
  });

  let data: any = null;
  try {
    data = rawText ? JSON.parse(rawText) : null;
  } catch (parseError) {
    console.error('[ReceiptVision] Ответ Apps Script не является JSON', parseError, rawText);
  }

  if (!res.ok) {
    const reason = data?.message || data?.error || rawText.slice(0, 300);
    throw new Error(`Apps Script вернул HTTP ${res.status}${reason ? ': ' + reason : ''}`);
  }
  if (!data) {
    throw new Error(`Apps Script вернул не-JSON: ${rawText.slice(0, 300) || 'пустой ответ'}`);
  }
  if (!data.success || !data.text) {
    const reason = data?.message || data?.error || 'Gemini не вернул результат';
    throw new Error(`Apps Script вернул: ${reason}`);
  }

  console.info('[ReceiptVision] Gemini ответил, модель:', data.model || 'не указана');
  try {
    return parseReceiptJson(String(data.text), file.name.replace(/\.[^.]+$/, ''));
  } catch (e) {
    console.error('[ReceiptVision] Не удалось разобрать JSON от Gemini', e, String(data.text).slice(0, 1000));
    throw e;
  }
}
