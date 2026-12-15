import React, { useState } from 'react';
import {
  Camera, Plus, Trash2, Wallet, Moon, Sun, Lock, Users, EyeOff, Eye, User,
  Receipt, ChevronDown, Pencil,
} from 'lucide-react';
import type { Expense, ExpenseCategoryType } from '../types/finance';
import { useTheme } from '../context/ThemeContext';
import { useFamily } from '../context/FamilyContext';
import { useFinance } from '../context/FinanceContext';
import { computeMonthStats } from '../utils/budgetEngine';
import { lastMonths, formatMonthLabel, formatMonthShort } from '../utils/months';
import { getCategory, getCategoryIcon } from '../data/categories';
import { formatCurrency, pluralize } from '../utils/formatters';
import { statusBar, statusLabel, statusSoftBg } from '../utils/statusStyles';
import { ReceiptScannerModal } from '../components/finances/ReceiptScannerModal';
import { FamilySwitcherModal } from '../components/family/FamilySwitcherModal';

interface ReceiptCardProps {
  expense: Expense;
  expanded: boolean;
  privacyMode: boolean;
  onToggle: () => void;
  onDelete: () => void;
}

const ReceiptCard: React.FC<ReceiptCardProps> = ({
  expense, expanded, privacyMode, onToggle, onDelete,
}) => {
  const baseTotal = expense.items.reduce(
    (s, item) => (getCategory(item.categoryId).type === 'essential' ? s + item.price * item.qty : s),
    0,
  );
  const impulseTotal = expense.total - baseTotal;
  const money = (value: number) => (privacyMode ? '•••• ₽' : formatCurrency(value));

  return (
    <div className="bg-white dark:bg-[#161b26] rounded-2xl border border-purple-100/50 dark:border-purple-500/20 shadow-sm overflow-hidden card-animate transition-colors">
      <button onClick={onToggle} className="w-full flex items-center gap-2.5 p-3 text-left">
        <div className="w-10 h-10 rounded-xl bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 flex items-center justify-center flex-shrink-0">
          <Receipt size={18} />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-xs font-bold text-gray-900 dark:text-white truncate">{expense.merchant}</p>
          <p className="text-[10.5px] text-gray-400 truncate">
            {expense.date} · {pluralize(expense.items.length, 'позиция', 'позиции', 'позиций')} ·{' '}
            {expense.source === 'vision' ? 'ИИ-скан' : 'вручную'}
          </p>
          <div className="flex items-center gap-1.5 mt-0.5">
            <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
              База {money(baseTotal)}
            </span>
            {impulseTotal > 0 && (
              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300">
                Импульс {money(impulseTotal)}
              </span>
            )}
          </div>
        </div>
        <div className="text-right flex-shrink-0 flex items-center gap-1">
          <span className="text-xs font-black text-gray-900 dark:text-white whitespace-nowrap">
            {money(expense.total)}
          </span>
          <ChevronDown
            size={15}
            className={`text-gray-400 transition-transform ${expanded ? 'rotate-180' : ''}`}
          />
        </div>
      </button>

      {expanded && (
        <div className="border-t border-gray-100 dark:border-gray-800 px-3 pb-3 pt-2 card-animate">
          <div className="space-y-1.5">
            {expense.items.map((item) => {
              const category = getCategory(item.categoryId);
              const CategoryIcon = getCategoryIcon(category.id);
              return (
                <div key={item.id} className="flex items-center gap-2">
                  <div
                    className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0"
                    style={{ backgroundColor: `${category.color}1A`, color: category.color }}
                  >
                    <CategoryIcon size={13} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-[11px] font-semibold text-gray-800 dark:text-gray-200 truncate">
                      {item.name}
                    </p>
                    <p className="text-[9.5px] text-gray-400 truncate">
                      {category.label}
                      {item.qty > 1 ? ` · ${item.qty} × ${money(item.price)}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    <span
                      className={`text-[8.5px] font-bold px-1 py-0.5 rounded ${
                        category.type === 'impulse'
                          ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400'
                          : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {category.type === 'impulse' ? 'импульс' : 'база'}
                    </span>
                    <span className="text-[11px] font-bold text-gray-900 dark:text-white whitespace-nowrap">
                      {money(item.price * item.qty)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {expense.fiscalNumber && (
            <p className="mt-2 text-[9px] font-mono text-gray-400 truncate">{expense.fiscalNumber}</p>
          )}

          <div className="mt-2.5 pt-2 border-t border-gray-100 dark:border-gray-800 flex items-center justify-between">
            <span className="text-[9.5px] text-gray-400">
              {expense.memberName ? `Добавил(а): ${expense.memberName}` : 'Семейный чек'}
            </span>
            <button
              onClick={onDelete}
              className="text-[10px] font-bold text-gray-400 hover:text-rose-500 flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
              title="Удалить чек"
            >
              <Trash2 size={12} />
              <span>Удалить чек</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

const FinancesPage: React.FC = () => {
  const { isDark, toggleTheme } = useTheme();
  const {
    activeMember, lockApp, privacyMode, setPrivacyMode, viewScope, setViewScope,
  } = useFamily();
  const {
    currentMonthKey, categories, getMonthExpenses, getBudget, deleteExpense,
  } = useFinance();

  const [selectedMonth, setSelectedMonth] = useState(currentMonthKey);
  const [group, setGroup] = useState<'all' | ExpenseCategoryType>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [scannerMode, setScannerMode] = useState<'scan' | 'manual' | null>(null);
  const [showFamilyModal, setShowFamilyModal] = useState(false);

  const monthOptions = lastMonths(3, currentMonthKey);
  const monthExpenses = getMonthExpenses(selectedMonth);
  const scopedExpenses = viewScope === 'personal' && activeMember
    ? monthExpenses.filter(
        (e) =>
          e.memberId === activeMember.id ||
          (!e.memberId && e.memberName?.toLowerCase() === activeMember.name.toLowerCase()),
      )
    : monthExpenses;

  const stats = computeMonthStats(scopedExpenses, getBudget(selectedMonth), categories, selectedMonth);
  const groupMatches = (expense: Expense) =>
    group === 'all' || expense.items.some((item) => getCategory(item.categoryId).type === group);
  const visibleExpenses = [...scopedExpenses]
    .filter(groupMatches)
    .sort((a, b) => b.date.localeCompare(a.date));

  const counts = {
    all: scopedExpenses.length,
    essential: scopedExpenses.filter((e) => e.items.some((i) => getCategory(i.categoryId).type === 'essential')).length,
    impulse: scopedExpenses.filter((e) => e.items.some((i) => getCategory(i.categoryId).type === 'impulse')).length,
  };

  const baseSpent = stats.categories
    .filter((c) => c.type === 'essential')
    .reduce((s, c) => s + c.spent, 0);
  const impulseSpent = stats.categories
    .filter((c) => c.type === 'impulse')
    .reduce((s, c) => s + c.spent, 0);
  const money = (value: number) => (privacyMode ? '•••••• ₽' : formatCurrency(value));

  const handleDelete = (expense: Expense) => {
    if (window.confirm(`Удалить чек «${expense.merchant}» на ${formatCurrency(expense.total)}?`)) {
      deleteExpense(expense.id);
      setExpandedId(null);
    }
  };

  const closeScanner = () => {
    setScannerMode(null);
  };

  return (
    <div className="px-4 pt-3 pb-6 flex flex-col gap-4">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <button
          onClick={() => setShowFamilyModal(true)}
          className="flex items-center gap-2.5 p-1 pr-3 rounded-2xl bg-white dark:bg-[#1e2433] border border-purple-100 dark:border-purple-900/50 shadow-xs hover:border-purple-300 transition-all text-left min-w-0 flex-1 group"
          title="Семейный кабинет: нажмите для смены профиля"
        >
          <div
            className="w-10 h-10 rounded-2xl flex items-center justify-center font-black text-white text-xs shadow-xs flex-shrink-0"
            style={{ backgroundColor: activeMember.color }}
          >
            {activeMember.avatar}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <span className="text-sm font-black text-gray-900 dark:text-white truncate">
                {activeMember.name || 'Пользователь'}
              </span>
              <Users size={12} className="text-purple-600 dark:text-purple-400 flex-shrink-0" />
            </div>
            <span className="text-[11px] text-gray-400 dark:text-gray-400 block truncate font-medium">
              {activeMember.roleLabel}
            </span>
          </div>
        </button>

        <div className="flex items-center gap-1.5 flex-shrink-0">
          <button
            onClick={() => setPrivacyMode(!privacyMode)}
            className={`w-8 h-8 rounded-xl flex items-center justify-center transition-colors border shadow-xs ${
              privacyMode
                ? 'bg-purple-100 dark:bg-purple-950/80 text-purple-700 dark:text-purple-300 border-purple-300 dark:border-purple-800'
                : 'bg-white dark:bg-[#1e2433] text-gray-500 hover:text-purple-600 dark:text-gray-400 border-gray-100 dark:border-gray-800'
            }`}
            title={privacyMode ? 'Показать суммы' : 'Скрыть суммы'}
          >
            {privacyMode ? <EyeOff size={15} /> : <Eye size={15} />}
          </button>
          <button
            onClick={() => setScannerMode('scan')}
            className="w-8 h-8 bg-purple-100/90 dark:bg-purple-950/90 hover:bg-purple-200 text-purple-700 dark:text-purple-300 rounded-xl flex items-center justify-center border border-purple-200 dark:border-purple-800 shadow-xs active:scale-95 transition-all"
            title="Сфотографировать чек"
          >
            <Camera size={16} />
          </button>
          <button
            onClick={lockApp}
            className="w-8 h-8 bg-white dark:bg-[#1e2433] rounded-xl flex items-center justify-center text-gray-500 hover:text-purple-600 dark:text-gray-400 shadow-xs border border-gray-100 dark:border-gray-800 transition-colors"
            title="Заблокировать экран"
          >
            <Lock size={14} />
          </button>
          <button
            onClick={toggleTheme}
            className="w-8 h-8 bg-white dark:bg-[#1e2433] rounded-xl flex items-center justify-center text-gray-500 dark:text-yellow-400 shadow-xs border border-gray-100 dark:border-gray-800 transition-colors"
            title={isDark ? 'Светлая тема' : 'Тёмная тема'}
          >
            {isDark ? <Sun size={15} /> : <Moon size={15} />}
          </button>
          <button
            onClick={() => setScannerMode('manual')}
            className="w-8 h-8 bg-purple-700 hover:bg-purple-800 text-white rounded-xl flex items-center justify-center shadow-lg shadow-purple-500/25 active:scale-95 transition-all"
            title="Добавить расход вручную"
          >
            <Plus size={18} />
          </button>
        </div>
      </div>

      {/* Scope switcher */}
      <div className="bg-gray-100/90 dark:bg-[#1a202c] p-1 rounded-2xl flex gap-1 border border-gray-200/60 dark:border-gray-800 shadow-2xs">
        <button
          onClick={() => setViewScope('personal')}
          className={`flex-1 py-1.5 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
            viewScope === 'personal'
              ? 'bg-white dark:bg-[#252d3d] text-purple-700 dark:text-purple-300 shadow-xs'
              : 'text-gray-500 hover:text-gray-900 dark:text-gray-400'
          }`}
        >
          <User size={13} />
          <span>Мои (личные)</span>
        </button>
        <button
          onClick={() => setViewScope('family')}
          className={`flex-1 py-1.5 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
            viewScope === 'family'
              ? 'bg-white dark:bg-[#252d3d] text-purple-700 dark:text-purple-300 shadow-xs'
              : 'text-gray-500 hover:text-gray-900 dark:text-gray-400'
          }`}
        >
          <Users size={13} />
          <span>Семейные</span>
        </button>
      </div>

      {/* Month selector */}
      <div className="flex items-center justify-between bg-gray-100/80 dark:bg-[#1e2433] rounded-2xl p-1 border border-gray-200/50 dark:border-gray-700/50">
        {monthOptions.map((key) => {
          const isSelected = selectedMonth === key;
          return (
            <button
              key={key}
              onClick={() => {
                setSelectedMonth(key);
                setExpandedId(null);
                setGroup('all');
              }}
              className={`flex-1 py-1.5 text-xs font-bold rounded-xl transition-all duration-200 ${
                isSelected
                  ? 'bg-white dark:bg-[#2b3347] text-purple-700 dark:text-purple-300 shadow-sm scale-[1.02]'
                  : 'text-gray-400 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
              }`}
              title={formatMonthLabel(key)}
            >
              {formatMonthShort(key)}
            </button>
          );
        })}
      </div>

      {/* Monthly summary */}
      <div className="relative overflow-hidden rounded-3xl p-5 shadow-lg card-animate text-white bg-gradient-to-br from-purple-800 via-purple-700 to-indigo-900 dark:from-purple-950 dark:via-purple-900 dark:to-slate-950 border border-purple-400/20 dark:border-purple-500/30">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <Wallet size={16} className="text-purple-200" />
            <span className="text-xs font-semibold text-purple-200 uppercase tracking-wider">
              {formatMonthLabel(selectedMonth)}
            </span>
          </div>
          <span className="text-[11px] font-bold bg-white/10 px-2 py-0.5 rounded-full text-purple-100">
            {pluralize(scopedExpenses.length, 'чек', 'чека', 'чеков')}
          </span>
        </div>

        <div className="text-4xl font-black tracking-tight mb-1">{money(stats.totalSpent)}</div>
        <div className="flex items-center justify-between text-[11px] text-purple-200/90 mb-1.5">
          <span>из {money(stats.totalLimit)}</span>
          <span className={`font-bold px-2 py-0.5 rounded-full border ${statusSoftBg(stats.status)}`}>
            {statusLabel(stats.status)} · {Math.round(stats.totalPct)}%
          </span>
        </div>
        <div className="h-2 w-full rounded-full bg-white/15 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-500 ${statusBar(stats.status)}`}
            style={{ width: `${Math.min(Math.max(stats.totalPct, stats.totalSpent > 0 ? 3 : 0), 100)}%` }}
          />
        </div>

        <div className="grid grid-cols-2 gap-2 mt-4 pt-3 border-t border-white/10">
          <div>
            <p className="text-[10px] text-purple-200 font-medium">Базовые</p>
            <p className="text-sm font-bold">{money(baseSpent)}</p>
          </div>
          <div>
            <p className="text-[10px] text-purple-200 font-medium">Импульсивные</p>
            <p className="text-sm font-bold">{money(impulseSpent)}</p>
          </div>
        </div>

        <div className="mt-3.5 pt-3 border-t border-white/10 flex gap-2">
          <button
            onClick={() => setScannerMode('scan')}
            className="flex-1 py-2 px-3 bg-white/20 hover:bg-white/30 active:scale-[0.98] transition-all rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 backdrop-blur-md text-white border border-white/20 shadow-sm"
          >
            <Camera size={14} className="text-purple-200" />
            <span>Сфоткать чек</span>
          </button>
          <button
            onClick={() => setScannerMode('manual')}
            className="py-2 px-3 bg-white/10 hover:bg-white/20 active:scale-[0.98] transition-all rounded-xl text-xs font-semibold flex items-center justify-center gap-1 text-purple-200 border border-white/10"
          >
            <Pencil size={14} />
            <span>Вручную</span>
          </button>
        </div>
      </div>

      {/* Group filter */}
      <div className="flex items-center bg-gray-100/90 dark:bg-[#1a202c] p-1 rounded-2xl border border-gray-200/60 dark:border-gray-800 gap-1">
        {([
          { key: 'all', label: 'Все' },
          { key: 'essential', label: 'Базовые' },
          { key: 'impulse', label: 'Импульсивные' },
        ] as const).map((option) => {
          const isSelected = group === option.key;
          return (
            <button
              key={option.key}
              onClick={() => setGroup(option.key)}
              className={`flex-1 py-1.5 px-2 rounded-xl text-[11px] font-bold transition-all flex items-center justify-center gap-1 ${
                isSelected
                  ? option.key === 'impulse'
                    ? 'bg-amber-100 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 shadow-xs'
                    : option.key === 'essential'
                      ? 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 shadow-xs'
                      : 'bg-white dark:bg-[#252d3d] text-purple-700 dark:text-purple-300 shadow-xs'
                  : 'text-gray-500 dark:text-gray-400'
              }`}
            >
              <span>{option.label}</span>
              <span className="text-[9px] opacity-70">{counts[option.key]}</span>
            </button>
          );
        })}
      </div>

      {/* Receipts */}
      <div>
        <div className="flex items-center justify-between mb-2 px-1">
          <h3 className="text-xs font-bold uppercase tracking-wider text-gray-400 dark:text-gray-400">
            Чеки за месяц ({visibleExpenses.length})
          </h3>
          <span className="text-[10.5px] text-gray-400">нажмите на чек для позиций</span>
        </div>

        {visibleExpenses.length === 0 ? (
          <div className="bg-white dark:bg-[#161b26] rounded-3xl p-6 border border-purple-100/60 dark:border-purple-500/20 text-center shadow-sm">
            <div className="w-12 h-12 rounded-2xl bg-purple-50 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 flex items-center justify-center mx-auto mb-2">
              <Receipt size={22} />
            </div>
            <p className="text-xs font-bold text-gray-900 dark:text-white">
              {scopedExpenses.length === 0 ? 'За этот месяц чеков нет' : 'Под этот фильтр чеки не попали'}
            </p>
            <p className="text-[11px] text-gray-400 max-w-[260px] mx-auto mt-1 mb-3">
              {scopedExpenses.length === 0
                ? 'Сфотографируйте чек или внесите трату вручную — позиции разберутся по категориям'
                : 'Переключите фильтр или добавьте новый чек'}
            </p>
            <div className="flex gap-2 justify-center">
              <button
                onClick={() => setScannerMode('scan')}
                className="py-1.5 px-3 bg-purple-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm active:scale-95 transition-all"
              >
                <Camera size={13} />
                <span>Скан чека</span>
              </button>
              <button
                onClick={() => setScannerMode('manual')}
                className="py-1.5 px-3 bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 rounded-xl text-xs font-semibold flex items-center gap-1 active:scale-95 transition-all"
              >
                <Plus size={13} />
                <span>Вручную</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            {visibleExpenses.map((expense) => (
              <ReceiptCard
                key={expense.id}
                expense={expense}
                expanded={expandedId === expense.id}
                privacyMode={privacyMode}
                onToggle={() => setExpandedId(expandedId === expense.id ? null : expense.id)}
                onDelete={() => handleDelete(expense)}
              />
            ))}
          </div>
        )}
      </div>

      {/* Receipt Scanner / Manual Entry Modal */}
      {scannerMode && (
        <ReceiptScannerModal
          isOpen
          initialMode={scannerMode}
          onClose={closeScanner}
        />
      )}

      {/* Family Cabinet Switcher Modal */}
      <FamilySwitcherModal
        isOpen={showFamilyModal}
        onClose={() => setShowFamilyModal(false)}
      />
    </div>
  );
};

export default FinancesPage;
