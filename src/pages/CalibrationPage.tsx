import React, { useEffect, useState } from 'react';
import {
  SlidersHorizontal, Sparkles, Check, TrendingUp, TrendingDown, Target, Wallet, AlertTriangle,
  Timer, PiggyBank, ShoppingCart, Flame, CheckCircle2, Clock,
} from 'lucide-react';
import type {
  BudgetAdjustment, CalibrationPlan, CategorySpend, MonthStats, MonthlyBudget, Expense, WishlistItem,
} from '../types/finance';
import { useFinance } from '../context/FinanceContext';
import { useFamily } from '../context/FamilyContext';
import { buildCalibrationPlan, computeMonthStats } from '../utils/budgetEngine';
import { formatMonthLabel, formatMonthShort, shiftMonth } from '../utils/months';
import { getCategory, getCategoryIcon } from '../data/categories';
import { formatCurrency, pluralize } from '../utils/formatters';
import {
  statusBar, statusDot, statusLabel, statusSoftBg, statusText,
} from '../utils/statusStyles';

const round100 = (value: number) => Math.round(value / 100) * 100;

const shortDate = (iso: string) => {
  const [year, month, day] = iso.slice(0, 10).split('-');
  return year && month && day ? `${day}.${month}` : iso;
};

const adjustmentLabel = (categoryId: string) =>
  categoryId === 'total' ? 'Общая планка' : getCategory(categoryId).label;

const adjustmentColor = (categoryId: string) =>
  categoryId === 'total' ? '#7c3aed' : getCategory(categoryId).color;

const JournalIcon: React.FC<{ categoryId: string; size?: number }> = ({ categoryId, size = 13 }) => {
  if (categoryId === 'total') return <Wallet size={size} />;
  const Icon = getCategoryIcon(categoryId);
  return <Icon size={size} />;
};

/** Плавное снижение планки на импульсы и запас по базовым статьям. */
function recommendLimit(category: CategorySpend, engineLimit: number): number {
  if (category.type === 'essential') return engineLimit;
  if (category.limit <= 0 && category.spent <= 0) return 0;
  if (category.spent <= 0) return Math.max(round100(category.limit * 0.8), 0);
  if (category.spent > category.limit) return Math.max(round100(category.spent * 0.85), 300);
  if (category.spent >= category.limit * 0.8) return category.limit;
  return Math.min(round100(Math.max(category.spent * 1.2, category.limit * 0.8)), category.limit);
}

function buildRecommendations(stats: MonthStats, plan: CalibrationPlan): Record<string, number> {
  const result: Record<string, number> = {};
  if (stats.totalSpent <= 0) {
    for (const category of stats.categories) result[category.categoryId] = category.limit;
    return result;
  }
  const engineMap = new Map<string, number>(
    plan.categoryLimits.map((item): [string, number] => [item.categoryId, item.limit]),
  );
  for (const category of stats.categories) {
    result[category.categoryId] = recommendLimit(
      category,
      engineMap.get(category.categoryId) ?? category.limit,
    );
  }
  return result;
}

interface DraftState {
  total: string;
  limits: Record<string, string>;
}

interface RowProps {
  category: CategorySpend;
  recommended: number;
  value: string;
  onChange: (value: string) => void;
}

const CalibrationRow: React.FC<RowProps> = ({ category, recommended, value, onChange }) => {
  const { privacyMode } = useFamily();
  const Icon = getCategoryIcon(category.categoryId);
  const money = (amount: number) => (privacyMode ? '•••• ₽' : formatCurrency(amount));

  const hint = category.type === 'impulse'
    ? category.spent > category.limit
      ? '−15% от факта'
      : category.spent >= category.limit * 0.8
        ? 'Держим планку'
        : category.spent > 0
          ? 'Сужаем планку'
          : 'Без изменений'
    : category.spent > 0
      ? 'Факт + запас'
      : 'Без изменений';

  return (
    <div className="p-3">
      <div className="flex items-start gap-2">
        <div
          className="w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0"
          style={{ backgroundColor: `${category.color}1A`, color: category.color }}
        >
          <Icon size={15} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[11px] font-bold text-gray-900 dark:text-white truncate">
              {category.label}
            </span>
            <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full border flex-shrink-0 ${statusSoftBg(category.status)}`}>
              {statusLabel(category.status)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 mt-0.5">
            <span className="text-[9.5px] text-gray-400 truncate">
              Факт {money(category.spent)} · планка {money(category.limit)}
            </span>
            <span className={`text-[9.5px] font-bold ${statusText(category.status)} flex-shrink-0`}>
              {category.limit > 0 ? `${Math.round(category.pct)}%` : '—'}
            </span>
          </div>
          <div className="h-1 w-full bg-gray-100 dark:bg-gray-800 rounded-full overflow-hidden mt-1">
            <div
              className={`h-full rounded-full ${statusBar(category.status)}`}
              style={{ width: `${Math.min(Math.max(category.pct, category.spent > 0 ? 4 : 0), 100)}%` }}
            />
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 mt-2 pl-10">
        <button
          type="button"
          onClick={() => onChange(String(recommended))}
          className="flex-1 min-w-0 flex items-center gap-1 px-2 py-1.5 rounded-xl bg-purple-50 dark:bg-purple-950/50 border border-purple-100 dark:border-purple-900/50 text-purple-700 dark:text-purple-300 text-[9.5px] font-bold hover:bg-purple-100 dark:hover:bg-purple-950/80 transition-colors"
          title="Подставить рекомендацию"
        >
          <Sparkles size={10} className="flex-shrink-0" />
          <span className="truncate">{hint} · {money(recommended)}</span>
        </button>
        <div className="flex items-center gap-0.5 px-2 py-1.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-[#1a202c] flex-shrink-0">
          <input
            value={value}
            onChange={(e) => onChange(e.target.value)}
            inputMode="decimal"
            className="w-12 bg-transparent text-[11px] font-black text-gray-900 dark:text-white text-right focus:outline-none placeholder:text-gray-400"
            placeholder="0"
            title="Новый лимит"
          />
          <span className="text-[9px] font-bold text-gray-400">₽</span>
        </div>
      </div>
    </div>
  );
};

interface EditorProps {
  stats: MonthStats;
  plan: CalibrationPlan;
  targetMonth: string;
  targetBudget?: MonthlyBudget;
  isCurrentTarget: boolean;
  onSave: (plan: CalibrationPlan) => void;
}

const PlanEditor: React.FC<EditorProps> = ({
  stats, plan, targetMonth, targetBudget, isCurrentTarget, onSave,
}) => {
  const { privacyMode } = useFamily();
  const recommendations = buildRecommendations(stats, plan);
  const money = (amount: number) => (privacyMode ? '•••• ₽' : formatCurrency(amount));
  const targetLabel = formatMonthLabel(targetMonth);

  const makeRecommendationDraft = (): DraftState => {
    const limits: Record<string, string> = {};
    for (const category of stats.categories) {
      limits[category.categoryId] = String(recommendations[category.categoryId] ?? 0);
    }
    const total = stats.categories.reduce(
      (sum, category) => sum + (recommendations[category.categoryId] ?? 0),
      0,
    );
    return { total: String(round100(total)), limits };
  };

  const makeBudgetDraft = (budget: MonthlyBudget): DraftState => {
    const limits: Record<string, string> = {};
    for (const category of stats.categories) {
      const saved = budget.categoryLimits.find((item) => item.categoryId === category.categoryId);
      limits[category.categoryId] = String(saved?.limit ?? category.limit);
    }
    return { total: String(budget.totalLimit), limits };
  };

  const [draft, setDraft] = useState<DraftState>(() =>
    targetBudget ? makeBudgetDraft(targetBudget) : makeRecommendationDraft(),
  );
  const [saved, setSaved] = useState(false);

  const recommendedTotal = stats.categories.reduce(
    (sum, category) => sum + (recommendations[category.categoryId] ?? 0),
    0,
  );
  const categoryTotal = stats.categories.reduce(
    (sum, category) => sum + (Number(draft.limits[category.categoryId]) || 0),
    0,
  );
  const totalValue = Number(draft.total) || 0;
  const diff = categoryTotal - totalValue;

  const setLimit = (categoryId: string, value: string) => {
    setSaved(false);
    setDraft((prev) => ({ ...prev, limits: { ...prev.limits, [categoryId]: value } }));
  };

  const applyRecommendations = () => {
    setSaved(false);
    setDraft(makeRecommendationDraft());
  };

  const handleSave = () => {
    onSave({
      totalLimit: Math.max(totalValue, 0),
      categoryLimits: stats.categories.map((category) => ({
        categoryId: category.categoryId,
        limit: Math.max(Number(draft.limits[category.categoryId]) || 0, 0),
      })),
      calibratedFrom: stats.month,
      note: isCurrentTarget
        ? `Планка на ${targetLabel} скорректирована вручную (${stats.month === targetMonth ? 'факт месяца учтён' : 'по факту прошлого месяца'}).`
        : `Калибровка по факту ${formatMonthLabel(stats.month)}: базовые — факт с запасом, импульсивные — −15% от факта при перерасходе.`,
    });
    setSaved(true);
  };

  const renderGroup = (title: string, type: 'essential' | 'impulse', hint: string) => {
    const list = stats.categories.filter((category) => category.type === type);
    const groupRecommended = list.reduce(
      (sum, category) => sum + (recommendations[category.categoryId] ?? 0),
      0,
    );
    return (
      <div>
        <div className="flex items-center justify-between mb-1.5 px-1">
          <div className="min-w-0">
            <h3 className="text-xs font-bold uppercase tracking-wider text-gray-400 dark:text-gray-400">
              {title}
            </h3>
            <p className="text-[10px] text-gray-400 dark:text-gray-500 truncate">{hint}</p>
          </div>
          <span className="text-[10px] font-bold text-purple-700 dark:text-purple-300 flex-shrink-0">
            {money(groupRecommended)}
          </span>
        </div>
        <div className="bg-white dark:bg-[#161b26] rounded-3xl border border-purple-100/60 dark:border-purple-500/20 shadow-sm divide-y divide-gray-100 dark:divide-gray-800 overflow-hidden">
          {list.map((category) => (
            <CalibrationRow
              key={category.categoryId}
              category={category}
              recommended={recommendations[category.categoryId] ?? 0}
              value={draft.limits[category.categoryId] ?? ''}
              onChange={(value) => setLimit(category.categoryId, value)}
            />
          ))}
        </div>
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-3.5">
      <div className="relative overflow-hidden rounded-3xl p-5 shadow-lg text-white bg-gradient-to-br from-purple-800 via-purple-700 to-indigo-900 dark:from-purple-950 dark:via-purple-900 dark:to-slate-950 border border-purple-400/25 dark:border-purple-500/30">
        <div className="absolute -top-10 -right-10 w-32 h-32 bg-purple-400/20 rounded-full blur-2xl" />
        <div className="relative">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <div className="flex items-center gap-1.5 min-w-0">
              <Target size={15} className="text-purple-200 flex-shrink-0" />
              <span className="text-[11px] font-bold text-purple-200 uppercase tracking-wider truncate">
                Планка на {targetLabel}
              </span>
            </div>
            {saved && (
              <span className="inline-flex items-center gap-1 text-[9px] font-bold bg-emerald-500/20 text-emerald-200 border border-emerald-400/30 px-2 py-0.5 rounded-full flex-shrink-0">
                <Check size={10} /> Сохранено
              </span>
            )}
          </div>
          <div className="flex items-end gap-1.5">
            <input
              value={draft.total}
              onChange={(e) => {
                setSaved(false);
                setDraft((prev) => ({ ...prev, total: e.target.value }));
              }}
              inputMode="decimal"
              className="w-full bg-transparent text-3xl font-black tracking-tight text-white focus:outline-none placeholder:text-white/40"
              placeholder="0"
            />
            <span className="text-lg font-black text-purple-200 flex-shrink-0 mb-1">₽</span>
          </div>
          <p className="text-[10px] text-purple-200/80 mt-1">
            Сумма лимитов по категориям: {money(categoryTotal)}
            {Math.abs(diff) >= 1 && (
              <span className={diff > 0 ? 'text-amber-300' : 'text-emerald-300'}>
                {diff > 0 ? ` · на ${money(diff)} больше общей планки` : ` · запас ${money(-diff)}`}
              </span>
            )}
          </p>
        </div>
      </div>

      <div className="p-2.5 rounded-2xl bg-purple-50/70 dark:bg-purple-950/40 border border-purple-100 dark:border-purple-900/50">
        <div className="flex items-start gap-1.5">
          <Sparkles size={12} className="text-purple-600 dark:text-purple-400 flex-shrink-0 mt-0.5" />
          <p className="text-[10px] leading-relaxed text-purple-900 dark:text-purple-200">
            {isCurrentTarget
              ? 'Это планка текущего месяца: после сохранения она сразу изменит прогресс и прогноз на Дашборде.'
              : 'Планка будущего месяца: можно изменить в любой момент, текущий бюджет не пострадает.'}
          </p>
        </div>
      </div>

      <div className="flex gap-2">
        <button
          type="button"
          onClick={applyRecommendations}
          className="flex-1 py-2 px-2.5 rounded-xl bg-white dark:bg-[#1a202c] border border-purple-200 dark:border-purple-800 text-purple-700 dark:text-purple-300 text-[10.5px] font-bold flex items-center justify-center gap-1.5 active:scale-[0.99] transition-all"
        >
          <Sparkles size={12} />
          <span>Применить рекомендации ({money(round100(recommendedTotal))})</span>
        </button>
      </div>

      {renderGroup('Базовые расходы', 'essential', 'Факт месяца + запас на рост цен')}
      {renderGroup('Импульсивные · зона внимания', 'impulse', 'Плавно снижаем планку от перерасхода')}

      <div className="flex gap-2">
        <button
          type="button"
          onClick={handleSave}
          className="flex-1 py-3 bg-purple-700 hover:bg-purple-800 text-white rounded-2xl font-bold text-xs shadow-lg shadow-purple-500/25 active:scale-[0.99] transition-all flex items-center justify-center gap-1.5"
        >
          <Check size={15} />
          <span>Сохранить план на {targetLabel}</span>
        </button>
      </div>

      {saved && (
        <div className="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/50 text-[11px] text-emerald-800 dark:text-emerald-300 font-medium">
          План сохранён. {isCurrentTarget
            ? 'Новые лимиты уже применяются к текущему месяцу.'
            : `Бюджет с ${targetLabel} будет считаться по новым лимитам.`}
        </div>
      )}
    </div>
  );
};

interface JournalProps {
  adjustments: BudgetAdjustment[];
  currentMonthKey: string;
}

const AdjustmentJournal: React.FC<JournalProps> = ({ adjustments, currentMonthKey }) => {
  const { privacyMode } = useFamily();
  const money = (amount: number) => (privacyMode ? '•••• ₽' : formatCurrency(amount));

  const monthRaises = adjustments.filter(
    (item) => item.date.slice(0, 7) === currentMonthKey && item.delta > 0,
  );
  const monthCuts = adjustments.filter(
    (item) => item.date.slice(0, 7) === currentMonthKey && item.delta < 0,
  );
  const raiseSum = monthRaises.reduce((sum, item) => sum + item.delta, 0);
  const cutSum = Math.abs(monthCuts.reduce((sum, item) => sum + item.delta, 0));

  const categoryRaises = monthRaises.filter((item) => item.categoryId !== 'total');
  const raiseSource = categoryRaises.length > 0 ? categoryRaises : monthRaises;
  const categoryCounts: Record<string, number> = {};
  for (const item of raiseSource) {
    categoryCounts[item.categoryId] = (categoryCounts[item.categoryId] ?? 0) + 1;
  }
  const topCategoryId = Object.entries(categoryCounts).sort((a, b) => b[1] - a[1])[0]?.[0];
  const topCategoryLabel = topCategoryId ? adjustmentLabel(topCategoryId) : '';
  const sorted = [...adjustments].sort((a, b) => b.date.localeCompare(a.date));

  return (
    <div className="bg-white dark:bg-[#161b26] rounded-3xl p-4 shadow-sm border border-purple-100/60 dark:border-purple-500/20 card-animate transition-colors">
      <div className="flex items-center justify-between gap-2 mb-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center flex-shrink-0">
            <AlertTriangle size={16} />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-gray-900 dark:text-white tracking-tight truncate">
              Журнал корректировок
            </h3>
            <p className="text-[10px] text-gray-400 truncate">
              Самоконтроль: как менялись ваши планки
            </p>
          </div>
        </div>
        <span className="text-[9.5px] font-bold px-2 py-0.5 rounded-full border bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-900/60 flex-shrink-0">
          {sorted.length} событий
        </span>
      </div>

      <div
        className={`p-3 rounded-2xl border ${
          monthRaises.length > 0
            ? 'bg-amber-50/80 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900/50'
            : 'bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/50'
        }`}
      >
        {monthRaises.length > 0 ? (
          <p className="text-[11px] leading-relaxed text-amber-900 dark:text-amber-200">
            За {formatMonthLabel(currentMonthKey).toLowerCase()} вы поднимали планку{' '}
            <strong>{pluralize(monthRaises.length, 'раз', 'раза', 'раз')}</strong>, общий рост{' '}
            <strong>+{money(raiseSum)}</strong>, чаще всего —{' '}
            <strong>«{topCategoryLabel}»</strong>.
          </p>
        ) : (
          <p className="text-[11px] leading-relaxed text-emerald-800 dark:text-emerald-300">
            За {formatMonthLabel(currentMonthKey).toLowerCase()} планки не повышались — хороший знак.
          </p>
        )}
        {monthCuts.length > 0 && (
          <p className="text-[10px] text-gray-500 dark:text-gray-400 mt-1">
            Снижений за месяц: {monthCuts.length} на −{money(cutSum)}.
          </p>
        )}
      </div>

      <div className="mt-3 max-h-72 overflow-y-auto space-y-1.5 pr-0.5">
        {sorted.length === 0 ? (
          <p className="text-[11px] text-gray-400 dark:text-gray-500 py-3 text-center">
            Пока нет корректировок — планки остаются стабильными.
          </p>
        ) : (
          sorted.map((item) => (
            <div
              key={item.id}
              className="flex items-center gap-2 p-2 rounded-xl bg-gray-50 dark:bg-[#1a202c]/60 border border-gray-100 dark:border-gray-800"
            >
              <div
                className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0"
                style={{
                  backgroundColor: `${adjustmentColor(item.categoryId)}1A`,
                  color: adjustmentColor(item.categoryId),
                }}
              >
                <JournalIcon categoryId={item.categoryId} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold text-gray-800 dark:text-gray-200 truncate">
                    {adjustmentLabel(item.categoryId)}
                  </span>
                  <span className="text-[9px] text-gray-400 flex-shrink-0">
                    {shortDate(item.date)} · {formatMonthShort(item.targetMonth)}
                  </span>
                </div>
                <p className="text-[9.5px] text-gray-500 dark:text-gray-400 truncate">
                  было {money(item.oldLimit)} → стало {money(item.newLimit)}
                  <span className={`ml-1 font-bold ${item.delta > 0 ? 'text-rose-500' : 'text-emerald-500'}`}>
                    ({item.delta > 0 ? '+' : '−'}{money(Math.abs(item.delta))})
                  </span>
                </p>
              </div>
              {item.delta > 0 ? (
                <TrendingUp size={13} className="text-rose-400 flex-shrink-0" />
              ) : (
                <TrendingDown size={13} className="text-emerald-400 flex-shrink-0" />
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
};

interface RepeatedGroup {
  name: string;
  categoryId: string;
  count: number;
  amount: number;
}

interface StoreGroup {
  merchant: string;
  impulse: number;
  total: number;
}

function groupRepeatedItems(expenses: Expense[], month: string): RepeatedGroup[] {
  const map = new Map<string, RepeatedGroup>();
  for (const e of expenses) {
    if (!e.date?.startsWith(month)) continue;
    for (const it of e.items ?? []) {
      const name = (it.name || '').trim().toLowerCase();
      const key = `${it.categoryId}|${name}`;
      const cur = map.get(key) ?? { name: it.name || 'Без названия', categoryId: it.categoryId, count: 0, amount: 0 };
      cur.count += it.qty || 1;
      cur.amount += (it.price || 0) * (it.qty || 1);
      map.set(key, cur);
    }
  }
  return [...map.values()].sort((a, b) => b.amount - a.amount).slice(0, 5);
}

function groupStoresByImpulse(expenses: Expense[], month: string, impulseIds: Set<string>): StoreGroup[] {
  const map = new Map<string, StoreGroup>();
  for (const e of expenses) {
    if (!e.date?.startsWith(month)) continue;
    let impulse = 0;
    let total = 0;
    for (const it of e.items ?? []) {
      const amount = (it.price || 0) * (it.qty || 1);
      total += amount;
      if (impulseIds.has(it.categoryId)) impulse += amount;
    }
    if (total <= 0) continue;
    const cur = map.get(e.merchant) ?? { merchant: e.merchant, impulse: 0, total: 0 };
    cur.impulse += impulse;
    cur.total += total;
    map.set(e.merchant, cur);
  }
  return [...map.values()]
    .filter((s) => s.impulse > 0)
    .sort((a, b) => b.impulse / b.total - a.impulse / a.total)
    .slice(0, 3);
}

const AntiRatingTab: React.FC = () => {
  const { currentMonthKey, expenses, categories } = useFinance();
  const { privacyMode, viewScope, activeMember } = useFamily();
  const [month, setMonth] = useState(currentMonthKey);
  const previousMonthKey = shiftMonth(currentMonthKey, -1);
  const money = (v: number) => (privacyMode ? '•••• ₽' : formatCurrency(Math.round(v)));

  const monthExpenses = expenses.filter((e) => e.date?.startsWith(month));
  const scoped = viewScope === 'personal' && activeMember
    ? monthExpenses.filter(
        (e) =>
          e.memberId === activeMember.id ||
          (!e.memberId && e.memberName?.toLowerCase() === activeMember.name.toLowerCase()),
      )
    : monthExpenses;

  const impulseIds = new Set(categories.filter((c) => c.type === 'impulse').map((c) => c.id));
  const repeated = groupRepeatedItems(scoped, month);
  const stores = groupStoresByImpulse(scoped, month, impulseIds);

  return (
    <div className="flex flex-col gap-3.5">
      <div className="bg-gray-100/90 dark:bg-[#1a202c] p-1 rounded-2xl flex gap-1 border border-gray-200/60 dark:border-gray-800">
        {[
          { key: currentMonthKey, label: 'Текущий' },
          { key: previousMonthKey, label: 'Прошлый' },
        ].map((option) => {
          const active = month === option.key;
          return (
            <button
              key={option.key}
              onClick={() => setMonth(option.key)}
              className={`flex-1 py-1.5 px-3 rounded-xl text-xs font-bold transition-all ${
                active
                  ? 'bg-white dark:bg-[#252d3d] text-purple-700 dark:text-purple-300 shadow-xs'
                  : 'text-gray-500 hover:text-gray-900 dark:text-gray-400'
              }`}
            >
              {option.label} · {formatMonthShort(option.key)}
            </button>
          );
        })}
      </div>

      {/* Top-5 повторяющихся трат */}
      <div className="bg-white dark:bg-[#161b26] rounded-3xl p-4 shadow-sm border border-purple-100/60 dark:border-purple-500/20 card-animate transition-colors">
        <div className="flex items-center gap-2 mb-2.5">
          <div className="w-8 h-8 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center flex-shrink-0">
            <Flame size={16} />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-gray-900 dark:text-white tracking-tight truncate">
              Пожиратели бюджета
            </h3>
            <p className="text-[10px] text-gray-400 truncate">Топ-5 повторяющихся трат за месяц</p>
          </div>
        </div>
        {repeated.length === 0 ? (
          <p className="text-[11px] text-gray-400 dark:text-gray-500 py-3 text-center">
            Нет повторяющихся трат за {formatMonthLabel(month).toLowerCase()}.
          </p>
        ) : (
          <div className="space-y-1.5">
            {repeated.map((g) => {
              const category = getCategory(g.categoryId);
              const Icon = getCategoryIcon(category.id);
              return (
                <div key={`${g.categoryId}-${g.name}`} className="flex items-center gap-2 p-2 rounded-xl bg-gray-50 dark:bg-[#1a202c]/60 border border-gray-100 dark:border-gray-800">
                  <div
                    className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0"
                    style={{ backgroundColor: `${category.color}1A`, color: category.color }}
                  >
                    <Icon size={14} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-[11px] font-bold text-gray-800 dark:text-gray-200 truncate">
                      {g.name}
                    </p>
                    <p className="text-[9.5px] text-gray-400 truncate">
                      {category.label} · {pluralize(g.count, 'раз', 'раза', 'раз')}
                    </p>
                  </div>
                  <span className="text-[11px] font-black text-gray-900 dark:text-white flex-shrink-0">
                    {money(g.amount)}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Топ-3 магазина по доле импульсивных покупок */}
      <div className="bg-white dark:bg-[#161b26] rounded-3xl p-4 shadow-sm border border-purple-100/60 dark:border-purple-500/20 card-animate transition-colors">
        <div className="flex items-center gap-2 mb-2.5">
          <div className="w-8 h-8 rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center flex-shrink-0">
            <ShoppingCart size={16} />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-gray-900 dark:text-white tracking-tight truncate">
              Тихие убийцы
            </h3>
            <p className="text-[10px] text-gray-400 truncate">Топ-3 магазина по доле импульсивных покупок</p>
          </div>
        </div>
        {stores.length === 0 ? (
          <p className="text-[11px] text-gray-400 dark:text-gray-500 py-3 text-center">
            Импульсивных покупок за месяц не найдено — отличная дисциплина.
          </p>
        ) : (
          <div className="space-y-1.5">
            {stores.map((s) => {
              const share = s.total > 0 ? Math.round((s.impulse / s.total) * 100) : 0;
              return (
                <div key={s.merchant} className="flex items-center gap-2 p-2 rounded-xl bg-gray-50 dark:bg-[#1a202c]/60 border border-gray-100 dark:border-gray-800">
                  <div className="flex-1 min-w-0">
                    <p className="text-[11px] font-bold text-gray-800 dark:text-gray-200 truncate">{s.merchant}</p>
                    <div className="h-1 w-full bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden mt-1">
                      <div className="h-full rounded-full bg-rose-400" style={{ width: `${Math.min(share, 100)}%` }} />
                    </div>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <p className="text-[11px] font-black text-gray-900 dark:text-white">{share}%</p>
                    <p className="text-[9px] text-gray-400">{money(s.impulse)} импульс.</p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

const PauseTab: React.FC = () => {
  const { wishlist, addWishlist, resolveWishlist, categories } = useFinance();
  const { privacyMode, activeMember } = useFamily();
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [hours, setHours] = useState<24 | 48 | 72>(48);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const impulseCategories = categories.filter((c) => c.type === 'impulse');
  const money = (v: number) => (privacyMode ? '•••• ₽' : formatCurrency(Math.round(v)));
  const activeItems = [...wishlist.filter((w) => w.status === 'active')].sort((a, b) => a.unlockAt - b.unlockAt);
  const resolvedItems = wishlist.filter((w) => w.status !== 'active');
  const savedTotal = wishlist.filter((w) => w.status === 'saved').reduce((s, w) => s + w.price, 0);

  const openForm = () => {
    setCategoryId(impulseCategories[0]?.id ?? 'other');
    setShowForm(true);
  };

  const submit = () => {
    const p = Number(price);
    if (!name.trim() || !p || p <= 0) return;
    addWishlist({ name: name.trim(), price: p, categoryId: categoryId || 'other', hours });
    setName('');
    setPrice('');
    setShowForm(false);
  };

  const countdown = (item: WishlistItem) => {
    const left = Math.max(item.unlockAt - now, 0);
    const h = Math.floor(left / 3_600_000);
    const m = Math.floor((left % 3_600_000) / 60_000);
    const s = Math.floor((left % 60_000) / 1000);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div className="flex flex-col gap-3.5">
      {/* Мотивационный бейдж */}
      <div className="relative overflow-hidden rounded-3xl p-4 shadow-lg text-white bg-gradient-to-br from-emerald-700 via-emerald-600 to-teal-800 dark:from-emerald-950 dark:via-emerald-900 dark:to-slate-950 border border-emerald-400/25 dark:border-emerald-500/30">
        <div className="absolute -top-8 -right-8 w-28 h-28 bg-emerald-300/20 rounded-full blur-2xl" />
        <div className="relative flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center flex-shrink-0">
              <PiggyBank size={18} />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-bold text-emerald-100 uppercase tracking-wider truncate">
                Сэкономлено на паузах
              </p>
              <p className="text-2xl font-black tracking-tight">{money(savedTotal)}</p>
            </div>
          </div>
          <CheckCircle2 size={22} className="text-emerald-200 flex-shrink-0" />
        </div>
      </div>

      {/* Кнопка отложить хотелку */}
      {!showForm ? (
        <button
          onClick={openForm}
          className="w-full py-3 rounded-2xl bg-purple-700 hover:bg-purple-800 text-white font-bold text-xs shadow-lg shadow-purple-500/25 active:scale-[0.99] transition-all flex items-center justify-center gap-1.5"
        >
          <Timer size={15} />
          <span>Отложить хотелку</span>
        </button>
      ) : (
        <div className="bg-white dark:bg-[#161b26] rounded-3xl p-4 border border-purple-100/60 dark:border-purple-500/20 shadow-sm space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-gray-900 dark:text-white">Новая хотелка</h3>
            <button onClick={() => setShowForm(false)} className="text-[10px] text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 font-bold">
              Отмена
            </button>
          </div>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Название товара"
            className="w-full text-xs px-3 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-[#1a202c] text-gray-900 dark:text-white focus:outline-none focus:border-purple-500"
          />
          <div className="grid grid-cols-2 gap-2">
            <div className="flex items-center gap-1 px-3 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-[#1a202c]">
              <input
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                inputMode="decimal"
                placeholder="Цена"
                className="w-full bg-transparent text-xs font-bold text-gray-900 dark:text-white focus:outline-none"
              />
              <span className="text-[10px] font-bold text-gray-400">₽</span>
            </div>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="text-xs px-2 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-[#1a202c] text-gray-900 dark:text-white focus:outline-none focus:border-purple-500"
            >
              {impulseCategories.map((c) => (
                <option key={c.id} value={c.id}>{c.label}</option>
              ))}
            </select>
          </div>
          <div className="flex gap-1.5">
            {([24, 48, 72] as const).map((h) => (
              <button
                key={h}
                onClick={() => setHours(h)}
                className={`flex-1 py-1.5 rounded-xl text-[11px] font-bold transition-all ${
                  hours === h
                    ? 'bg-purple-700 text-white shadow-xs'
                    : 'bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400'
                }`}
              >
                {h}ч
              </button>
            ))}
          </div>
          <button
            onClick={submit}
            disabled={!name.trim() || !Number(price)}
            className="w-full py-2.5 rounded-xl bg-purple-700 hover:bg-purple-800 disabled:opacity-50 text-white font-bold text-xs transition-all flex items-center justify-center gap-1.5"
          >
            <Check size={14} />
            <span>Отложить на {hours}ч</span>
          </button>
        </div>
      )}

      {/* Активные хотелки */}
      {activeItems.length > 0 && (
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-gray-400 dark:text-gray-400 mb-1.5 px-1">
            Лист ожидания · {activeItems.length}
          </h3>
          <div className="space-y-2">
            {activeItems.map((item) => {
              const expired = now >= item.unlockAt;
              const category = getCategory(item.categoryId);
              const Icon = getCategoryIcon(category.id);
              return (
                <div key={item.id} className="bg-white dark:bg-[#161b26] rounded-3xl p-3.5 border border-purple-100/60 dark:border-purple-500/20 shadow-sm">
                  <div className="flex items-start gap-2.5">
                    <div
                      className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0"
                      style={{ backgroundColor: `${category.color}1A`, color: category.color }}
                    >
                      <Icon size={16} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-gray-900 dark:text-white truncate">{item.name}</span>
                        <span className="text-xs font-black text-gray-900 dark:text-white flex-shrink-0">{money(item.price)}</span>
                      </div>
                      <p className="text-[10px] text-gray-400 mt-0.5">{category.label}</p>
                      <div className="flex items-center gap-1.5 mt-1.5">
                        <Clock size={12} className={expired ? 'text-emerald-500' : 'text-purple-500'} />
                        <span className={`text-[11px] font-bold font-mono ${expired ? 'text-emerald-600 dark:text-emerald-400' : 'text-purple-700 dark:text-purple-300'}`}>
                          {expired ? 'Разблокировано' : countdown(item)}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2 mt-3">
                    <button
                      onClick={() => resolveWishlist(item.id, 'saved')}
                      className="py-2 px-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-900/60 text-emerald-700 dark:text-emerald-300 text-[10.5px] font-bold flex items-center justify-center gap-1 hover:bg-emerald-100 dark:hover:bg-emerald-950/80 active:scale-[0.98] transition-all"
                    >
                      <PiggyBank size={12} />
                      <span>Перегорел (в копилку!)</span>
                    </button>
                    <button
                      onClick={() => resolveWishlist(item.id, 'bought', { id: activeMember.id, name: activeMember.name })}
                      className="py-2 px-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-[10.5px] font-bold flex items-center justify-center gap-1 active:scale-[0.98] transition-all"
                    >
                      <ShoppingCart size={12} />
                      <span>Всё же купить</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Завершённые */}
      {resolvedItems.length > 0 && (
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-gray-400 dark:text-gray-400 mb-1.5 px-1">
            Завершённые · {resolvedItems.length}
          </h3>
          <div className="space-y-1.5">
            {resolvedItems.map((item) => {
              const bought = item.status === 'bought';
              return (
                <div key={item.id} className="flex items-center gap-2 p-2.5 rounded-2xl bg-white dark:bg-[#161b26] border border-gray-100 dark:border-gray-800">
                  {bought ? (
                    <ShoppingCart size={14} className="text-purple-400 flex-shrink-0" />
                  ) : (
                    <PiggyBank size={14} className="text-emerald-500 flex-shrink-0" />
                  )}
                  <span className="flex-1 min-w-0 text-[11px] font-semibold text-gray-700 dark:text-gray-200 truncate">{item.name}</span>
                  <span className="text-[10px] font-bold text-gray-400 flex-shrink-0">{money(item.price)}</span>
                  <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full flex-shrink-0 ${bought ? 'bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300' : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'}`}>
                    {bought ? 'Куплено' : 'В копилку'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

const CalibrationPage: React.FC = () => {
  const {
    currentMonthKey, expenses, categories, getBudget, saveCalibration, budgets, budgetAdjustments,
  } = useFinance();
  const { privacyMode, viewScope, activeMember } = useFamily();
  const [compareMonth, setCompareMonth] = useState(currentMonthKey);
  const [targetMode, setTargetMode] = useState<'current' | 'next'>('current');
  const [tab, setTab] = useState<'plans' | 'antirating' | 'pause'>('plans');

  const previousMonthKey = shiftMonth(currentMonthKey, -1);
  const nextMonthKey = shiftMonth(currentMonthKey, 1);
  const targetMonth = targetMode === 'current' ? currentMonthKey : nextMonthKey;

  const monthExpenses = expenses.filter((expense) => expense.date?.startsWith(compareMonth));
  const scopedExpenses = viewScope === 'personal' && activeMember
    ? monthExpenses.filter(
        (expense) =>
          expense.memberId === activeMember.id ||
          (!expense.memberId && expense.memberName?.toLowerCase() === activeMember.name.toLowerCase()),
      )
    : monthExpenses;
  const stats = computeMonthStats(scopedExpenses, getBudget(compareMonth), categories, compareMonth);
  const plan = buildCalibrationPlan(getBudget(compareMonth), stats);
  const money = (amount: number) => (privacyMode ? '•••• ₽' : formatCurrency(amount));

  const baseSpent = stats.categories
    .filter((category) => category.type === 'essential')
    .reduce((sum, category) => sum + category.spent, 0);
  const impulseSpent = stats.categories
    .filter((category) => category.type === 'impulse')
    .reduce((sum, category) => sum + category.spent, 0);

  return (
    <div className="px-4 pt-3 pb-6 flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-extrabold text-gray-900 dark:text-white tracking-tight">
            Калибровка месяца
          </h1>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
            Сравните факт с планкой и настройте лимиты
          </p>
        </div>
        <div className="w-10 h-10 rounded-2xl bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 flex items-center justify-center border border-purple-100 dark:border-purple-900/50">
          <SlidersHorizontal size={19} />
        </div>
      </div>

      {/* Sub-tabs switcher */}
      <div className="bg-gray-100/90 dark:bg-[#1a202c] p-1 rounded-2xl flex gap-1 border border-gray-200/60 dark:border-gray-800">
        {[
          { id: 'plans' as const, label: 'Планки', icon: Target },
          { id: 'antirating' as const, label: 'Антирейтинг', icon: TrendingDown },
          { id: 'pause' as const, label: 'Пауза 48ч', icon: Timer },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setTab(item.id)}
              className={`flex-1 py-1.5 px-1 rounded-xl text-[11px] font-bold transition-all flex items-center justify-center gap-1 ${
                active
                  ? 'bg-white dark:bg-[#252d3d] text-purple-700 dark:text-purple-300 shadow-xs'
                  : 'text-gray-500 hover:text-gray-900 dark:text-gray-400'
              }`}
            >
              <Icon size={13} className="flex-shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </div>

      {tab === 'plans' && (
        <>
      {/* Target month: current or next */}
      <div>
        <div className="flex items-center justify-between mb-1.5 px-1">
          <h2 className="text-xs font-bold uppercase tracking-wider text-gray-400 dark:text-gray-400">
            Настраиваем планку
          </h2>
          <span className="text-[10px] text-purple-600 dark:text-purple-400 font-semibold">
            сохраняется сразу
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {[
            { mode: 'current' as const, title: 'Текущий месяц', month: currentMonthKey, note: 'сразу на Дашборде' },
            { mode: 'next' as const, title: 'Следующий месяц', month: nextMonthKey, note: 'план на будущее' },
          ].map((option) => {
            const isSelected = targetMode === option.mode;
            return (
              <button
                key={option.mode}
                onClick={() => setTargetMode(option.mode)}
                className={`p-3 rounded-2xl border text-left transition-all ${
                  isSelected
                    ? 'bg-purple-700 text-white border-purple-700 shadow-lg shadow-purple-500/20'
                    : 'bg-white dark:bg-[#161b26] text-gray-900 dark:text-white border-purple-100 dark:border-purple-500/20 hover:border-purple-300'
                }`}
              >
                <span className={`text-[10px] font-bold uppercase tracking-wider block ${isSelected ? 'text-purple-200' : 'text-gray-400'}`}>
                  {option.title}
                </span>
                <span className="text-sm font-black block mt-0.5">
                  {formatMonthLabel(option.month)}
                </span>
                <span className={`text-[9.5px] block mt-0.5 ${isSelected ? 'text-purple-200' : 'text-gray-400'}`}>
                  {option.note}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Compare month switcher */}
      <div>
        <h2 className="text-xs font-bold uppercase tracking-wider text-gray-400 dark:text-gray-400 mb-1.5 px-1">
          Сравниваем факт
        </h2>
        <div className="bg-gray-100/90 dark:bg-[#1a202c] p-1 rounded-2xl flex gap-1 border border-gray-200/60 dark:border-gray-800 shadow-2xs">
          {[
            { key: currentMonthKey, label: 'Текущий' },
            { key: previousMonthKey, label: 'Прошлый' },
          ].map((option) => {
            const isSelected = compareMonth === option.key;
            return (
              <button
                key={option.key}
                onClick={() => setCompareMonth(option.key)}
                className={`flex-1 py-1.5 px-3 rounded-xl text-xs font-bold transition-all ${
                  isSelected
                    ? 'bg-white dark:bg-[#252d3d] text-purple-700 dark:text-purple-300 shadow-xs'
                    : 'text-gray-500 hover:text-gray-900 dark:text-gray-400'
                }`}
              >
                {option.label} · {formatMonthShort(option.key)}
              </button>
            );
          })}
        </div>
      </div>

      {/* Fact vs limit overview */}
      <div className="bg-white dark:bg-[#161b26] rounded-3xl p-4 shadow-sm border border-purple-100/60 dark:border-purple-500/20 card-animate transition-colors">
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-gray-900 dark:text-white tracking-tight truncate">
              Факт vs планка · {formatMonthLabel(compareMonth)}
            </h2>
            <p className="text-[10.5px] text-gray-400 truncate">
              {stats.dayOfMonth} из {stats.daysInMonth} дней месяца
            </p>
          </div>
          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border flex-shrink-0 ${statusSoftBg(stats.status)}`}>
            {statusLabel(stats.status)}
          </span>
        </div>

        <div className="flex items-baseline justify-between gap-2">
          <span className="text-2xl font-black text-gray-900 dark:text-white">{money(stats.totalSpent)}</span>
          <span className="text-[11px] font-semibold text-gray-400">из {money(stats.totalLimit)}</span>
        </div>
        <div className="h-2 w-full rounded-full bg-gray-100 dark:bg-gray-800 overflow-hidden mt-1.5">
          <div
            className={`h-full rounded-full transition-all duration-500 ${statusBar(stats.status)}`}
            style={{ width: `${Math.min(Math.max(stats.totalPct, stats.totalSpent > 0 ? 3 : 0), 100)}%` }}
          />
        </div>

        <div className="grid grid-cols-3 gap-2 mt-3">
          <div className="p-2 rounded-xl bg-gray-50 dark:bg-[#1a202c] border border-gray-100 dark:border-gray-800">
            <p className="text-[9px] text-gray-400 font-medium">Базовые</p>
            <p className="text-[11px] font-black text-gray-900 dark:text-white truncate">{money(baseSpent)}</p>
          </div>
          <div className="p-2 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-100 dark:border-amber-900/40">
            <p className="text-[9px] text-amber-600 dark:text-amber-400 font-medium">Импульсы</p>
            <p className="text-[11px] font-black text-gray-900 dark:text-white truncate">{money(impulseSpent)}</p>
          </div>
          <div className="p-2 rounded-xl bg-gray-50 dark:bg-[#1a202c] border border-gray-100 dark:border-gray-800">
            <p className="text-[9px] text-gray-400 font-medium flex items-center gap-0.5">
              <TrendingUp size={9} /> Прогноз
            </p>
            <p className={`text-[11px] font-black truncate ${stats.forecastStatus === 'over' ? 'text-rose-500' : 'text-gray-900 dark:text-white'}`}>
              {money(stats.forecast)}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-center gap-3 mt-3 pt-2 border-t border-gray-100 dark:border-gray-800 text-[9px] font-semibold text-gray-400">
          <span className="flex items-center gap-1"><span className={`w-1.5 h-1.5 rounded-full ${statusDot('ok')}`} /> в норме</span>
          <span className="flex items-center gap-1"><span className={`w-1.5 h-1.5 rounded-full ${statusDot('warning')}`} /> риск</span>
          <span className="flex items-center gap-1"><span className={`w-1.5 h-1.5 rounded-full ${statusDot('over')}`} /> перерасход</span>
        </div>
      </div>

      <PlanEditor
        key={`${targetMonth}-${compareMonth}`}
        stats={stats}
        plan={plan}
        targetMonth={targetMonth}
        targetBudget={budgets[targetMonth]}
        isCurrentTarget={targetMonth === currentMonthKey}
        onSave={(nextPlan) => saveCalibration(targetMonth, nextPlan)}
      />

      <AdjustmentJournal adjustments={budgetAdjustments} currentMonthKey={currentMonthKey} />
        </>
      )}

      {tab === 'antirating' && <AntiRatingTab />}
      {tab === 'pause' && <PauseTab />}
    </div>
  );
};

export default CalibrationPage;
