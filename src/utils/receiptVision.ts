import { getAppsScriptUrl } from '../config/api';
import { EXPENSE_CATEGORIES, guessCategoryId } from '../data/categories';
import { compressImage, fileToBase64 } from './imageCompress';

/** Максимальный размер электронного чека (PDF) или фото, принимаемого сканером. */
export const MAX_RECEIPT_FILE_MB = 4;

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

function getApiKey(): string {
  try {
    return (localStorage.getItem('app-gemini-api-key') || '').trim();
  } catch {
    return '';
  }
}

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
    '2. Для банковской PDF-выписки: если позиций нет, создай одну позицию с суммой перевода/покупки, названием получателя и categoryId по смыслу операции.',
    '3. Для каждой позиции выбери categoryId СТРОГО из списка: ' + categories + '.',
    '4. Ориентиры: продукты (молоко, хлеб, мясо, овощи, супермаркеты) → groceries; коммуналка/связь → utilities; транспорт/такси/бензин → transport; бытовая химия/посуда → household; чипсы/газировка/сладости → junkfood; бургеры/пицца/шаурма → fastfood; орешки/батончики/печенье → snacks; сувениры/игрушки/аксессуары → trinkets; кофе на вынос → coffee; алкоголь → alcohol; не уверен → other.',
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

async function callGeminiDirect(base64: string, mimeType: string, prompt: string, apiKey: string): Promise<string> {
  const models = ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-1.5-flash'];
  let lastErr = '';
  for (const model of models) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ inline_data: { mime_type: mimeType, data: base64 } }, { text: prompt }] }],
            generationConfig: { temperature: 0.1, maxOutputTokens: 4096, responseMimeType: 'application/json' },
          }),
        },
      );
      if (res.ok) {
        const data = await res.json();
        const text = (data?.candidates?.[0]?.content?.parts ?? []).map((p: any) => p.text || '').join('').trim();
        if (text) return text;
      }
    } catch (e) {
      lastErr = String(e);
    }
  }
  throw new Error('Gemini API не вернул результат' + (lastErr ? ': ' + lastErr : ''));
}

/**
 * Распознавание чека: PDF передаётся как есть (base64 + application/pdf, без canvas-сжатия),
 * изображение — сжимается на клиенте → relay через Apps Script (без VPN) →
 * fallback на прямой Gemini → строгий JSON с позициями и авто-категориями.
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
  const apiKey = getApiKey();
  const appsScriptUrl = getAppsScriptUrl();
  const useRelay = appsScriptUrl.includes('script.google.com');
  let raw = '';

  onProgress?.(isPdf ? 'Разбор PDF-квитанции нейросетью…' : 'Распознавание позиций чека нейросетью…');
  if (useRelay) {
    try {
      const res = await fetch(appsScriptUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'geminiVision',
          image: base64,
          data: base64,
          mimeType,
          prompt,
          responseMimeType: 'application/json',
          apiKey,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.text) raw = String(data.text);
      }
    } catch (e) {
      console.warn('Gemini relay notice:', e);
    }
  }

  if (!raw && apiKey) {
    raw = await callGeminiDirect(base64, mimeType, prompt, apiKey);
  }

  if (!raw) {
    throw new Error('Не удалось распознать чек: проверьте ключ Gemini API в Настройках или доступность Apps Script.');
  }

  return parseReceiptJson(raw, file.name.replace(/\.[^.]+$/, ''));
}
