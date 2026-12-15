import { createContext, useContext, useEffect, useRef, useState } from 'react';
import type { FC, ReactNode } from 'react';
import type {
  BudgetAdjustment, CalibrationPlan, Expense, ExpenseCategory, ExpenseSource, MonthlyBudget, MonthStats, ReceiptItem, WishlistItem,
} from '../types/finance';
import { EXPENSE_CATEGORIES } from '../data/categories';
import { createDemoFinanceData, createDemoWishlist } from '../data/demo';
import {
  buildCalibrationPlan, computeMonthStats, createDefaultBudget, monthKey, nextMonth,
} from '../utils/budgetEngine';
import { useFamily } from './FamilyContext';
import { appendUserToRemoteSheet } from '../config/api';
import { normalizeRemoteUser } from '../utils/remoteUser';
import {
  deleteReceiptFromSheets,
  fetchAllCloudData,
  mapRemoteBudgets,
  mapRemoteReceipts,
  saveBudgetToSheets,
  syncReceiptToSheets,
} from '../utils/sheetsSync';

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

const EXPENSES_KEY = 'app-expenses-v2';
const BUDGETS_KEY = 'app-monthly-budgets';
const ADJUSTMENTS_KEY = 'app-budget-adjustments';
const WISHLIST_KEY = 'app-wishlist-v1';
const DIRTY_EXPENSES_KEY = 'app-sync-dirty-expenses';
const DIRTY_BUDGETS_KEY = 'app-sync-dirty-budgets';
const DELETED_EXPENSES_KEY = 'app-sync-deleted-expenses';
const DEMO_ID_PREFIX = 'demo-';

function readStringArray(key: string): string[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function writeStringArray(key: string, values: string[]): void {
  try {
    localStorage.setItem(key, JSON.stringify(Array.from(new Set(values))));
  } catch {
    // ignore storage errors
  }
}

function addToQueue(key: string, value: string): void {
  writeStringArray(key, [...readStringArray(key), value]);
}

function removeFromQueue(key: string, value: string): void {
  writeStringArray(key, readStringArray(key).filter((item) => item !== value));
}

/**
 * Убирает дубликаты позиций внутри одного чека.
 * По ID_позиции; для пустых/черновых draft-... ID — по связке название + цена + категория.
 */
function dedupeReceiptItems(items: ReceiptItem[]): ReceiptItem[] {
  const seenIds = new Set<string>();
  const seenFallback = new Set<string>();
  const result: ReceiptItem[] = [];

  for (const item of items) {
    const rawId = String(item.id || '').trim();
    const isDraft = !rawId || rawId.startsWith('draft-');
    const fallbackKey = `${String(item.name || '').trim().toLowerCase()}|${Number(item.price || 0)}|${String(item.categoryId || 'other')}`;

    if (isDraft) {
      if (seenFallback.has(fallbackKey)) continue;
      seenFallback.add(fallbackKey);
      result.push({ ...item, id: rawId || `row-${fallbackKey}` });
    } else {
      if (seenIds.has(rawId)) continue;
      seenIds.add(rawId);
      result.push(item);
    }
  }
  return result;
}

export interface CloudSyncNotice {
  kind: 'success' | 'error' | 'warning';
  message: string;
}

export interface FinanceSyncResult {
  success: boolean;
  error?: string;
  pushedReceipts: number;
  pushedBudgets: number;
  pushedProfile: boolean;
  deletedReceipts: number;
  loadedReceipts: number;
  loadedItems: number;
  loadedBudgets: number;
  /** Сколько сырых строк чеков вернул сервер (до парсинга/фильтрации). */
  rawReceipts: number;
  /** Сколько сырых строк позиций вернул сервер (до парсинга/фильтрации). */
  rawItems: number;
}

const localDateKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

/** Демонстрационная история «самооправданий» — чтобы журнал был не пустым в демо. */
function demoBudgetAdjustments(): BudgetAdjustment[] {
  const month = monthKey();
  const today = new Date();
  const dateAt = (day: number) =>
    `${month}-${String(Math.min(Math.max(day, 1), today.getDate())).padStart(2, '0')}`;
  return [
    { id: 'demo-adj-trinkets', date: dateAt(9), targetMonth: month, categoryId: 'trinkets', oldLimit: 2500, newLimit: 2000, delta: -500 },
    { id: 'demo-adj-junk-2', date: dateAt(7), targetMonth: month, categoryId: 'junkfood', oldLimit: 1800, newLimit: 2000, delta: 200 },
    { id: 'demo-adj-fastfood', date: dateAt(6), targetMonth: month, categoryId: 'fastfood', oldLimit: 2000, newLimit: 2500, delta: 500 },
    { id: 'demo-adj-junk-1', date: dateAt(4), targetMonth: month, categoryId: 'junkfood', oldLimit: 1500, newLimit: 1800, delta: 300 },
    { id: 'demo-adj-total', date: dateAt(3), targetMonth: month, categoryId: 'total', oldLimit: 45000, newLimit: 52000, delta: 7000 },
  ];
}

function initialFinanceState(): {
  expenses: Expense[];
  budgets: Record<string, MonthlyBudget>;
  adjustments: BudgetAdjustment[];
  wishlist: WishlistItem[];
} {
  const isDemo = localStorage.getItem('app-is-demo') === 'true';
  const savedExpenses = readJson<Expense[]>(EXPENSES_KEY, []);
  const savedBudgets = readJson<Record<string, MonthlyBudget>>(BUDGETS_KEY, {});
  const savedAdjustments = readJson<BudgetAdjustment[]>(ADJUSTMENTS_KEY, []);
  const savedWishlist = readJson<WishlistItem[]>(WISHLIST_KEY, []);

  if (isDemo) {
    if (savedExpenses.length === 0 && Object.keys(savedBudgets).length === 0) {
      return {
        ...createDemoFinanceData(),
        adjustments: savedAdjustments.length > 0 ? savedAdjustments : demoBudgetAdjustments(),
        wishlist: savedWishlist.length > 0 ? savedWishlist : createDemoWishlist(),
      };
    }
    return {
      expenses: savedExpenses.length === 0 ? createDemoFinanceData().expenses : savedExpenses,
      budgets: Object.keys(savedBudgets).length === 0
        ? createDemoFinanceData().budgets
        : savedBudgets,
      adjustments: savedAdjustments.length > 0 ? savedAdjustments : demoBudgetAdjustments(),
      wishlist: savedWishlist.length > 0 ? savedWishlist : createDemoWishlist(),
    };
  }

  return {
    expenses: savedExpenses.filter((e) => !e.id.startsWith(DEMO_ID_PREFIX)),
    budgets: savedBudgets,
    adjustments: savedAdjustments,
    wishlist: savedWishlist.filter((w) => !w.id.startsWith(DEMO_ID_PREFIX)),
  };
}

export interface NewExpenseInput {
  merchant: string;
  date: string;
  source: ExpenseSource;
  items: ReceiptItem[];
  fiscalNumber?: string;
  imageRef?: string;
  memberId?: string;
  memberName?: string;
}

interface FinanceContextType {
  expenses: Expense[];
  budgets: Record<string, MonthlyBudget>;
  budgetAdjustments: BudgetAdjustment[];
  wishlist: WishlistItem[];
  currentMonthKey: string;
  categories: ExpenseCategory[];
  addExpense: (input: NewExpenseInput) => Expense;
  updateExpense: (id: string, patch: Partial<Expense>) => void;
  deleteExpense: (id: string) => void;
  getMonthExpenses: (month?: string) => Expense[];
  getBudget: (month?: string) => MonthlyBudget;
  saveBudget: (budget: MonthlyBudget) => void;
  getMonthStats: (month?: string) => MonthStats;
  calibrateNextMonth: () => MonthlyBudget;
  saveCalibration: (month: string, plan: CalibrationPlan) => MonthlyBudget;
  addWishlist: (input: { name: string; price: number; categoryId: string; hours: number }) => void;
  resolveWishlist: (id: string, outcome: 'saved' | 'bought', member?: { id?: string; name?: string }) => void;
  exportBackup: () => Record<string, unknown>;
  importBackup: (data: unknown) => { success: boolean; message: string };
  loadDemo: () => void;
  resetAll: () => void;
  syncFinanceWithCloud: (options?: { push?: boolean }) => Promise<FinanceSyncResult>;
  isSyncing: boolean;
  cloudSyncNotice: CloudSyncNotice | null;
  clearCloudSyncNotice: () => void;
}

const FinanceContext = createContext<FinanceContextType | undefined>(undefined);

export const FinanceProvider: FC<{ children: ReactNode }> = ({ children }) => {
  const { appsScriptUrl, isDemoMode, userProfile, members } = useFamily();
  const [initial] = useState(() => initialFinanceState());
  const [expenses, setExpenses] = useState<Expense[]>(initial.expenses);
  const [budgets, setBudgets] = useState<Record<string, MonthlyBudget>>(initial.budgets);
  const [budgetAdjustments, setBudgetAdjustments] = useState<BudgetAdjustment[]>(initial.adjustments);
  const [wishlist, setWishlist] = useState<WishlistItem[]>(initial.wishlist);
  const [cloudSyncNotice, setCloudSyncNotice] = useState<CloudSyncNotice | null>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const syncLockRef = useRef(false);

  const showCloudNotice = (kind: CloudSyncNotice['kind'], message: string) => {
    setCloudSyncNotice({ kind, message });
    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(
      () => setCloudSyncNotice(null),
      kind === 'error' ? 8000 : 4500,
    );
  };

  const clearCloudSyncNotice = () => {
    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    setCloudSyncNotice(null);
  };

  useEffect(
    () => () => {
      if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    },
    [],
  );

  useEffect(() => {
    localStorage.setItem(EXPENSES_KEY, JSON.stringify(expenses));
  }, [expenses]);

  useEffect(() => {
    localStorage.setItem(BUDGETS_KEY, JSON.stringify(budgets));
  }, [budgets]);

  useEffect(() => {
    localStorage.setItem(ADJUSTMENTS_KEY, JSON.stringify(budgetAdjustments));
  }, [budgetAdjustments]);

  useEffect(() => {
    localStorage.setItem(WISHLIST_KEY, JSON.stringify(wishlist));
  }, [wishlist]);

  const currentMonthKey = monthKey();

  const getBudget = (month: string = currentMonthKey): MonthlyBudget =>
    budgets[month] ?? createDefaultBudget(month, EXPENSE_CATEGORIES);

  const pushExpenseToCloud = async (expense: Expense): Promise<boolean> => {
    if (isDemoMode) return false;
    if (!appsScriptUrl) {
      showCloudNotice(
        'warning',
        'Чек сохранён только на этом устройстве: URL Google Apps Script не подключён.',
      );
      return false;
    }

    const localMember = members.find(
      (m) =>
        m.id === expense.memberId ||
        (m.personalId && expense.memberId && m.personalId.toLowerCase() === expense.memberId.toLowerCase()),
    );
    const cloudReceipt: Expense = {
      ...expense,
      items: dedupeReceiptItems(expense.items),
      memberId: localMember?.personalId || localMember?.id || userProfile.personalId || expense.memberId,
    };

    try {
      const res = await syncReceiptToSheets(cloudReceipt);
      if (!res.success) {
        const reason = res.error || 'Google Apps Script отклонил запись чека';
        console.error('[Finance] Ошибка записи чека в Google Таблицу:', {
          reason,
          expenseId: expense.id,
          merchant: expense.merchant,
          itemsCount: expense.items.length,
        });
        showCloudNotice(
          'error',
          `Чек не записан в Google Таблицу: ${reason}. Он сохранён локально и будет отправлен кнопкой «Синхронизировать данные сейчас».`,
        );
        return false;
      }
      removeFromQueue(DIRTY_EXPENSES_KEY, expense.id);
      if (!res.duplicate) {
        showCloudNotice('success', `Чек «${expense.merchant}» записан в Google Таблицу.`);
      }
      return true;
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'сетевая ошибка';
      console.error('[Finance] Исключение при записи чека в Google Таблицу:', err);
      showCloudNotice(
        'error',
        `Чек не записан в Google Таблицу: ${reason}. Он сохранён локально и будет отправлен кнопкой «Синхронизировать данные сейчас».`,
      );
      return false;
    }
  };

  const addExpense = (input: NewExpenseInput): Expense => {
    const items: ReceiptItem[] = input.items.map((it) => ({
      ...it,
      id: it.id || crypto.randomUUID(),
      qty: it.qty || 1,
      categoryId: it.categoryId || 'other',
    }));
    const total = Math.round(items.reduce((s, it) => s + (it.price || 0) * (it.qty || 1), 0) * 100) / 100;
    const expense: Expense = {
      id: crypto.randomUUID(),
      merchant: input.merchant,
      date: input.date,
      total,
      source: input.source,
      fiscalNumber: input.fiscalNumber,
      imageRef: input.imageRef,
      memberId: input.memberId,
      memberName: input.memberName,
      items,
    };
    setExpenses((prev) => [expense, ...prev]);
    addToQueue(DIRTY_EXPENSES_KEY, expense.id);
    removeFromQueue(DELETED_EXPENSES_KEY, expense.id);
    void pushExpenseToCloud(expense);
    return expense;
  };

  const updateExpense = (id: string, patch: Partial<Expense>) => {
    setExpenses((prev) =>
      prev.map((e) => {
        if (e.id !== id) return e;
        const next = { ...e, ...patch };
        if (patch.items) {
          next.total = Math.round(patch.items.reduce((s, it) => s + (it.price || 0) * (it.qty || 1), 0) * 100) / 100;
        }
        return next;
      }),
    );
    addToQueue(DIRTY_EXPENSES_KEY, id);
  };

  const deleteExpense = (id: string) => {
    setExpenses((prev) => prev.filter((e) => e.id !== id));
    removeFromQueue(DIRTY_EXPENSES_KEY, id);
    addToQueue(DELETED_EXPENSES_KEY, id);
  };

  const getMonthExpenses = (month: string = currentMonthKey): Expense[] =>
    expenses.filter((e) => e.date?.startsWith(month));

  const saveBudget = (budget: MonthlyBudget) => {
    const updated: MonthlyBudget = { ...budget, updatedAt: new Date().toISOString() };
    setBudgets((prev) => ({ ...prev, [budget.month]: updated }));
    addToQueue(DIRTY_BUDGETS_KEY, budget.month);
  };

  const getMonthStats = (month: string = currentMonthKey): MonthStats =>
    computeMonthStats(expenses, getBudget(month), EXPENSE_CATEGORIES, month);

  const calibrateNextMonth = (): MonthlyBudget => {
    const cur = currentMonthKey;
    const plan = buildCalibrationPlan(getBudget(cur), getMonthStats(cur));
    const month = nextMonth(cur);
    const budget: MonthlyBudget = {
      id: month,
      month,
      totalLimit: plan.totalLimit,
      categoryLimits: plan.categoryLimits,
      calibratedFrom: cur,
      calibrationNote: plan.note,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    saveBudget(budget);
    return budget;
  };

  const saveCalibration = (month: string, plan: CalibrationPlan): MonthlyBudget => {
    // Фиксируем в журнале каждое изменение планки на текущий или будущий месяц.
    if (month >= currentMonthKey) {
      const previous = budgets[month] ?? createDefaultBudget(month, EXPENSE_CATEGORIES);
      const previousLimits = new Map<string, number>(
        previous.categoryLimits.map((item): [string, number] => [item.categoryId, item.limit]),
      );
      const date = localDateKey(new Date());
      const changes: BudgetAdjustment[] = [];
      const pushChange = (categoryId: string, oldLimit: number, newLimit: number) => {
        const delta = Math.round((newLimit - oldLimit) * 100) / 100;
        if (Math.abs(delta) < 0.01) return;
        changes.push({
          id: crypto.randomUUID(),
          date,
          targetMonth: month,
          categoryId,
          oldLimit,
          newLimit,
          delta,
        });
      };

      pushChange('total', previous.totalLimit, plan.totalLimit);
      for (const item of plan.categoryLimits) {
        const fallback = EXPENSE_CATEGORIES.find((c) => c.id === item.categoryId)?.defaultLimit ?? 0;
        pushChange(item.categoryId, previousLimits.get(item.categoryId) ?? fallback, item.limit);
      }
      if (changes.length > 0) {
        setBudgetAdjustments((prev) => [...changes, ...prev]);
      }
    }

    const budget: MonthlyBudget = {
      id: month,
      month,
      totalLimit: plan.totalLimit,
      categoryLimits: plan.categoryLimits,
      calibratedFrom: plan.calibratedFrom,
      calibrationNote: plan.note,
      createdAt: budgets[month]?.createdAt ?? new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    saveBudget(budget);
    return budget;
  };

  const addWishlist = (input: { name: string; price: number; categoryId: string; hours: number }) => {
    const now = Date.now();
    const item: WishlistItem = {
      id: crypto.randomUUID(),
      name: input.name.trim(),
      price: Math.max(Math.round(input.price * 100) / 100, 0),
      categoryId: input.categoryId || 'other',
      createdAt: now,
      unlockAt: now + input.hours * 3_600_000,
      status: 'active',
    };
    setWishlist((prev) => [item, ...prev]);
  };

  const resolveWishlist = (
    id: string,
    outcome: 'saved' | 'bought',
    member?: { id?: string; name?: string },
  ) => {
    const item = wishlist.find((w) => w.id === id);
    if (!item) return;
    if (outcome === 'bought') {
      addExpense({
        merchant: 'Покупка с паузы',
        date: localDateKey(new Date()),
        source: 'manual',
        items: [{
          id: crypto.randomUUID(),
          name: item.name,
          price: item.price,
          qty: 1,
          categoryId: item.categoryId,
        }],
        memberId: member?.id,
        memberName: member?.name,
      });
    }
    setWishlist((prev) =>
      prev.map((w) => (w.id === id ? { ...w, status: outcome, resolvedAt: Date.now() } : w)),
    );
  };

  const exportBackup = (): Record<string, unknown> => ({
    app: 'BehavioralExpenseTracker',
    version: 1,
    exportedAt: new Date().toISOString(),
    expenses,
    budgets,
    budgetAdjustments,
    wishlist,
  });

  const importBackup = (data: unknown): { success: boolean; message: string } => {
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return { success: false, message: 'Некорректный файл: ожидается JSON-объект.' };
    }
    const d = data as Record<string, unknown>;
    if (!Array.isArray(d.expenses) || !d.budgets || typeof d.budgets !== 'object' || Array.isArray(d.budgets)) {
      return { success: false, message: 'Структура бэкапа не распознана (нужны expenses, budgets, budgetAdjustments, wishlist).' };
    }
    const importedExpenses = (d.expenses as Expense[]).filter(
      (e) => e && typeof e === 'object' && Array.isArray(e.items),
    );
    const importedAdjustments = Array.isArray(d.budgetAdjustments)
      ? (d.budgetAdjustments as BudgetAdjustment[])
      : [];
    const importedWishlist = Array.isArray(d.wishlist) ? (d.wishlist as WishlistItem[]) : [];
    setExpenses(importedExpenses);
    setBudgets(d.budgets as Record<string, MonthlyBudget>);
    setBudgetAdjustments(importedAdjustments);
    setWishlist(importedWishlist);
    writeStringArray(DIRTY_EXPENSES_KEY, importedExpenses.map((e) => e.id));
    writeStringArray(DIRTY_BUDGETS_KEY, Object.keys(d.budgets as Record<string, MonthlyBudget>));
    writeStringArray(DELETED_EXPENSES_KEY, []);
    return {
      success: true,
      message: `Восстановлено: ${importedExpenses.length} чеков, ${Object.keys(d.budgets).length} бюджетов, ${importedAdjustments.length} корректировок, ${importedWishlist.length} хотелок.`,
    };
  };

  const loadDemo = () => {
    const demo = createDemoFinanceData();
    setExpenses(demo.expenses);
    setBudgets(demo.budgets);
    setBudgetAdjustments(demoBudgetAdjustments());
    setWishlist(createDemoWishlist());
  };

  const resetAll = () => {
    setExpenses([]);
    setBudgets({});
    setBudgetAdjustments([]);
    setWishlist([]);
    localStorage.removeItem(EXPENSES_KEY);
    localStorage.removeItem(BUDGETS_KEY);
    localStorage.removeItem(ADJUSTMENTS_KEY);
    localStorage.removeItem(WISHLIST_KEY);
    writeStringArray(DIRTY_EXPENSES_KEY, []);
    writeStringArray(DIRTY_BUDGETS_KEY, []);
    writeStringArray(DELETED_EXPENSES_KEY, []);
  };

  const syncFinanceWithCloud = async (options: { push?: boolean } = {}): Promise<FinanceSyncResult> => {
    const empty: FinanceSyncResult = {
      success: false,
      pushedReceipts: 0,
      pushedBudgets: 0,
      pushedProfile: false,
      deletedReceipts: 0,
      loadedReceipts: 0,
      loadedItems: 0,
      loadedBudgets: 0,
      rawReceipts: 0,
      rawItems: 0,
    };
    if (isDemoMode) return { ...empty, error: 'DEMO_MODE' };
    if (!appsScriptUrl) return { ...empty, error: 'BACKEND_NOT_CONFIGURED' };
    if (syncLockRef.current) {
      return { ...empty, error: 'SYNC_IN_PROGRESS' };
    }

    syncLockRef.current = true;
    setIsSyncing(true);

    try {
      let cloud = await fetchAllCloudData();
      if (!cloud) throw new Error('Нет ответа от Google Apps Script');

      let pushedReceipts = 0;
      let pushedBudgets = 0;
      let pushedProfile = false;
      let deletedReceipts = 0;

      if (options.push) {
        const remoteReceiptIds = new Set(
          cloud.receipts.map((row) => String(row['ID'] ?? row['ID_Чека'] ?? row.id ?? '')),
        );
        if (cloud.pullAllSupported) {
          for (const receiptId of [...readStringArray(DELETED_EXPENSES_KEY)]) {
            const res = await deleteReceiptFromSheets(receiptId);
            if (res.success) {
              deletedReceipts++;
              removeFromQueue(DELETED_EXPENSES_KEY, receiptId);
            }
          }
        }

        const deletedSet = new Set(readStringArray(DELETED_EXPENSES_KEY));
        const dirtyReceipts = new Set(readStringArray(DIRTY_EXPENSES_KEY));
        for (const expense of expenses) {
          if (deletedSet.has(expense.id)) continue;
          if (!dirtyReceipts.has(expense.id) && remoteReceiptIds.has(expense.id)) continue;
          const localMember = members.find(
            (m) =>
              m.id === expense.memberId ||
              (m.personalId && expense.memberId && m.personalId.toLowerCase() === expense.memberId.toLowerCase()),
          );
          const cloudReceipt: Expense = {
            ...expense,
            items: dedupeReceiptItems(expense.items),
            memberId: localMember?.personalId || localMember?.id || userProfile.personalId || expense.memberId,
          };
          const res = await syncReceiptToSheets(cloudReceipt);
          if (res.success) {
            pushedReceipts++;
            removeFromQueue(DIRTY_EXPENSES_KEY, expense.id);
          }
        }

        const remoteBudgetMonths = new Set(mapRemoteBudgets(cloud.budgets).map((b) => b.month));
        const dirtyBudgets = new Set(readStringArray(DIRTY_BUDGETS_KEY));
        for (const budget of Object.values(budgets)) {
          if (!dirtyBudgets.has(budget.month) && remoteBudgetMonths.has(budget.month)) continue;
          const budgetWithUser = {
            ...budget,
            userId: userProfile.personalId || userProfile.id,
          } as MonthlyBudget & { userId: string };
          const res = await saveBudgetToSheets(budgetWithUser);
          if (res.success) {
            pushedBudgets++;
            removeFromQueue(DIRTY_BUDGETS_KEY, budget.month);
          }
        }

        if (cloud.pullAllSupported && userProfile.email && userProfile.id && userProfile.personalId) {
          pushedProfile = await appendUserToRemoteSheet({
            id: userProfile.id,
            personalId: userProfile.personalId,
            firstName: userProfile.firstName,
            lastName: userProfile.lastName,
            middleName: userProfile.middleName,
            email: userProfile.email,
            familyRole: userProfile.familyRole,
            familyName: userProfile.familyName,
          });
        }

        const fresh = await fetchAllCloudData();
        if (fresh) cloud = fresh;
      }

      const rawReceipts = cloud.receipts.length;
      const rawItems = cloud.items.length;
      const fallbackOwnerId = userProfile.personalId || userProfile.id;
      const fallbackOwnerName = userProfile.firstName || '';

      const remoteUsers = cloud.users.map((row) => normalizeRemoteUser(row));
      const resolveMember = (key?: string): { id: string; name: string } | undefined => {
        if (!key) return undefined;
        const localMember = members.find(
          (m) => m.id === key || (m.personalId && m.personalId.toLowerCase() === key.toLowerCase()),
        );
        if (localMember) return { id: localMember.id, name: localMember.name };
        const remoteUser = remoteUsers.find(
          (u) =>
            u.id === key ||
            u.personalId === key ||
            (u.personalId && u.personalId.toLowerCase() === key.toLowerCase()) ||
            (u.email && u.email.toLowerCase() === key.toLowerCase()),
        );
        return remoteUser ? { id: key, name: remoteUser.name } : undefined;
      };

      const remoteExpenses = mapRemoteReceipts(cloud.receipts, cloud.items).map((expense) => {
        const member = resolveMember(expense.memberId);
        const items = dedupeReceiptItems(expense.items);
        // Если владелец в строке чека пустой — привязываем чек к текущему пользователю, а не отбрасываем.
        if (!expense.memberId) {
          return {
            ...expense,
            items,
            memberId: fallbackOwnerId,
            memberName: expense.memberName || fallbackOwnerName || undefined,
          };
        }
        return {
          ...expense,
          items,
          memberId: member?.id || expense.memberId,
          memberName: expense.memberName || member?.name || undefined,
        };
      });
      const deletedSet = new Set(readStringArray(DELETED_EXPENSES_KEY));
      const dirtyReceipts = new Set(readStringArray(DIRTY_EXPENSES_KEY));
      setExpenses((prev) => {
        const merged = new Map(
          prev.map((expense) => [expense.id, { ...expense, items: dedupeReceiptItems(expense.items) }]),
        );
        for (const remote of remoteExpenses) {
          if (deletedSet.has(remote.id)) continue;
          if (dirtyReceipts.has(remote.id) && merged.has(remote.id)) continue;
          merged.set(remote.id, remote);
        }
        return Array.from(merged.values());
      });

      const remoteBudgets = mapRemoteBudgets(cloud.budgets);
      const dirtyBudgets = new Set(readStringArray(DIRTY_BUDGETS_KEY));
      setBudgets((prev) => {
        const next = { ...prev };
        for (const remote of remoteBudgets) {
          if (dirtyBudgets.has(remote.month)) continue;
          next[remote.month] = remote;
        }
        return next;
      });

      return {
        success: true,
        pushedReceipts,
        pushedBudgets,
        pushedProfile,
        deletedReceipts,
        loadedReceipts: remoteExpenses.length,
        loadedItems: remoteExpenses.reduce((sum, expense) => sum + expense.items.length, 0),
        loadedBudgets: remoteBudgets.length,
        rawReceipts,
        rawItems,
      };
    } catch (err) {
      return {
        ...empty,
        error: err instanceof Error ? err.message : 'SYNC_FAILED',
      };
    } finally {
      syncLockRef.current = false;
      setIsSyncing(false);
    }
  };

  const membersSignature = members.map((m) => `${m.id}:${m.personalId || ''}`).join('|');
  useEffect(() => {
    if (!appsScriptUrl || isDemoMode || !userProfile.email) return;
    void syncFinanceWithCloud({ push: false });
    // Автоматический Cloud Pull чеков, позиций и бюджетов при входе и старте приложения.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appsScriptUrl, isDemoMode, userProfile.email, membersSignature]);

  return (
    <FinanceContext.Provider
      value={{
        expenses,
        budgets,
        budgetAdjustments,
        wishlist,
        currentMonthKey,
        categories: EXPENSE_CATEGORIES,
        addExpense,
        updateExpense,
        deleteExpense,
        getMonthExpenses,
        getBudget,
        saveBudget,
        getMonthStats,
        calibrateNextMonth,
        saveCalibration,
        addWishlist,
        resolveWishlist,
        exportBackup,
        importBackup,
        loadDemo,
        resetAll,
        syncFinanceWithCloud,
        isSyncing,
        cloudSyncNotice,
        clearCloudSyncNotice,
      }}
    >
      {children}
    </FinanceContext.Provider>
  );
};

export const useFinance = () => {
  const ctx = useContext(FinanceContext);
  if (!ctx) throw new Error('useFinance must be used within FinanceProvider');
  return ctx;
};
