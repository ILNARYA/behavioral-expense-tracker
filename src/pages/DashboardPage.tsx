import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Sparkles, Moon, Sun, Lock, Users, EyeOff, Camera, Pencil,
  ChevronRight, Receipt, SlidersHorizontal, AlertTriangle, Flame, Wallet,
} from 'lucide-react';
import SpendingSummary from '../components/dashboard/SpendingSummary';
import AttentionZones from '../components/dashboard/AttentionZones';
import { ReceiptScannerModal } from '../components/finances/ReceiptScannerModal';
import { FamilySwitcherModal } from '../components/family/FamilySwitcherModal';
import { useTheme } from '../context/ThemeContext';
import { useFamily } from '../context/FamilyContext';
import { useFinance } from '../context/FinanceContext';
import { computeMonthStats, safeToSpendPerDay, impulseAllowancePerDay, computeImpulseStreak, baseSharePercent } from '../utils/budgetEngine';
import { formatMonthLabel, shiftMonth } from '../utils/months';
import { formatCurrency, pluralize } from '../utils/formatters';
import { getCategory, getCategoryIcon } from '../data/categories';
import type { BudgetAdjustment, ReceiptItem } from '../types/finance';

function topCategoryId(items: ReceiptItem[]): string {
  const totals: Record<string, number> = {};
  for (const item of items) {
    totals[item.categoryId] = (totals[item.categoryId] ?? 0) + item.price * (item.qty || 1);
  }
  return Object.entries(totals).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'other';
}

function topAdjustmentLabel(adjustments: BudgetAdjustment[]): string {
  const categoryRaises = adjustments.filter((item) => item.categoryId !== 'total');
  const source = categoryRaises.length > 0 ? categoryRaises : adjustments;
  const counts: Record<string, number> = {};
  for (const item of source) {
    counts[item.categoryId] = (counts[item.categoryId] ?? 0) + 1;
  }
  const topId = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0];
  if (!topId) return '';
  return topId === 'total' ? 'общая планка' : getCategory(topId).label;
}

const DashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const [showFamilyModal, setShowFamilyModal] = useState(false);
  const [scannerMode, setScannerMode] = useState<'scan' | 'manual' | null>(null);
  const { isDark, toggleTheme } = useTheme();
  const {
    activeMember, lockApp, isDemoMode, privacyMode, setPrivacyMode, viewScope, setViewScope,
  } = useFamily();
  const { currentMonthKey, categories, getMonthExpenses, getBudget, budgetAdjustments } = useFinance();

  const currentMonthLabel = formatMonthLabel(currentMonthKey);
  const nextMonthLabel = formatMonthLabel(shiftMonth(currentMonthKey, 1));

  const monthExpenses = getMonthExpenses(currentMonthKey);
  const scopedExpenses = viewScope === 'personal' && activeMember
    ? monthExpenses.filter(
        (e) =>
          e.memberId === activeMember.id ||
          (!e.memberId && e.memberName?.toLowerCase() === activeMember.name.toLowerCase()),
      )
    : monthExpenses;

  const stats = computeMonthStats(scopedExpenses, getBudget(currentMonthKey), categories, currentMonthKey);
  const monthAdjustments = budgetAdjustments.filter(
    (item) => item.date.slice(0, 7) === currentMonthKey && item.delta > 0,
  );
  const adjustmentSum = monthAdjustments.reduce((sum, item) => sum + item.delta, 0);
  const adjustmentTopLabel = topAdjustmentLabel(monthAdjustments);
  const recentExpenses = [...scopedExpenses]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 3);

  const safePerDay = safeToSpendPerDay(stats);
  const impulsePerDay = impulseAllowancePerDay(stats);
  const streak = computeImpulseStreak(scopedExpenses, categories);
  const baseShare = baseSharePercent(stats);
  const money = (amount: number) => (privacyMode ? '•••• ₽' : formatCurrency(Math.round(amount)));

  return (
    <div className="px-4 pt-3 pb-6 flex flex-col gap-4 w-full">
      {/* Top Header: profile + quick security actions (two neat rows, no truncation on 360px) */}
      <div className="flex flex-col gap-2.5">
        <div className="flex items-center justify-between gap-2">
          <button
            onClick={() => setShowFamilyModal(true)}
            className="flex items-center gap-2.5 text-left group p-1 pr-2 rounded-2xl hover:bg-gray-100/70 dark:hover:bg-gray-800/60 transition-all min-w-0 flex-1"
            title="Нажмите, чтобы открыть семейный кабинет"
          >
            <div
              className="w-10 h-10 rounded-2xl text-white flex items-center justify-center font-black text-sm shadow-md flex-shrink-0"
              style={{ backgroundColor: activeMember.color }}
            >
              {activeMember.avatar}
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="text-base font-extrabold text-gray-900 dark:text-white tracking-tight leading-tight truncate">
                Привет, {activeMember.name || 'Пользователь'}
              </h1>
              <div className="flex items-center gap-1.5 mt-0.5 min-w-0">
                <span className="text-[11px] text-gray-400 dark:text-gray-400 font-medium whitespace-nowrap">
                  {activeMember.roleLabel}
                </span>
                {isDemoMode ? (
                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 text-[9px] font-bold border border-purple-200 dark:border-purple-800 whitespace-nowrap">
                    <Sparkles size={8} /> Демо
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[9px] font-bold border border-emerald-200 dark:border-emerald-800 whitespace-nowrap">
                    <span className="w-1 h-1 rounded-full bg-emerald-500" /> Бюджет активен
                  </span>
                )}
              </div>
            </div>
          </button>

          <div className="flex items-center gap-1.5 flex-shrink-0">
            <button
              onClick={lockApp}
              className="w-8 h-8 bg-white dark:bg-[#1e2433] rounded-xl flex items-center justify-center text-gray-500 hover:text-purple-600 dark:text-gray-400 shadow-xs border border-gray-100 dark:border-gray-800 transition-colors"
              title="Заблокировать экран (PIN-код)"
            >
              <Lock size={15} />
            </button>
            <button
              onClick={toggleTheme}
              className="w-8 h-8 bg-white dark:bg-[#1e2433] rounded-xl flex items-center justify-center text-gray-500 dark:text-yellow-400 shadow-xs border border-gray-100 dark:border-gray-800 transition-colors"
              title={isDark ? 'Включить светлую тему' : 'Включить тёмную тему'}
            >
              {isDark ? <Sun size={15} /> : <Moon size={15} />}
            </button>
            <button
              onClick={() => setShowFamilyModal(true)}
              className="w-8 h-8 bg-white dark:bg-[#1e2433] rounded-xl flex items-center justify-center text-gray-500 hover:text-purple-600 dark:text-gray-400 shadow-xs border border-gray-100 dark:border-gray-800 transition-colors"
              title="Семейный профиль и роли"
            >
              <Users size={15} />
            </button>
          </div>
        </div>

        {/* View Scope Switcher: Личный vs Семейный (отдельная строка) */}
        <div className="flex items-center gap-2">
          <div className="flex-1 flex items-center bg-gray-100/90 dark:bg-[#1e2433] p-0.5 rounded-xl border border-gray-200/50 dark:border-gray-800">
            <button
              onClick={() => setViewScope('personal')}
              className={`flex-1 py-1.5 rounded-lg text-[11px] font-bold transition-all ${
                viewScope === 'personal'
                  ? 'bg-white dark:bg-[#2b3347] text-purple-700 dark:text-purple-300 shadow-xs'
                  : 'text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
              }`}
              title="Только мои расходы"
            >
              Мой
            </button>
            <button
              onClick={() => setViewScope('family')}
              className={`flex-1 py-1.5 rounded-lg text-[11px] font-bold transition-all ${
                viewScope === 'family'
                  ? 'bg-white dark:bg-[#2b3347] text-purple-700 dark:text-purple-300 shadow-xs'
                  : 'text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
              }`}
              title="Общий семейный бюджет"
            >
              Семья
            </button>
          </div>

          {privacyMode && (
            <button
              onClick={() => setPrivacyMode(false)}
              className="w-9 h-9 bg-purple-100 dark:bg-purple-950/80 rounded-xl flex items-center justify-center text-purple-700 dark:text-purple-300 shadow-xs border border-purple-300 dark:border-purple-800 transition-colors flex-shrink-0"
              title="Приватный режим включён. Нажмите, чтобы отключить"
            >
              <EyeOff size={16} />
            </button>
          )}
        </div>
      </div>

      {/* Quick expense actions */}
      <div className="grid grid-cols-2 gap-2.5">
        <button
          onClick={() => setScannerMode('scan')}
          className="relative overflow-hidden p-3.5 rounded-3xl text-left text-white bg-gradient-to-br from-purple-700 via-purple-800 to-indigo-900 border border-purple-400/30 shadow-lg shadow-purple-500/20 active:scale-[0.98] transition-all group"
          title="Сфотографировать чек и разобрать позиции"
        >
          <div className="absolute -top-6 -right-6 w-20 h-20 bg-white/10 rounded-full blur-xl" />
          <div className="relative flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center group-hover:scale-105 transition-transform">
              <Camera size={18} />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-black leading-tight">Сфоткать чек</p>
              <p className="text-[10px] text-purple-200 leading-tight mt-0.5">ИИ-разбор позиций</p>
            </div>
          </div>
        </button>

        <button
          onClick={() => setScannerMode('manual')}
          className="p-3.5 rounded-3xl text-left bg-white dark:bg-[#161b26] border border-purple-100/60 dark:border-purple-500/20 shadow-sm active:scale-[0.98] transition-all hover:border-purple-300 group"
          title="Внести расход вручную"
        >
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 flex items-center justify-center group-hover:scale-105 transition-transform">
              <Pencil size={18} />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-black leading-tight text-gray-900 dark:text-white">Внести вручную</p>
              <p className="text-[10px] text-gray-400 leading-tight mt-0.5">Без фото и сканера</p>
            </div>
          </div>
        </button>
      </div>

      {/* Main budget overview */}
      <SpendingSummary
        stats={stats}
        monthLabel={currentMonthLabel}
        receiptCount={scopedExpenses.length}
      />

      {/* Compact behavioral indicators: safe-to-spend + streak */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="bg-white dark:bg-[#161b26] rounded-3xl p-3.5 border border-purple-100/60 dark:border-purple-500/20 shadow-sm card-animate transition-colors min-w-0">
          <div className="flex items-center gap-1.5 mb-1">
            <Wallet size={13} className="text-emerald-500 flex-shrink-0" />
            <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-400 truncate">
              Можно сегодня
            </span>
          </div>
          <p className="text-xl font-black text-gray-900 dark:text-white tracking-tight leading-tight truncate">
            {money(safePerDay)}
          </p>
          <p className="text-[10px] text-gray-400 dark:text-gray-500 mt-0.5 truncate">
            на радости: {money(impulsePerDay)}
          </p>
        </div>

        <div className="bg-white dark:bg-[#161b26] rounded-3xl p-3.5 border border-purple-100/60 dark:border-purple-500/20 shadow-sm card-animate transition-colors min-w-0">
          <div className="flex items-center gap-1.5 mb-1">
            <Flame size={13} className="text-orange-500 flex-shrink-0" />
            <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-400 truncate">
              Серия без срывов
            </span>
          </div>
          <p className="text-xl font-black text-gray-900 dark:text-white tracking-tight leading-tight truncate">
            {streak} дн. чисто
          </p>
          <p className="text-[10px] text-gray-400 dark:text-gray-500 mt-0.5 truncate">
            {baseShare}% база
          </p>
        </div>
      </div>

      {/* Self-control: budget limit raises this month */}
      {monthAdjustments.length > 0 && (
        <button
          onClick={() => navigate('/calibration')}
          className="flex items-center gap-2.5 p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 text-left active:scale-[0.99] transition-all"
          title="Открыть журнал корректировок"
        >
          <div className="w-8 h-8 rounded-xl bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300 flex items-center justify-center flex-shrink-0">
            <AlertTriangle size={15} />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-[11px] font-bold text-amber-900 dark:text-amber-200 truncate">
              Самоконтроль: планку повышали {pluralize(monthAdjustments.length, 'раз', 'раза', 'раз')}{' '}
              (+{privacyMode ? '•••• ₽' : formatCurrency(adjustmentSum)})
            </p>
            <p className="text-[9.5px] text-amber-700 dark:text-amber-300 truncate">
              Чаще всего: {adjustmentTopLabel} · открыть журнал корректировок
            </p>
          </div>
          <ChevronRight size={15} className="text-amber-400 flex-shrink-0" />
        </button>
      )}

      {/* Attention zones: impulse vs essential */}
      <AttentionZones categories={stats.categories} />

      {/* Calibration shortcut */}
      <button
        onClick={() => navigate('/calibration')}
        className="flex items-center gap-3 p-3.5 rounded-3xl bg-white dark:bg-[#161b26] border border-purple-100/60 dark:border-purple-500/20 shadow-sm text-left active:scale-[0.99] transition-all hover:border-purple-300"
      >
        <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center flex-shrink-0">
          <SlidersHorizontal size={17} />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-xs font-bold text-gray-900 dark:text-white truncate">
            Калибровка на {nextMonthLabel}
          </p>
          <p className="text-[10.5px] text-gray-400 truncate">
            Сравните факт с планкой и плавно снизьте импульсы
          </p>
        </div>
        <ChevronRight size={16} className="text-gray-300 dark:text-gray-600 flex-shrink-0" />
      </button>

      {/* Recent receipts */}
      {recentExpenses.length > 0 && (
        <div>
          <div className="flex items-center justify-between mb-2 px-1">
            <h3 className="text-xs font-bold uppercase tracking-wider text-gray-400 dark:text-gray-400">
              Последние чеки
            </h3>
            <button
              onClick={() => navigate('/finances')}
              className="text-[11px] font-bold text-purple-700 dark:text-purple-400 hover:underline flex items-center gap-0.5"
            >
              <span>Все расходы</span>
              <ChevronRight size={12} />
            </button>
          </div>

          <div className="bg-white dark:bg-[#161b26] rounded-3xl border border-purple-100/60 dark:border-purple-500/20 shadow-sm overflow-hidden divide-y divide-gray-100 dark:divide-gray-800">
            {recentExpenses.map((expense) => {
              const category = getCategory(topCategoryId(expense.items));
              const CategoryIcon = getCategoryIcon(category.id);
              return (
                <button
                  key={expense.id}
                  onClick={() => navigate('/finances')}
                  className="w-full flex items-center gap-2.5 p-3 text-left hover:bg-gray-50/70 dark:hover:bg-gray-800/40 transition-colors"
                >
                  <div
                    className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0"
                    style={{ backgroundColor: `${category.color}1A`, color: category.color }}
                  >
                    <CategoryIcon size={16} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-bold text-gray-900 dark:text-white truncate">
                      {expense.merchant}
                    </p>
                    <p className="text-[10px] text-gray-400 truncate">
                      {expense.date} · {pluralize(expense.items.length, 'позиция', 'позиции', 'позиций')}
                    </p>
                  </div>
                  <div className="text-right flex-shrink-0 flex items-center gap-1.5">
                    <span className="text-xs font-black text-gray-900 dark:text-white">
                      {privacyMode ? '•••• ₽' : formatCurrency(expense.total)}
                    </span>
                    <Receipt size={13} className="text-gray-300 dark:text-gray-600" />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Family Cabinet Switcher Modal */}
      <FamilySwitcherModal
        isOpen={showFamilyModal}
        onClose={() => setShowFamilyModal(false)}
      />

      {/* Receipt Scanner / Manual Entry Modal */}
      {scannerMode && (
        <ReceiptScannerModal
          isOpen
          initialMode={scannerMode}
          onClose={() => setScannerMode(null)}
        />
      )}
    </div>
  );
};

export default DashboardPage;
