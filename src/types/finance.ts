// === ФИНАНСОВЫЙ ДОМЕН «Поведенческий трекер расходов» ===

export type ExpenseCategoryType = 'essential' | 'impulse';

export interface ExpenseCategory {
  id: string;
  label: string;
  type: ExpenseCategoryType;
  color: string;
  /** Месячный лимит по умолчанию; 0 — без индивидуальной планки. */
  defaultLimit: number;
  /** Ключевые слова для автоопределения категории по названию позиции. */
  keywords: string[];
}

export interface ReceiptItem {
  id: string;
  name: string;
  price: number;
  qty: number;
  categoryId: string;
  /** 0..1 — уверенность автоопределения категории (для Vision). */
  categoryConfidence?: number;
}

export type ExpenseSource = 'manual' | 'vision';

/** Один чек (или ручная трата), разбитый на позиции. */
export interface Expense {
  id: string;
  merchant: string;
  date: string; // YYYY-MM-DD
  total: number;
  fiscalNumber?: string;
  imageRef?: string;
  source: ExpenseSource;
  memberId?: string;
  memberName?: string;
  items: ReceiptItem[];
}

export interface CategoryBudget {
  categoryId: string;
  limit: number;
}

export interface MonthlyBudget {
  id: string; // 'YYYY-MM'
  month: string; // 'YYYY-MM'
  totalLimit: number;
  categoryLimits: CategoryBudget[];
  calibratedFrom?: string;
  calibrationNote?: string;
  createdAt: string;
  updatedAt: string;
}

export type BudgetStatus = 'ok' | 'warning' | 'over';

export interface CategorySpend {
  categoryId: string;
  label: string;
  type: ExpenseCategoryType;
  color: string;
  spent: number;
  limit: number;
  pct: number;
  status: BudgetStatus;
}

export interface MonthStats {
  month: string;
  totalSpent: number;
  totalLimit: number;
  remaining: number;
  totalPct: number;
  status: BudgetStatus;
  burnRatePerDay: number;
  forecast: number;
  forecastStatus: BudgetStatus;
  dayOfMonth: number;
  daysInMonth: number;
  categories: CategorySpend[];
}

export interface CalibrationPlan {
  totalLimit: number;
  categoryLimits: CategoryBudget[];
  calibratedFrom: string;
  note: string;
}

/** История ручных корректировок планки (журнал самоконтроля). */
export interface BudgetAdjustment {
  id: string;
  /** Дата события: локальная YYYY-MM-DD. */
  date: string;
  /** Месяц, на который менялась планка: YYYY-MM. */
  targetMonth: string;
  /** id категории или 'total' для общей планки. */
  categoryId: string;
  oldLimit: number;
  newLimit: number;
  delta: number;
}

/** Отложенная импульсивная покупка (лист ожидания «Пауза 48ч»). */
export interface WishlistItem {
  id: string;
  name: string;
  price: number;
  categoryId: string;
  /** Когда добавлено (epoch ms). */
  createdAt: number;
  /** Момент разблокировки (epoch ms). */
  unlockAt: number;
  status: 'active' | 'saved' | 'bought';
  resolvedAt?: number;
}
