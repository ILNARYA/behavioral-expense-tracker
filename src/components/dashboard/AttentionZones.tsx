import React from 'react';
import { AlertTriangle, Wallet, EyeOff } from 'lucide-react';
import type { BudgetStatus, CategorySpend, ExpenseCategoryType } from '../../types/finance';
import { statusForPct } from '../../utils/budgetEngine';
import { getCategoryIcon } from '../../data/categories';
import { formatCurrency } from '../../utils/formatters';
import { statusBar, statusLabel, statusSoftBg, statusText } from '../../utils/statusStyles';
import { useFamily } from '../../context/FamilyContext';

interface Props {
  categories: CategorySpend[];
}

const ZoneCard: React.FC<{
  type: ExpenseCategoryType;
  categories: CategorySpend[];
  privacyMode: boolean;
}> = ({ type, categories, privacyMode }) => {
  const isImpulse = type === 'impulse';
  const list = categories.filter((c) => c.type === type && (c.spent > 0 || c.limit > 0));
  const spent = list.reduce((s, c) => s + c.spent, 0);
  const limit = list.reduce((s, c) => s + c.limit, 0);
  const pct = limit > 0 ? (spent / limit) * 100 : 0;
  const pctStatus = limit > 0 ? statusForPct(pct) : 'ok';
  const overCount = list.filter((c) => c.status === 'over').length;
  const warningCount = list.filter((c) => c.status === 'warning').length;
  const status: BudgetStatus = overCount > 0 ? 'over' : warningCount > 0 ? 'warning' : 'ok';
  const statusTextLabel = status === 'over' && pct < 100
    ? `${overCount} в перерасходе`
    : status === 'warning' && pct < 80
      ? `${warningCount} в риске`
      : statusLabel(status);
  const money = (value: number) => (privacyMode ? '•••• ₽' : formatCurrency(value));

  return (
    <section className="bg-white dark:bg-[#161b26] rounded-3xl p-4 shadow-sm border border-purple-100/60 dark:border-purple-500/20 card-animate transition-colors">
      <div className="flex items-start justify-between gap-2 mb-2">
        <div className="flex items-center gap-2 min-w-0">
          <div
            className={`w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 ${
              isImpulse
                ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400'
                : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {isImpulse ? <AlertTriangle size={16} /> : <Wallet size={16} />}
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-gray-900 dark:text-white tracking-tight truncate">
              {isImpulse ? 'Зоны внимания' : 'Базовые расходы'}
            </h3>
            <p className="text-[10.5px] text-gray-400 dark:text-gray-500 truncate">
              {isImpulse ? 'Импульсивные покупки под контролем' : 'Обязательные статьи месяца'}
            </p>
          </div>
        </div>
        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border flex-shrink-0 ${statusSoftBg(status)}`}>
          {statusTextLabel}
        </span>
      </div>

      <div className="flex items-baseline justify-between mb-1.5">
        <span className="text-lg font-black text-gray-900 dark:text-white">{money(spent)}</span>
        <span className="text-[11px] font-semibold text-gray-400 dark:text-gray-500 mr-1">
          из {money(limit)} · {Math.round(pct)}%
        </span>
      </div>

      <div className="h-1.5 w-full rounded-full bg-gray-100 dark:bg-gray-800 overflow-hidden mb-2">
        <div
          className={`h-full rounded-full transition-all duration-500 ${statusBar(pctStatus)}`}
          style={{ width: `${Math.min(Math.max(pct, spent > 0 ? 3 : 0), 100)}%` }}
        />
      </div>

      {list.length === 0 ? (
        <p className="text-[11px] text-gray-400 dark:text-gray-500 py-2">
          {isImpulse ? 'Импульсивных трат пока нет — отличный темп' : 'Базовые расходы ещё не внесены'}
        </p>
      ) : (
        <div className="space-y-1.5">
          {list.map((cat) => {
            const Icon = getCategoryIcon(cat.categoryId);
            return (
              <div key={cat.categoryId} className="flex items-center gap-2">
                <div
                  className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0"
                  style={{ backgroundColor: `${cat.color}1A`, color: cat.color }}
                >
                  <Icon size={14} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-gray-700 dark:text-gray-200 truncate">
                      {cat.label}
                    </span>
                    <span className="text-[11px] font-bold text-gray-900 dark:text-white whitespace-nowrap">
                      {money(cat.spent)}
                      <span className={`ml-1 text-[9.5px] font-bold ${statusText(cat.status)}`}>
                        {cat.limit > 0 ? `${Math.round(cat.pct)}%` : '—'}
                      </span>
                    </span>
                  </div>
                  <div className="h-1 w-full bg-gray-100 dark:bg-gray-800 rounded-full overflow-hidden mt-0.5">
                    <div
                      className={`h-full rounded-full ${statusBar(cat.status)}`}
                      style={{ width: `${Math.min(Math.max(cat.pct, cat.spent > 0 ? 4 : 0), 100)}%` }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {privacyMode && (
        <p className="mt-2 text-[9.5px] text-gray-400 dark:text-gray-500 flex items-center gap-1">
          <EyeOff size={10} /> Суммы скрыты приватным режимом
        </p>
      )}
    </section>
  );
};

const AttentionZones: React.FC<Props> = ({ categories }) => {
  const { privacyMode } = useFamily();
  return (
    <div className="flex flex-col gap-3">
      <ZoneCard type="impulse" categories={categories} privacyMode={privacyMode} />
      <ZoneCard type="essential" categories={categories} privacyMode={privacyMode} />
    </div>
  );
};

export default AttentionZones;
