import React, { useEffect, useRef, useState } from 'react';
import {
  Camera, Upload, X, Check, Loader2, Receipt, Store, Plus, Trash2,
  Sparkles, ChevronDown, ChevronLeft, Pencil, AlertCircle, FileText,
} from 'lucide-react';
import { useFamily } from '../../context/FamilyContext';
import { useFinance } from '../../context/FinanceContext';
import { useReceiptScanner } from '../../hooks/useReceiptScanner';
import { EXPENSE_CATEGORIES, getCategory, getCategoryIcon, guessCategoryId } from '../../data/categories';
import { normalizeCategoryId } from '../../utils/receiptVision';
import { refreshScannerGuard, startScannerGuard, stopScannerGuard } from '../../utils/scanGuard';
import type { ExpenseSource, ReceiptItem } from '../../types/finance';
import { formatCurrency } from '../../utils/formatters';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  initialMode?: 'scan' | 'manual';
}

interface DraftItem {
  id: string;
  name: string;
  price: string;
  qty: string;
  categoryId: string;
  /** Категория подобрана автоматически и может обновиться при правке названия. */
  categoryAuto: boolean;
}

const DEMO_RECEIPT: { merchant: string; items: { name: string; price: number; categoryId: string }[] } = {
  merchant: 'Пятёрочка',
  items: [
    // Специально «ошибочная» категория от OCR: чипсы распознаны как продукты.
    { name: 'Чипсы Lays', price: 219, categoryId: 'groceries' },
    { name: 'Кола 1,5 л', price: 189, categoryId: 'junkfood' },
    { name: 'Молоко 2,5% 1 л', price: 92, categoryId: 'groceries' },
    { name: 'Хлеб «Бородинский»', price: 68, categoryId: 'groceries' },
    { name: 'Сыр «Российский»', price: 459, categoryId: 'groceries' },
    { name: 'Капучино 0,3 л', price: 289, categoryId: 'coffee' },
    { name: 'Шоколад «Алёнка»', price: 159, categoryId: 'junkfood' },
    { name: 'Печенье Oreo', price: 169, categoryId: 'snacks' },
    { name: 'Брелок-магнитик', price: 349, categoryId: 'trinkets' },
  ],
};

const DEMO_TOTAL = DEMO_RECEIPT.items.reduce((s, i) => s + i.price, 0);

/** Имитация электронного PDF-чека из банка (Сбер / Т-Банк / ОФД): выписка по карте. */
const DEMO_PDF_RECEIPT: { merchant: string; fiscalNumber: string; items: { name: string; price: number; categoryId: string }[] } = {
  merchant: 'Т-Банк · выписка по карте',
  fiscalNumber: 'Док. № T-2026-1182 · MCC 5812',
  items: [
    { name: 'ВкусВилл — покупка продуктов', price: 1840, categoryId: 'groceries' },
    { name: 'Яндекс Такси — поездка', price: 640, categoryId: 'transport' },
    { name: 'Кофемания — кофе навынос', price: 320, categoryId: 'coffee' },
    { name: 'Подписка онлайн-кинотеатр', price: 399, categoryId: 'other' },
  ],
};

const DEMO_PDF_TOTAL = DEMO_PDF_RECEIPT.items.reduce((s, i) => s + i.price, 0);

let draftSeq = 0;
const nextDraftId = () => `draft-${Date.now()}-${++draftSeq}`;

const num = (value: string) => {
  const parsed = Number.parseFloat(String(value).replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : 0;
};

const todayIso = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};

const emptyItem = (): DraftItem => ({
  id: nextDraftId(),
  name: '',
  price: '',
  qty: '1',
  categoryId: 'other',
  categoryAuto: true,
});

const itemTotal = (item: DraftItem) => num(item.price) * (num(item.qty) || 1);

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export const ReceiptScannerModal: React.FC<Props> = ({ isOpen, onClose, initialMode = 'scan' }) => {
  const { addExpense } = useFinance();
  const { activeMember } = useFamily();
  const { loading, step, error, scan, reset } = useReceiptScanner();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [stage, setStage] = useState<'capture' | 'edit'>(initialMode === 'manual' ? 'edit' : 'capture');
  const [items, setItems] = useState<DraftItem[]>(initialMode === 'manual' ? [emptyItem()] : []);
  const [merchant, setMerchant] = useState('');
  const [date, setDate] = useState(todayIso);
  const [fiscalNumber, setFiscalNumber] = useState('');
  const [source, setSource] = useState<ExpenseSource>(initialMode === 'manual' ? 'manual' : 'vision');
  const [openCategoryId, setOpenCategoryId] = useState<string | null>(null);
  const [demoLoading, setDemoLoading] = useState(false);
  const [demoStep, setDemoStep] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    startScannerGuard();
    const timer = window.setInterval(refreshScannerGuard, 30_000);
    const handleVisibility = () => {
      if (!document.hidden) refreshScannerGuard();
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibility);
      stopScannerGuard();
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const scanning = loading || demoLoading;
  const total = items.reduce((s, item) => s + itemTotal(item), 0);
  const baseTotal = items.reduce(
    (s, item) => (getCategory(item.categoryId).type === 'essential' ? s + itemTotal(item) : s),
    0,
  );
  const impulseTotal = total - baseTotal;
  const validItems: ReceiptItem[] = items
    .map((item) => ({
      id: item.id,
      name: item.name.trim(),
      price: num(item.price),
      qty: num(item.qty) || 1,
      categoryId: normalizeCategoryId(item.categoryId, item.name),
    }))
    .filter((item) => item.name.length > 0 && item.price > 0);
  const canSave = validItems.length > 0;

  const applyScannedItems = (list: { name: string; price: number; categoryId: string }[]) => {
    setItems(
      list.map((item) => ({
        id: nextDraftId(),
        name: item.name,
        price: item.price ? String(item.price) : '',
        qty: '1',
        categoryId: normalizeCategoryId(item.categoryId, item.name),
        categoryAuto: false,
      })),
    );
    setOpenCategoryId(null);
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    const result = await scan(file);
    if (!result) return;

    setMerchant(result.merchant || file.name.replace(/\.[^.]+$/, ''));
    setDate(result.date || todayIso());
    setFiscalNumber(result.fiscalNumber || '');
    setSource('vision');
    applyScannedItems(result.items.map((i) => ({ name: i.name, price: i.price, categoryId: i.categoryId })));
    setStage('edit');
  };

  const loadDemoReceipt = async () => {
    reset();
    setDemoLoading(true);
    for (const text of [
      'Оптическое сканирование тестового чека…',
      'Считывание QR-кода ФНС и кассовых реквизитов…',
      'Разбивка на позиции и авто-категории…',
    ]) {
      setDemoStep(text);
      await wait(420);
    }
    setMerchant(DEMO_RECEIPT.merchant);
    setDate(todayIso());
    setFiscalNumber('ФД: 1002041 · ФП: 7610293');
    setSource('vision');
    applyScannedItems(DEMO_RECEIPT.items);
    setStage('edit');
    setDemoLoading(false);
  };

  const loadDemoPdfReceipt = async () => {
    reset();
    setDemoLoading(true);
    for (const text of [
      'Открытие PDF-квитанции банка…',
      'Извлечение операций по карте и получателей…',
      'Определение категорий по MCC и описанию…',
    ]) {
      setDemoStep(text);
      await wait(420);
    }
    setMerchant(DEMO_PDF_RECEIPT.merchant);
    setDate(todayIso());
    setFiscalNumber(DEMO_PDF_RECEIPT.fiscalNumber);
    setSource('vision');
    applyScannedItems(DEMO_PDF_RECEIPT.items);
    setStage('edit');
    setDemoLoading(false);
  };

  const startManual = () => {
    reset();
    setSource('manual');
    setMerchant('');
    setDate(todayIso());
    setFiscalNumber('');
    setItems([emptyItem()]);
    setOpenCategoryId(null);
    setStage('edit');
  };

  const resetToCapture = () => {
    reset();
    setStage(initialMode === 'manual' ? 'edit' : 'capture');
    setItems(initialMode === 'manual' ? [emptyItem()] : []);
    setMerchant('');
    setFiscalNumber('');
    setOpenCategoryId(null);
    if (initialMode === 'manual') setSource('manual');
  };

  const patchItem = (id: string, patch: Partial<DraftItem>) => {
    setItems((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const handleNameChange = (id: string, name: string) => {
    setItems((prev) =>
      prev.map((item) =>
        item.id === id
          ? { ...item, name, categoryId: item.categoryAuto ? guessCategoryId(name) : item.categoryId }
          : item,
      ),
    );
  };

  const chooseCategory = (id: string, categoryId: string) => {
    patchItem(id, { categoryId, categoryAuto: false });
    setOpenCategoryId(null);
  };

  const addItem = () => {
    setItems((prev) => [...prev, emptyItem()]);
    setOpenCategoryId(null);
  };

  const removeItem = (id: string) => {
    setItems((prev) => {
      const next = prev.filter((item) => item.id !== id);
      return next.length > 0 ? next : [emptyItem()];
    });
    setOpenCategoryId(null);
  };

  const handleSave = () => {
    if (!canSave) return;
    addExpense({
      merchant: merchant.trim() || 'Магазин',
      date: date || todayIso(),
      source,
      items: validItems,
      fiscalNumber: fiscalNumber.trim() || undefined,
      memberId: activeMember?.id,
      memberName: activeMember?.name,
    });
    onClose();
  };

  const title = stage === 'edit'
    ? source === 'manual' ? 'Новая трата' : 'Проверьте позиции чека'
    : 'Фотосканер чеков';
  const subtitle = stage === 'edit'
    ? 'Смените категорию, цену или добавьте позицию'
    : 'ИИ разбирает чек на базовые и импульсивные покупки';

  return (
    <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm animate-fade-in">
      <div className="w-full max-w-[390px] max-h-[92vh] overflow-y-auto bg-white dark:bg-[#161b26] rounded-t-3xl sm:rounded-3xl p-4 border border-purple-500/20 shadow-2xl text-gray-900 dark:text-white card-animate">
        {/* Header */}
        <div className="flex items-center justify-between pb-2.5 border-b border-gray-100 dark:border-gray-800">
          <div className="flex items-center gap-2 min-w-0">
            {stage === 'edit' && initialMode !== 'manual' ? (
              <button
                onClick={resetToCapture}
                className="w-8 h-8 rounded-xl bg-gray-100 dark:bg-gray-800 flex items-center justify-center text-gray-500 dark:text-gray-400 flex-shrink-0"
                title="Вернуться к съёмке чека"
              >
                <ChevronLeft size={17} />
              </button>
            ) : (
              <div className="w-8 h-8 rounded-xl bg-purple-50 dark:bg-purple-950/60 flex items-center justify-center text-purple-700 dark:text-purple-400 flex-shrink-0">
                {stage === 'edit' ? <Pencil size={17} /> : <Camera size={18} />}
              </div>
            )}
            <div className="min-w-0">
              <h3 className="text-sm font-extrabold tracking-tight truncate">{title}</h3>
              <p className="text-[10px] text-gray-400 truncate">{subtitle}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-7 h-7 rounded-full bg-gray-100 dark:bg-gray-800 flex items-center justify-center text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 flex-shrink-0"
            title="Закрыть"
          >
            <X size={15} />
          </button>
        </div>

        {/* Capture screen */}
        {stage === 'capture' && !scanning && (
          <div className="mt-3.5 space-y-3">
            <div className="flex justify-center">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-purple-50 dark:bg-purple-950/60 border border-purple-200 dark:border-purple-800 text-[10px] text-purple-700 dark:text-purple-300 font-bold">
                <span className="w-1.5 h-1.5 rounded-full bg-purple-500 animate-pulse" />
                <span>Gemini Vision · фото и PDF-квитанции</span>
              </div>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,application/pdf"
              onChange={handleFileUpload}
              className="hidden"
            />

            <div
              onClick={() => {
                refreshScannerGuard();
                fileInputRef.current?.click();
              }}
              className="border-2 border-dashed border-purple-300 dark:border-purple-600/60 hover:border-purple-600 rounded-3xl p-6 text-center cursor-pointer bg-purple-50/40 dark:bg-[#1a202c]/50 transition-all group shadow-xs"
            >
              <div className="w-14 h-14 rounded-2xl bg-white dark:bg-[#161b26] text-purple-700 dark:text-purple-400 flex items-center justify-center mx-auto mb-2.5 shadow-md group-hover:scale-105 transition-transform">
                <Camera size={26} />
              </div>
              <p className="text-sm font-bold">Сфотографировать или загрузить чек</p>
              <p className="text-xs text-gray-400 mt-0.5">
                Бумажный чек, фото из галереи или PDF из банка / ОФД (до 4 МБ)
              </p>
              <div className="mt-3 inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-purple-100/70 dark:bg-purple-950/80 text-purple-700 dark:text-purple-300 text-xs font-bold">
                <Upload size={13} />
                <span>Выбрать из галереи</span>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="p-2.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-[11px] text-rose-700 dark:text-rose-300 flex items-start gap-1.5"
              >
                <AlertCircle size={14} className="flex-shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="font-bold">Не удалось распознать чек</p>
                  <p className="leading-relaxed break-words">{error}</p>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={loadDemoReceipt}
              className="w-full py-3 px-3 rounded-2xl bg-purple-700 hover:bg-purple-800 active:scale-[0.99] text-white shadow-lg shadow-purple-500/25 transition-all flex items-center gap-2.5 text-left"
            >
              <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center flex-shrink-0">
                <Sparkles size={17} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold">Загрузить тестовый чек (демо)</p>
                <p className="text-[10px] text-purple-200">
                  Пятёрочка · 9 позиций · {formatCurrency(DEMO_TOTAL)}
                </p>
              </div>
              <ChevronDown size={15} className="text-purple-200 -rotate-90" />
            </button>

            <button
              type="button"
              onClick={loadDemoPdfReceipt}
              className="w-full py-3 px-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 active:scale-[0.99] text-white shadow-lg shadow-indigo-500/25 transition-all flex items-center gap-2.5 text-left"
            >
              <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center flex-shrink-0">
                <FileText size={17} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold">Загрузить тестовый PDF-чек банка</p>
                <p className="text-[10px] text-indigo-200">
                  Т-Банк · выписка · {formatCurrency(DEMO_PDF_TOTAL)}
                </p>
              </div>
              <ChevronDown size={15} className="text-indigo-200 -rotate-90" />
            </button>

            <button
              type="button"
              onClick={startManual}
              className="w-full py-2.5 rounded-2xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-[#1a202c] text-gray-700 dark:text-gray-200 text-xs font-bold flex items-center justify-center gap-1.5 active:scale-[0.99] transition-all"
            >
              <Pencil size={14} />
              <span>Внести вручную без фото</span>
            </button>
          </div>
        )}

        {/* Scanning progress */}
        {stage === 'capture' && scanning && (
          <div className="py-8 text-center space-y-4 card-animate">
            <div className="relative w-20 h-28 mx-auto bg-gray-100 dark:bg-gray-800 rounded-2xl overflow-hidden border-2 border-purple-500 shadow-xl flex items-center justify-center">
              <Receipt size={36} className="text-purple-600 opacity-40" />
              <div className="absolute inset-x-0 h-1 bg-gradient-to-r from-purple-500 via-emerald-400 to-indigo-500 shadow-lg shadow-emerald-400/80 animate-bounce" />
            </div>
            <div>
              <p className="text-sm font-black">ИИ считывает чек</p>
              <p className="text-xs text-purple-700 dark:text-purple-300 mt-1 min-h-[18px] font-medium">
                {demoLoading ? demoStep : step}
              </p>
            </div>
            <Loader2 size={24} className="animate-spin text-purple-600 mx-auto" />
          </div>
        )}

        {/* Edit / confirmation screen */}
        {stage === 'edit' && (
          <div className="mt-2.5 space-y-2.5 card-animate">
            <div className="p-2 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-1.5 text-emerald-800 dark:text-emerald-300 font-bold min-w-0">
                {source === 'vision' ? <Check size={14} className="flex-shrink-0" /> : <Pencil size={13} className="flex-shrink-0" />}
                <span className="text-[11px] truncate">
                  {source === 'vision' ? 'Позиции распознаны — проверьте категории' : 'Ручной ввод позиций'}
                </span>
              </div>
              {fiscalNumber && (
                <span className="text-[9px] text-emerald-600 dark:text-emerald-400 font-mono flex-shrink-0 max-w-[45%] truncate">
                  {fiscalNumber}
                </span>
              )}
            </div>

            <div className="grid grid-cols-[1fr_116px] gap-2">
              <div>
                <label className="text-[10px] font-bold text-gray-400 block mb-1">Магазин</label>
                <div className="flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-gray-50 dark:bg-[#1a202c] border border-gray-200 dark:border-gray-700">
                  <Store size={14} className="text-purple-600 dark:text-purple-400 flex-shrink-0" />
                  <input
                    value={merchant}
                    onChange={(e) => setMerchant(e.target.value)}
                    placeholder="Название магазина"
                    className="w-full bg-transparent text-xs font-bold text-gray-900 dark:text-white focus:outline-none placeholder:text-gray-400"
                  />
                </div>
              </div>
              <div>
                <label className="text-[10px] font-bold text-gray-400 block mb-1">Дата</label>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full px-2 py-2 rounded-xl bg-gray-50 dark:bg-[#1a202c] border border-gray-200 dark:border-gray-700 text-[11px] font-bold text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500/30"
                />
              </div>
            </div>

            {/* Totals */}
            <div className="p-2.5 rounded-2xl bg-gray-50 dark:bg-[#1a202c] border border-gray-200 dark:border-gray-700">
              <div className="flex items-baseline justify-between">
                <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                  Итого по {items.length} {items.length === 1 ? 'позиции' : 'позициям'}
                </span>
                <span className="text-base font-black text-purple-700 dark:text-purple-300">
                  {formatCurrency(total)}
                </span>
              </div>
              <div className="flex items-center gap-2 mt-1 text-[10px] font-bold">
                <span className="px-1.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900/60">
                  База {formatCurrency(baseTotal)}
                </span>
                <span className="px-1.5 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-900/60">
                  Импульс {formatCurrency(impulseTotal)}
                </span>
              </div>
            </div>

            {/* Items */}
            <p className="text-[9.5px] text-gray-400 dark:text-gray-500 px-1 leading-snug">
              Нажмите на категорию позиции, чтобы перекинуть её — например, чипсы из «Продуктов»
              во «Вредную еду».
            </p>
            <div className="space-y-2 max-h-[36vh] overflow-y-auto pr-0.5">
              {items.map((item) => {
                const category = getCategory(item.categoryId);
                const CategoryIcon = getCategoryIcon(item.categoryId);
                const isOpenCategory = openCategoryId === item.id;
                return (
                  <div
                    key={item.id}
                    className="rounded-2xl border border-gray-200 dark:border-gray-700 bg-gray-50/70 dark:bg-[#1a202c]/70 p-2.5"
                  >
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-[10px] font-bold text-gray-400 block">
                          Название позиции
                        </label>
                        <button
                          type="button"
                          onClick={() => removeItem(item.id)}
                          className="p-1 text-gray-300 hover:text-rose-500 transition-colors flex-shrink-0"
                          title="Удалить позицию"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                      <input
                        type="text"
                        value={item.name}
                        onChange={(e) => handleNameChange(item.id, e.target.value)}
                        placeholder="Например: Кофе латте"
                        className="w-full px-2.5 py-2 rounded-xl bg-white dark:bg-[#161b26] border border-gray-200 dark:border-gray-700 text-xs font-bold text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500/30 placeholder:text-gray-400"
                      />
                    </div>

                    <div className="flex items-center gap-1.5 mt-2">
                      <div className="flex items-center gap-0.5 px-1.5 py-1 rounded-lg bg-white dark:bg-[#161b26] border border-gray-200 dark:border-gray-700">
                        <input
                          value={item.price}
                          onChange={(e) => patchItem(item.id, { price: e.target.value })}
                          inputMode="decimal"
                          placeholder="0"
                          className="w-12 bg-transparent text-xs font-black text-gray-900 dark:text-white focus:outline-none text-right placeholder:text-gray-400"
                          title="Цена, ₽"
                        />
                        <span className="text-[10px] text-gray-400 font-bold">₽</span>
                      </div>
                      <div className="flex items-center gap-0.5 px-1.5 py-1 rounded-lg bg-white dark:bg-[#161b26] border border-gray-200 dark:border-gray-700">
                        <span className="text-[10px] text-gray-400 font-bold">×</span>
                        <input
                          value={item.qty}
                          onChange={(e) => patchItem(item.id, { qty: e.target.value })}
                          inputMode="decimal"
                          className="w-6 bg-transparent text-xs font-bold text-gray-900 dark:text-white focus:outline-none text-center"
                          title="Количество"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => setOpenCategoryId(isOpenCategory ? null : item.id)}
                        className="flex-1 min-w-0 flex items-center gap-1 px-2 py-1 rounded-lg border text-left transition-all"
                        style={{
                          backgroundColor: `${category.color}12`,
                          borderColor: `${category.color}55`,
                          color: category.color,
                        }}
                        title="Сменить категорию позиции"
                      >
                        <CategoryIcon size={12} className="flex-shrink-0" />
                        <span className="text-[10px] font-bold truncate">{category.label}</span>
                        <ChevronDown
                          size={11}
                          className={`ml-auto flex-shrink-0 transition-transform ${isOpenCategory ? 'rotate-180' : ''}`}
                        />
                      </button>
                    </div>

                    {isOpenCategory && (
                      <div className="mt-2 grid grid-cols-3 gap-1.5">
                        {EXPENSE_CATEGORIES.map((candidate) => {
                          const CandidateIcon = getCategoryIcon(candidate.id);
                          const selected = candidate.id === item.categoryId;
                          return (
                            <button
                              key={candidate.id}
                              type="button"
                              onClick={() => chooseCategory(item.id, candidate.id)}
                              className={`p-1.5 rounded-xl border text-left transition-all active:scale-95 ${
                                selected
                                  ? 'border-purple-600 bg-purple-50 dark:bg-purple-950/70'
                                  : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-[#161b26] hover:border-purple-300'
                              }`}
                            >
                              <div className="flex items-center gap-1 min-w-0">
                                <span style={{ color: candidate.color }} className="flex-shrink-0">
                                  <CandidateIcon size={11} />
                                </span>
                                <span className="text-[9px] font-bold text-gray-800 dark:text-gray-200 truncate">
                                  {candidate.label}
                                </span>
                              </div>
                              <span
                                className={`text-[8px] font-bold ${
                                  candidate.type === 'impulse'
                                    ? 'text-amber-600 dark:text-amber-400'
                                    : 'text-emerald-600 dark:text-emerald-400'
                                }`}
                              >
                                {candidate.type === 'impulse' ? 'Импульс' : 'База'}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              onClick={addItem}
              className="w-full py-2 rounded-xl border border-dashed border-purple-300 dark:border-purple-700 text-purple-700 dark:text-purple-300 text-[11px] font-bold flex items-center justify-center gap-1.5 hover:bg-purple-50/60 dark:hover:bg-purple-950/40 transition-all"
            >
              <Plus size={13} />
              <span>Добавить позицию вручную</span>
            </button>

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={handleSave}
                disabled={!canSave}
                className="flex-1 py-2.5 bg-purple-700 hover:bg-purple-800 text-white rounded-2xl font-bold text-xs shadow-lg shadow-purple-500/25 transition-all flex items-center justify-center gap-1.5 disabled:opacity-40 disabled:shadow-none"
              >
                <Check size={15} />
                <span>Сохранить {formatCurrency(total)}</span>
              </button>
              <button
                type="button"
                onClick={initialMode === 'manual' ? startManual : resetToCapture}
                className="px-3 py-2.5 rounded-2xl border border-gray-200 dark:border-gray-700 text-xs text-gray-500 dark:text-gray-400 font-semibold"
              >
                {initialMode === 'manual' ? 'Очистить' : 'Заново'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
