import { fetchPullAllData, getAppsScriptUrl } from '../config/api';
import type {
  CategoryBudget, Expense, ExpenseSource, MonthlyBudget, ReceiptItem,
} from '../types/finance';

export interface SyncResult {
  success: boolean;
  error?: string;
  duplicate?: boolean;
  updated?: boolean;
  receiptId?: string;
  itemsCount?: number;
  deletedReceipts?: number;
  deletedItems?: number;
  month?: string;
  count?: number;
}

export type SheetRow = Record<string, unknown>;

export interface RemoteCloudData {
  users: SheetRow[];
  receipts: SheetRow[];
  items: SheetRow[];
  budgets: SheetRow[];
  /** true, если развёртывание поддерживает новый action=pullAll и связанные операции. */
  pullAllSupported: boolean;
}

async function postAction(action: string, payload: Record<string, unknown>): Promise<SyncResult> {
  const url = getAppsScriptUrl();
  if (!url) return { success: false, error: 'BACKEND_NOT_CONFIGURED' };
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action, ...payload }),
    });
    const data = await res.json();
    if (data && data.success) return { success: true, ...data };
    return { success: false, error: data?.error || 'SYNC_FAILED' };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : 'NETWORK_ERROR' };
  }
}

/** Сохранение чека с позициями во вкладки «Расходы_Чеки» и «Позиции_Чека». */
export function syncReceiptToSheets(receipt: Expense): Promise<SyncResult> {
  return postAction('syncReceipt', { receipt });
}

/** Удаление чека и его позиций из таблицы. */
export function deleteReceiptFromSheets(receiptId: string): Promise<SyncResult> {
  return postAction('deleteReceipt', { receiptId });
}

/** Сохранение одного месячного бюджета во вкладку «Месячные_Бюджеты». */
export function saveBudgetToSheets(budget: MonthlyBudget): Promise<SyncResult> {
  return postAction('saveBudget', { budget });
}

/** Пакетное сохранение месячных бюджетов. */
export function syncBudgetsToSheets(budgets: MonthlyBudget[]): Promise<SyncResult> {
  return postAction('saveBudgets', { budgets });
}

const asRows = (value: unknown): SheetRow[] =>
  Array.isArray(value) ? (value.filter((v) => v && typeof v === 'object') as SheetRow[]) : [];

async function fetchSheetRowsRaw(table: string): Promise<SheetRow[] | null> {
  const url = getAppsScriptUrl();
  if (!url) return null;
  try {
    const res = await fetch(`${url}?table=${encodeURIComponent(table)}`);
    if (!res.ok) return null;
    const data = await res.json();
    if (data && data.success && Array.isArray(data.data)) return asRows(data.data);
  } catch (e) {
    console.warn('fetchSheetRows error:', e);
  }
  return null;
}

/** Чтение любой вкладки через GET ?table=... */
export async function fetchSheetRows<T = SheetRow>(table: string): Promise<T[]> {
  const rows = await fetchSheetRowsRaw(table);
  return (rows ?? []) as unknown as T[];
}

let allCloudInFlight: Promise<RemoteCloudData | null> | null = null;

/**
 * Полная выгрузка из таблицы одним запросом (?action=pullAll).
 * Lock общий для всех вызовов: параллельные вызовы получают один и тот же Promise.
 * Для старых развёртываний используется fallback на отдельные ?table=...
 */
export async function fetchAllCloudData(): Promise<RemoteCloudData | null> {
  if (allCloudInFlight) return allCloudInFlight;

  const url = getAppsScriptUrl();
  if (!url) return null;

  const promise = (async (): Promise<RemoteCloudData | null> => {
    const pullResult = await fetchPullAllData();
    if (pullResult.data) {
      const data = pullResult.data;
      return {
        users: asRows(data.users),
        receipts: asRows(data.receipts),
        items: asRows(data.receipt_items),
        budgets: asRows(data.budgets),
        pullAllSupported: true,
      };
    }

    const [users, receipts, items, budgets] = await Promise.all([
      fetchSheetRowsRaw('users'),
      fetchSheetRowsRaw('receipts'),
      fetchSheetRowsRaw('receipt_items'),
      fetchSheetRowsRaw('budgets'),
    ]);
    if (!users && !receipts && !items && !budgets) return null;
    return {
      users: users ?? [],
      receipts: receipts ?? [],
      items: items ?? [],
      budgets: budgets ?? [],
      pullAllSupported: false,
    };
  })();

  allCloudInFlight = promise.finally(() => {
    allCloudInFlight = null;
  });
  return allCloudInFlight;
}

const pick = (row: SheetRow, keys: string[]): unknown => {
  for (const key of keys) {
    if (row[key] !== undefined && row[key] !== null && row[key] !== '') return row[key];
  }
  return undefined;
};

/** Собирает Expense из строк листов «Расходы_Чеки» и «Позиции_Чека». */
export function mapRemoteReceipts(receipts: SheetRow[], items: SheetRow[]): Expense[] {
  const itemsByReceipt: Record<string, ReceiptItem[]> = {};
  for (const row of items) {
    const receiptId = String(pick(row, ['ID_чека', 'ID_Чека', 'receiptId']) ?? '');
    if (!receiptId) continue;
    const item: ReceiptItem = {
      id: String(pick(row, ['ID_позиции', 'ID_Позиции', 'id']) ?? crypto.randomUUID()),
      name: String(pick(row, ['Название', 'Название_товара', 'name']) ?? ''),
      price: Number(pick(row, ['Цена', 'Сумма', 'price']) ?? 0),
      qty: Number(pick(row, ['Количество', 'quantity']) ?? 1) || 1,
      categoryId: String(pick(row, ['Категория', 'Категория_ID', 'categoryId', 'category']) ?? 'other'),
    };
    (itemsByReceipt[receiptId] ??= []).push(item);
  }

  return receipts
    .map((row) => {
      const id = String(pick(row, ['ID', 'ID_Чека', 'id']) ?? '');
      const sourceRaw = pick(row, ['Источник', 'source']);
      return {
        id,
        merchant: String(pick(row, ['Магазин', 'merchant', 'Название_магазина']) ?? ''),
        date: String(pick(row, ['Дата', 'date']) ?? ''),
        total: Number(pick(row, ['Общая_сумма', 'Сумма_итого', 'Сумма', 'amount', 'total']) ?? 0),
        fiscalNumber: pick(row, ['Номер_чека_OCR', 'fiscalNumber'])
          ? String(pick(row, ['Номер_чека_OCR', 'fiscalNumber']))
          : undefined,
        imageRef: pick(row, ['Фото_ref', 'imageRef'])
          ? String(pick(row, ['Фото_ref', 'imageRef']))
          : undefined,
        source: (sourceRaw === 'vision' ? 'vision' : 'manual') as ExpenseSource,
        memberId: pick(row, ['Пользователь_ID', 'Персональный_ID', 'ID_Пользователя', 'memberId', 'familyId'])
          ? String(pick(row, ['Пользователь_ID', 'Персональный_ID', 'ID_Пользователя', 'memberId', 'familyId']))
          : undefined,
        memberName: pick(row, ['Член_семьи', 'memberName'])
          ? String(pick(row, ['Член_семьи', 'memberName']))
          : undefined,
        items: itemsByReceipt[id] ?? [],
      };
    })
    .filter((expense) => expense.id);
}

/** Чтение чеков + позиций и сборка обратно в объекты Expense. */
export async function fetchRemoteReceipts(): Promise<Expense[]> {
  const [receipts, items] = await Promise.all([
    fetchSheetRows('receipts'),
    fetchSheetRows('receipt_items'),
  ]);
  return mapRemoteReceipts(receipts, items);
}

/** Собирает месячные бюджеты из строк вкладки «Месячные_Бюджеты». */
export function mapRemoteBudgets(rows: SheetRow[]): MonthlyBudget[] {
  return rows
    .map((row) => {
      const month = String(pick(row, ['Месяц', 'month']) ?? '');
      let categoryLimits: CategoryBudget[] = [];
      try {
        const parsed = JSON.parse(String(pick(row, ['Лимиты_категорий_JSON', 'Лимиты_по_категориям']) ?? '[]'));
        if (Array.isArray(parsed)) categoryLimits = parsed;
      } catch {
        // ignore
      }
      return {
        id: month,
        month,
        totalLimit: Number(pick(row, ['Общий_лимит', 'totalLimit']) ?? 0),
        categoryLimits,
        calibratedFrom: pick(row, ['Калибровано_из', 'calibratedFrom'])
          ? String(pick(row, ['Калибровано_из', 'calibratedFrom']))
          : undefined,
        calibrationNote: pick(row, ['Заметка', 'calibrationNote'])
          ? String(pick(row, ['Заметка', 'calibrationNote']))
          : undefined,
        createdAt: '',
        updatedAt: pick(row, ['Обновлено', 'updatedAt']) ? String(pick(row, ['Обновлено', 'updatedAt'])) : '',
      };
    })
    .filter((budget) => budget.month);
}

/** Чтение месячных бюджетов из вкладки «Месячные_Бюджеты». */
export async function fetchRemoteBudgets(): Promise<MonthlyBudget[]> {
  const rows = await fetchSheetRows('budgets');
  return mapRemoteBudgets(rows);
}
