import React from 'react';
import { TrendingUp, CreditCard, ArrowRight, EyeOff, SlidersHorizontal } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { BudgetStatus, MonthStats } from '../../types/finance';
import { useFamily } from '../../context/FamilyContext';
import { formatCurrency, pluralize } from '../../utils/formatters';
import { statusBar, statusLabel } from '../../utils/statusStyles';

interface Props {
  stats: MonthStats;
  monthLabel: string;
  receiptCount: number;
}

const forecastText: Record<BudgetStatus, string> = {
  ok: 'text-emerald-300',
  warning: 'text-amber-300',
  over: 'text-rose-300',
};

const forecastChip: Record<BudgetStatus, string> = {
  ok: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/30',
  warning: 'bg-amber-500/20 text-amber-200 border-amber-400/30',
  over: 'bg-rose-500/20 text-rose-200 border-rose-400/30',
};

const SpendingSummary: React.FC<Props> = ({ stats, monthLabel, receiptCount }) => {
  const navigate = useNavigate();
  const { privacyMode } = useFamily();

  const baseSpent = stats.categories
    .filter((c) => c.type === 'essential')
    .reduce((s, c) => s + c.spent, 0);
  const impulseSpent = stats.categories
    .filter((c) => c.type === 'impulse')
    .reduce((s, c) => s + c.spent, 0);

  const masked = (value: number) => (privacyMode ? '•••••• ₽' : formatCurrency(value));
  const forecastDelta = stats.forecast - stats.totalLimit;
  const daysLeft = Math.max(stats.daysInMonth - stats.dayOfMonth, 0);
  const progress = Math.min(stats.totalPct, 100);

  return (
    <div className="relative overflow-hidden rounded-3xl p-5 shadow-lg card-animate text-white bg-gradient-to-br from-purple-800 via-purple-700 to-indigo-900 dark:from-purple-950 dark:via-purple-900 dark:to-slate-950 border border-purple-400/25 dark:border-purple-500/30">
      <div className="absolute -top-12 -right-12 w-36 h-36 bg-purple-400/20 rounded-full blur-2xl pointer-events-none" />
      <div className="absolute -bottom-10 -left-10 w-32 h-32 bg-indigo-500/20 rounded-full blur-xl pointer-events-none" />

      <div className="relative z-10">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-white/15 backdrop-blur-md flex items-center justify-center">
              <CreditCard size={18} className="text-purple-200" />
            </div>
            <span className="text-xs font-bold text-purple-200 uppercase tracking-wider">
              Бюджет месяца
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            {privacyMode && (
              <span className="inline-flex items-center gap-1 text-[10px] bg-purple-500/30 border border-purple-400/30 px-2 py-0.5 rounded-full text-purple-200 font-bold">
                <EyeOff size={10} /> Приватно
              </span>
            )}
            <span className="text-[11px] font-bold bg-white/10 px-2.5 py-0.5 rounded-full text-purple-100">
              {monthLabel}
            </span>
          </div>
        </div>

        <div className="flex items-baseline justify-between gap-2 mb-1">
          <div className="text-3xl font-black tracking-tight truncate">{masked(stats.totalSpent)}</div>
          <span className="text-[11px] font-bold text-purple-200 flex-shrink-0">
            из {masked(stats.totalLimit)}
          </span>
        </div>

        {/* Общий прогресс бюджета */}
        <div className="mt-2.5 mb-1.5 h-2.5 w-full rounded-full bg-white/15 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-500 ${statusBar(stats.status)}`}
            style={{ width: stats.totalSpent > 0 ? `${Math.max(progress, 3)}%` : '0%' }}
          />
        </div>
        <div className="flex items-center justify-between text-[11px] text-purple-200/90">
          <span className="font-bold text-white">{Math.round(stats.totalPct)}% планки</span>
          <span>
            {stats.remaining >= 0
              ? `Осталось ${masked(stats.remaining)}`
              : `Перерасход ${masked(Math.abs(stats.remaining))}`}
          </span>
        </div>

        {/* Прогноз перерасхода */}
        <div className="mt-3.5 rounded-2xl bg-white/10 border border-white/10 p-3 backdrop-blur-md">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <TrendingUp size={14} className={forecastText[stats.forecastStatus]} />
              <span className="text-[11px] font-bold text-purple-100 truncate">
                Прогноз к концу месяца
              </span>
            </div>
            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border flex-shrink-0 ${forecastChip[stats.forecastStatus]}`}>
              {statusLabel(stats.forecastStatus)}
            </span>
          </div>
          <div className="flex items-baseline justify-between mt-1.5 gap-2">
            <span className={`text-lg font-black ${forecastText[stats.forecastStatus]}`}>
              {masked(stats.forecast)}
            </span>
            <span className="text-[10.5px] font-semibold text-purple-200">
              {stats.forecastStatus === 'over'
                ? `перерасход ~${masked(forecastDelta)}`
                : `запас ~${masked(Math.abs(forecastDelta))}`}
            </span>
          </div>
          <p className="text-[10px] text-purple-300/80 mt-1">
            Темп {masked(stats.burnRatePerDay)}/день · осталось {pluralize(daysLeft, 'день', 'дня', 'дней')} ·{' '}
            {receiptCount > 0 ? pluralize(receiptCount, 'чек', 'чека', 'чеков') : 'пока без чеков'}
          </p>
        </div>

        {/* База / импульсы */}
        <div className="grid grid-cols-2 gap-2 mt-3">
          <div className="bg-white/10 rounded-2xl p-2.5 backdrop-blur-md border border-white/5">
            <p className="text-[10px] text-purple-200 font-medium mb-0.5">Базовые расходы</p>
            <p className="text-xs font-bold">{masked(baseSpent)}</p>
          </div>
          <div className="bg-white/10 rounded-2xl p-2.5 backdrop-blur-md border border-white/5">
            <p className="text-[10px] text-purple-200 font-medium mb-0.5">Импульсивные</p>
            <p className="text-xs font-bold">{masked(impulseSpent)}</p>
          </div>
        </div>

        <div className="mt-3.5 flex gap-2">
          <button
            onClick={() => navigate('/finances')}
            className="flex-1 py-2.5 px-3 bg-white/15 hover:bg-white/25 active:scale-[0.99] transition-all rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 backdrop-blur-md text-white border border-white/10"
          >
            <span>История расходов</span>
            <ArrowRight size={14} />
          </button>
          <button
            onClick={() => navigate('/calibration')}
            className="py-2.5 px-3 bg-white/10 hover:bg-white/20 active:scale-[0.99] transition-all rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 text-purple-100 border border-white/10"
            title="Настроить планку на следующий месяц"
          >
            <SlidersHorizontal size={14} />
            <span>Калибровка</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default SpendingSummary;
