import { getAppsScriptUrl } from '../config/api';
import type {
  CategoryBudget, Expense, ExpenseSource, MonthlyBudget, ReceiptItem,
} from '../types/finance';

export interface SyncResult {
  success: boolean;
  error?: string;
  duplicate?: boolean;
  receiptId?: string;
  itemsCount?: number;
  month?: string;
  count?: number;
}

async function postAction(action: string, payload: Record<string, unknown>): Promise<SyncResult> {
  try {
    const res = await fetch(getAppsScriptUrl(), {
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

/** Сохранение одного месячного бюджета во вкладку «Месячные_Бюджеты». */
export function saveBudgetToSheets(budget: MonthlyBudget): Promise<SyncResult> {
  return postAction('saveBudget', { budget });
}

/** Пакетное сохранение месячных бюджетов. */
export function syncBudgetsToSheets(budgets: MonthlyBudget[]): Promise<SyncResult> {
  return postAction('saveBudgets', { budgets });
}

/** Чтение любой вкладки через GET ?table=... */
export async function fetchSheetRows<T = Record<string, unknown>>(table: string): Promise<T[]> {
  try {
    const res = await fetch(`${getAppsScriptUrl()}?table=${encodeURIComponent(table)}`);
    const data = await res.json();
    if (data && data.success && Array.isArray(data.data)) return data.data as T[];
  } catch (e) {
    console.warn('fetchSheetRows error:', e);
  }
  return [];
}

/** Чтение чеков + позиций и сборка обратно в объекты Expense. */
export async function fetchRemoteReceipts(): Promise<Expense[]> {
  const [receipts, items] = await Promise.all([
    fetchSheetRows<Record<string, unknown>>('receipts'),
    fetchSheetRows<Record<string, unknown>>('receipt_items'),
  ]);

  const itemsByReceipt: Record<string, ReceiptItem[]> = {};
  for (const row of items) {
    const receiptId = String(row['ID_чека'] ?? row['ID_Чека'] ?? '');
    const item: ReceiptItem = {
      id: String(row['ID_позиции'] ?? row['ID_Позиции'] ?? crypto.randomUUID()),
      name: String(row['Название'] ?? row['Название_товара'] ?? ''),
      price: Number(row['Цена'] ?? 0),
      qty: Number(row['Количество'] ?? 1),
      categoryId: String(row['Категория'] ?? row['Категория_ID'] ?? 'other'),
    };
    (itemsByReceipt[receiptId] ??= []).push(item);
  }

  return receipts.map((row) => {
    const id = String(row['ID'] ?? row['ID_Чека'] ?? '');
    return {
      id,
      merchant: String(row['Магазин'] ?? ''),
      date: String(row['Дата'] ?? ''),
      total: Number(row['Общая_сумма'] ?? row['Сумма_итого'] ?? 0),
      fiscalNumber: row['Номер_чека_OCR'] ? String(row['Номер_чека_OCR']) : undefined,
      imageRef: row['Фото_ref'] ? String(row['Фото_ref']) : undefined,
      source: (row['Источник'] === 'vision' ? 'vision' : 'manual') as ExpenseSource,
      memberId: row['Пользователь_ID'] ? String(row['Пользователь_ID']) : (row['Персональный_ID'] ? String(row['Персональный_ID']) : undefined),
      memberName: row['Член_семьи'] ? String(row['Член_семьи']) : undefined,
      items: itemsByReceipt[id] ?? [],
    };
  });
}

/** Чтение месячных бюджетов из вкладки «Месячные_Бюджеты». */
export async function fetchRemoteBudgets(): Promise<MonthlyBudget[]> {
  const rows = await fetchSheetRows<Record<string, unknown>>('budgets');
  return rows.map((row) => {
    const month = String(row['Месяц'] ?? '');
    let categoryLimits: CategoryBudget[] = [];
    try {
      const parsed = JSON.parse(String(row['Лимиты_категорий_JSON'] ?? row['Лимиты_по_категориям'] ?? '[]'));
      if (Array.isArray(parsed)) categoryLimits = parsed;
    } catch {
      // ignore
    }
    return {
      id: month,
      month,
      totalLimit: Number(row['Общий_лимит'] ?? 0),
      categoryLimits,
      calibratedFrom: row['Калибровано_из'] ? String(row['Калибровано_из']) : undefined,
      calibrationNote: row['Заметка'] ? String(row['Заметка']) : undefined,
      createdAt: '',
      updatedAt: row['Обновлено'] ? String(row['Обновлено']) : '',
    };
  });
}
