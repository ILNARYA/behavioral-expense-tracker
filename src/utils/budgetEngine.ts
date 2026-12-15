import type {
  BudgetStatus, CalibrationPlan, CategoryBudget, CategorySpend, Expense, ExpenseCategory, MonthStats, MonthlyBudget,
} from '../types/finance';
import { DEFAULT_TOTAL_MONTHLY_LIMIT } from '../data/categories';

/** 'YYYY-MM' из даты или строки. */
export function monthKey(date?: Date | string): string {
  if (typeof date === 'string') return date.slice(0, 7);
  const d = date ?? new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/** Следующий месяц в формате 'YYYY-MM'. */
export function nextMonth(key: string): string {
  const [y, m] = key.split('-').map(Number);
  const d = new Date(y, m, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function daysInMonth(key: string): number {
  const [y, m] = key.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}

/** Номер текущего дня внутри месяца (прошлый месяц = полный, будущий = 1). */
export function dayOfMonth(key: string, now: Date = new Date()): number {
  const cur = monthKey(now);
  if (key === cur) return now.getDate();
  if (key < cur) return daysInMonth(key);
  return 1;
}

/** Сумма по категориям (цена × кол-во позиций) за месяц. */
export function aggregateSpendByCategory(expenses: Expense[], month: string): Record<string, number> {
  const acc: Record<string, number> = {};
  for (const e of expenses) {
    if (month && e.date && !e.date.startsWith(month)) continue;
    for (const it of e.items ?? []) {
      const amount = (it.price || 0) * (it.qty || 1);
      acc[it.categoryId] = (acc[it.categoryId] ?? 0) + amount;
    }
  }
  return acc;
}

export function totalSpent(expenses: Expense[], month: string): number {
  return Object.values(aggregateSpendByCategory(expenses, month)).reduce((s, v) => s + v, 0);
}

export function statusForPct(pct: number): BudgetStatus {
  if (pct >= 100) return 'over';
  if (pct >= 80) return 'warning';
  return 'ok';
}

export function computeMonthStats(
  expenses: Expense[],
  budget: MonthlyBudget | undefined,
  categories: ExpenseCategory[],
  month: string,
  now: Date = new Date(),
): MonthStats {
  const spentByCat = aggregateSpendByCategory(expenses, month);
  const spent = totalSpent(expenses, month);
  const totalLimit = budget?.totalLimit ?? DEFAULT_TOTAL_MONTHLY_LIMIT;
  const totalPct = totalLimit > 0 ? (spent / totalLimit) * 100 : 0;
  const limitMap = new Map<string, number>(
    (budget?.categoryLimits ?? []).map((b): [string, number] => [b.categoryId, b.limit]),
  );

  const categorySpend: CategorySpend[] = categories.map((c) => {
    const catSpent = spentByCat[c.id] ?? 0;
    const limit = limitMap.get(c.id) ?? c.defaultLimit;
    const pct = limit > 0 ? (catSpent / limit) * 100 : 0;
    return {
      categoryId: c.id,
      label: c.label,
      type: c.type,
      color: c.color,
      spent: catSpent,
      limit,
      pct,
      status: limit > 0 ? statusForPct(pct) : 'ok',
    };
  });
  categorySpend.sort((a, b) =>
    a.type === b.type ? b.spent - a.spent : a.type === 'essential' ? -1 : 1,
  );

  const day = dayOfMonth(month, now);
  const dim = daysInMonth(month);
  const burnRate = day > 0 ? spent / day : spent;
  const forecast = Math.round(burnRate * dim);

  return {
    month,
    totalSpent: spent,
    totalLimit,
    remaining: totalLimit - spent,
    totalPct,
    status: totalLimit > 0 ? statusForPct(totalPct) : 'ok',
    burnRatePerDay: Math.round(burnRate),
    forecast,
    forecastStatus: totalLimit > 0 ? statusForPct((forecast / totalLimit) * 100) : 'ok',
    dayOfMonth: day,
    daysInMonth: dim,
    categories: categorySpend,
  };
}

export function createDefaultBudget(
  month: string,
  categories: ExpenseCategory[],
  totalLimit: number = DEFAULT_TOTAL_MONTHLY_LIMIT,
): MonthlyBudget {
  const now = new Date().toISOString();
  return {
    id: month,
    month,
    totalLimit,
    categoryLimits: categories.map((c) => ({ categoryId: c.id, limit: c.defaultLimit })),
    createdAt: now,
    updatedAt: now,
  };
}

/** Предложение лимитов следующего месяца по факту предыдущего. */
export function buildCalibrationPlan(prevBudget: MonthlyBudget, stats: MonthStats): CalibrationPlan {
  const categoryLimits: CategoryBudget[] = stats.categories.map((c) => {
    let limit = c.limit;
    if (c.limit > 0) {
      if (c.spent > c.limit) limit = roundTo100(c.spent * 1.1);
      else if (c.spent >= c.limit * 0.85) limit = c.limit;
      else limit = Math.max(roundTo100(c.spent * 1.15), roundTo100(c.limit * 0.7));
    }
    return { categoryId: c.categoryId, limit };
  });

  return {
    totalLimit: Math.max(roundTo100(stats.totalSpent * 1.1), 0),
    categoryLimits,
    calibratedFrom: prevBudget.month,
    note: 'Автокалибровка: планка по факту прошлого месяца с запасом +10–15% (или сохранение при освоении 85–100%).',
  };
}

function roundTo100(x: number): number {
  return Math.round(x / 100) * 100;
}

const localDateKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

/** Осталось дней месяца, включая текущий день. */
export function remainingDaysIncludingToday(stats: MonthStats): number {
  return Math.max(stats.daysInMonth - stats.dayOfMonth + 1, 1);
}

/** Безопасный дневной остаток: остаток планки / оставшиеся дни (включая сегодня). */
export function safeToSpendPerDay(stats: MonthStats): number {
  return Math.max(stats.remaining, 0) / remainingDaysIncludingToday(stats);
}

/** Дневной остаток на импульсивные категории (на «радости»). */
export function impulseAllowancePerDay(stats: MonthStats): number {
  const impulse = stats.categories.filter((c) => c.type === 'impulse');
  const spent = impulse.reduce((sum, c) => sum + c.spent, 0);
  const limit = impulse.reduce((sum, c) => sum + c.limit, 0);
  return Math.max(limit - spent, 0) / remainingDaysIncludingToday(stats);
}

/** Количество подряд идущих дней без покупок в импульсивных категориях. */
export function computeImpulseStreak(
  expenses: Expense[],
  categories: ExpenseCategory[],
  now: Date = new Date(),
): number {
  const impulseIds = new Set(categories.filter((c) => c.type === 'impulse').map((c) => c.id));
  const dirtyDays = new Set<string>();
  for (const e of expenses) {
    if (e.items?.some((it) => impulseIds.has(it.categoryId))) {
      dirtyDays.add(e.date.slice(0, 10));
    }
  }
  if (dirtyDays.size === 0) return 0;
  const cursor = new Date(now);
  if (dirtyDays.has(localDateKey(cursor))) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  const MAX_STREAK_DAYS = 366;
  while (streak < MAX_STREAK_DAYS && !dirtyDays.has(localDateKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

/** Доля базовых трат к общим за месяц (процент «чистоты»). */
export function baseSharePercent(stats: MonthStats): number {
  if (stats.totalSpent <= 0) return 100;
  const base = stats.categories
    .filter((c) => c.type === 'essential')
    .reduce((sum, c) => sum + c.spent, 0);
  return Math.round((base / stats.totalSpent) * 100);
}
