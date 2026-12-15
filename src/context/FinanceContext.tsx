import { createContext, useContext, useEffect, useState } from 'react';
import type { FC, ReactNode } from 'react';
import type {
  BudgetAdjustment, CalibrationPlan, Expense, ExpenseCategory, ExpenseSource, MonthlyBudget, MonthStats, ReceiptItem, WishlistItem,
} from '../types/finance';
import { EXPENSE_CATEGORIES } from '../data/categories';
import { createDemoFinanceData, createDemoWishlist } from '../data/demo';
import {
  buildCalibrationPlan, computeMonthStats, createDefaultBudget, monthKey, nextMonth,
} from '../utils/budgetEngine';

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
const DEMO_ID_PREFIX = 'demo-';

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
}

const FinanceContext = createContext<FinanceContextType | undefined>(undefined);

export const FinanceProvider: FC<{ children: ReactNode }> = ({ children }) => {
  const [initial] = useState(() => initialFinanceState());
  const [expenses, setExpenses] = useState<Expense[]>(initial.expenses);
  const [budgets, setBudgets] = useState<Record<string, MonthlyBudget>>(initial.budgets);
  const [budgetAdjustments, setBudgetAdjustments] = useState<BudgetAdjustment[]>(initial.adjustments);
  const [wishlist, setWishlist] = useState<WishlistItem[]>(initial.wishlist);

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
  };

  const deleteExpense = (id: string) => {
    setExpenses((prev) => prev.filter((e) => e.id !== id));
  };

  const getMonthExpenses = (month: string = currentMonthKey): Expense[] =>
    expenses.filter((e) => e.date?.startsWith(month));

  const saveBudget = (budget: MonthlyBudget) => {
    const updated: MonthlyBudget = { ...budget, updatedAt: new Date().toISOString() };
    setBudgets((prev) => ({ ...prev, [budget.month]: updated }));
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
  };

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
