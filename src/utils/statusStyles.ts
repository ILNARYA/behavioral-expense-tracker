import type { BudgetStatus } from '../types/finance';

/** Числовые подписи статусов бюджета. */
export function statusLabel(status: BudgetStatus): string {
  if (status === 'over') return 'Перерасход';
  if (status === 'warning') return 'Риск';
  return 'В норме';
}

export function statusText(status: BudgetStatus): string {
  if (status === 'over') return 'text-rose-600 dark:text-rose-400';
  if (status === 'warning') return 'text-amber-600 dark:text-amber-400';
  return 'text-emerald-600 dark:text-emerald-400';
}

export function statusBar(status: BudgetStatus): string {
  if (status === 'over') return 'bg-rose-500';
  if (status === 'warning') return 'bg-amber-500';
  return 'bg-emerald-500';
}

export function statusSoftBg(status: BudgetStatus): string {
  if (status === 'over') {
    return 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-900/60';
  }
  if (status === 'warning') {
    return 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-900/60';
  }
  return 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-900/60';
}

export function statusDot(status: BudgetStatus): string {
  if (status === 'over') return 'bg-rose-500';
  if (status === 'warning') return 'bg-amber-500';
  return 'bg-emerald-500';
}
