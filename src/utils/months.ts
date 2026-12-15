const MONTH_NAMES = [
  'Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь',
  'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь',
];

const MONTH_SHORT = [
  'Янв', 'Фев', 'Мар', 'Апр', 'Май', 'Июн',
  'Июл', 'Авг', 'Сен', 'Окт', 'Ноя', 'Дек',
];

/** Сдвиг 'YYYY-MM' на delta месяцев (отрицательное значение — назад). */
export function shiftMonth(key: string, delta: number): string {
  const [y, m] = key.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/** '2026-12' → 'Декабрь 2026'. */
export function formatMonthLabel(key: string): string {
  const [y, m] = key.split('-').map(Number);
  return `${MONTH_NAMES[m - 1] ?? ''} ${y}`.trim();
}

/** '2026-12' → 'Дек'. */
export function formatMonthShort(key: string): string {
  const [, m] = key.split('-').map(Number);
  return MONTH_SHORT[m - 1] ?? '';
}

/** Последние count месяцев, начиная с from (включительно), от новых к старым. */
export function lastMonths(count: number, from: string): string[] {
  return Array.from({ length: count }, (_, i) => shiftMonth(from, -i));
}
