import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3, TrendingUp, Receipt, Wallet, ChevronLeft, ChevronRight,
} from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { useFamily } from '../context/FamilyContext';
import { getCategory } from '../data/categories';
import { formatCurrency } from '../utils/formatters';
import type { Expense } from '../types/finance';

type ChartMode = 'bars' | 'cumulative';
type NavZone = 'left' | 'center' | 'right';
type TickAnchor = 'start' | 'middle' | 'end';

interface DayBucket {
  key: string; // YYYY-MM-DD
  date: Date;
  label: string;
  expenses: Expense[];
  total: number;
  essential: number;
  impulse: number;
}

interface Gesture {
  mode: 'pan' | 'pinch';
  startClientX: number;
  startStart: number;
  startCount: number;
  lastDist: number;
  moved: boolean;
}

interface NavDrag {
  zone: NavZone;
  startClientX: number;
  startStart: number;
  startCount: number;
  width: number;
}

interface Tick {
  index: number;
  x: number;
  anchor: TickAnchor;
  label: string;
}

const MIN_DAYS = 7;
const CHART_H = 236;
const PAD = { top: 16, right: 12, bottom: 26, left: 50 };
const MIN_LABEL_GAP = 46;

const PRESETS: { key: string; label: string }[] = [
  { key: '1M', label: '1М' },
  { key: '3M', label: '3М' },
  { key: '6M', label: '6М' },
  { key: '1Y', label: '1Г' },
  { key: 'all', label: 'Всё' },
];

const MONTHS_GEN = [
  'января', 'февраля', 'марта', 'апреля', 'мая', 'июня',
  'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря',
];
const MONTHS_SHORT_GEN = [
  'янв', 'фев', 'мар', 'апр', 'май', 'июн',
  'июл', 'авг', 'сен', 'окт', 'ноя', 'дек',
];
const MONTHS_SHORT_CAP = [
  'Янв', 'Фев', 'Мар', 'Апр', 'Май', 'Июн',
  'Июл', 'Авг', 'Сен', 'Окт', 'Ноя', 'Дек',
];

const EMERALD: [number, number, number] = [16, 185, 129];
const AMBER: [number, number, number] = [245, 158, 11];
const RED: [number, number, number] = [239, 68, 68];
const INTERVALS = [1, 2, 3, 5, 7, 10, 14, 21, 30, 45, 60, 90, 120, 180, 365];

const pad2 = (n: number) => String(n).padStart(2, '0');
const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);

function toDate(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d || 1);
}

function localKey(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function shortDM(key: string): string {
  const [, m, d] = key.split('-').map(Number);
  return `${pad2(d || 1)}.${pad2(m)}`;
}

function dayFullLabel(day: DayBucket): string {
  const [y, m, d] = day.key.split('-').map(Number);
  return `${d} ${MONTHS_GEN[m - 1]} ${y}`;
}

function summarize(list: Expense[]): { expenses: Expense[]; total: number; essential: number; impulse: number } {
  let essential = 0;
  let impulse = 0;
  for (const e of list) {
    for (const item of e.items ?? []) {
      const amount = (item.price || 0) * (item.qty || 1);
      if (getCategory(item.categoryId).type === 'essential') essential += amount;
      else impulse += amount;
    }
  }
  return { expenses: list, total: essential + impulse, essential, impulse };
}

/** Полный дневной ряд истории: минимум ~год (для 1Г/Всё) плюс более старые траты. */
function buildDaySeries(expenses: Expense[], end: Date): DayBucket[] {
  const yearAgo = new Date(end);
  yearAgo.setDate(yearAgo.getDate() - 365);
  let start = new Date(yearAgo.getFullYear(), yearAgo.getMonth(), 1);
  for (const e of expenses) {
    if (!e.date) continue;
    const d = toDate(e.date);
    if (d < start) start = new Date(d.getFullYear(), d.getMonth(), 1);
  }
  const capStart = new Date(end);
  capStart.setDate(capStart.getDate() - 730);
  if (start < capStart) start = new Date(capStart.getFullYear(), capStart.getMonth(), capStart.getDate());

  const byDate = new Map<string, Expense[]>();
  for (const e of expenses) {
    if (!e.date) continue;
    const arr = byDate.get(e.date);
    if (arr) arr.push(e);
    else byDate.set(e.date, [e]);
  }

  const endKey = localKey(end);
  const days: DayBucket[] = [];
  const cursor = new Date(start);
  while (localKey(cursor) <= endKey) {
    const key = localKey(cursor);
    const list = byDate.get(key) ?? [];
    const s = summarize(list);
    days.push({
      key,
      date: new Date(cursor),
      label: shortDM(key),
      expenses: s.expenses,
      total: s.total,
      essential: s.essential,
      impulse: s.impulse,
    });
    cursor.setDate(cursor.getDate() + 1);
  }
  return days;
}

function rangeTitle(visible: DayBucket[]): string {
  const n = visible.length;
  if (n === 0) return '';
  const first = visible[0];
  const last = visible[n - 1];
  const [fy, fm, fd] = first.key.split('-').map(Number);
  const [ly, lm, ld] = last.key.split('-').map(Number);

  if (fy === ly && fm === 1 && fd === 1 && ((lm === 12 && ld === 31) || n >= 300)) return `Весь ${fy} год`;
  if (fy === ly && fm === lm && fd === ld) return `${fd} ${MONTHS_GEN[fm - 1]} ${fy}`;
  if (fy === ly && fm === lm) return `${fd} — ${ld} ${MONTHS_GEN[fm - 1]} ${fy}`;
  if (fy === ly && n > 60) return `${MONTHS_SHORT_CAP[fm - 1]} — ${MONTHS_SHORT_CAP[lm - 1]} ${fy}`;
  if (fy === ly) return `${fd} ${MONTHS_SHORT_GEN[fm - 1]} — ${ld} ${MONTHS_SHORT_GEN[lm - 1]} ${fy}`;
  return `${fd} ${MONTHS_SHORT_GEN[fm - 1]} ${fy} — ${ld} ${MONTHS_SHORT_GEN[lm - 1]} ${ly}`;
}

function mixColor(a: [number, number, number], b: [number, number, number], t: number): string {
  const r = Math.round(a[0] + (b[0] - a[0]) * t);
  const g = Math.round(a[1] + (b[1] - a[1]) * t);
  const bl = Math.round(a[2] + (b[2] - a[2]) * t);
  return `rgb(${r},${g},${bl})`;
}

function impulseColor(ratio: number): string {
  const x = Math.max(0, Math.min(1, ratio));
  if (x < 0.35) return mixColor(EMERALD, AMBER, x / 0.35);
  return mixColor(AMBER, RED, (x - 0.35) / 0.65);
}

const NICE_STEPS = [1, 2, 3, 4, 5, 6, 8, 10];

function niceMax(v: number): number {
  if (v <= 0) return 1000;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / p;
  for (const s of NICE_STEPS) {
    if (n <= s) return s * p;
  }
  return 10 * p;
}

function compactMoney(v: number): string {
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1).replace(/\.0$/, '')} млн`;
  if (v >= 1_000) return `${Math.round(v / 1_000)} тыс`;
  return `${Math.round(v)}`;
}

function niceInterval(min: number): number {
  for (const v of INTERVALS) if (v >= min) return v;
  return INTERVALS[INTERVALS.length - 1];
}

/** Подписи оси X с гарантированным минимальным отступом в пикселях. */
function buildTicks(visible: DayBucket[], barW: number, plotW: number): Tick[] {
  const n = visible.length;
  if (n === 0) return [];
  const maxTicks = Math.max(2, Math.floor(plotW / MIN_LABEL_GAP));
  const monthly = n > 120;

  if (monthly) {
    const kept: number[] = [];
    let lastX = -Infinity;
    for (let i = 0; i < n; i++) {
      if (!visible[i].key.endsWith('-01')) continue;
      const x = PAD.left + (i + 0.5) * barW;
      if (x - lastX >= MIN_LABEL_GAP) {
        kept.push(i);
        lastX = x;
      }
    }
    if (kept.length >= 2) return kept.map((i) => makeTick(i, visible, barW, plotW, monthly));
  }

  const interval = niceInterval(Math.ceil(n / maxTicks));
  const indices: number[] = [];
  for (let i = 0; i < n; i += interval) indices.push(i);
  const lastTick = indices.length ? indices[indices.length - 1] : -1;
  if (lastTick < n - 1 && (n - 1 - lastTick) * barW >= MIN_LABEL_GAP) indices.push(n - 1);
  return indices.map((i) => makeTick(i, visible, barW, plotW, monthly));
}

function makeTick(i: number, visible: DayBucket[], barW: number, plotW: number, monthly: boolean): Tick {
  const rawX = PAD.left + (i + 0.5) * barW;
  let x = rawX;
  let anchor: TickAnchor = 'middle';
  if (rawX < PAD.left + 14) {
    x = PAD.left + 1;
    anchor = 'start';
  } else if (rawX > PAD.left + plotW - 14) {
    x = PAD.left + plotW - 1;
    anchor = 'end';
  }
  const m = Number(visible[i].key.slice(5, 7));
  const label = monthly ? MONTHS_SHORT_CAP[m - 1] : shortDM(visible[i].key);
  return { index: i, x, anchor, label };
}

function useWidth<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const ref = useRef<T | null>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setWidth(el.getBoundingClientRect().width);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width];
}

const ChartPage: React.FC = () => {
  const { expenses, getBudget } = useFinance();
  const { privacyMode, viewScope, activeMember } = useFamily();

  const scopedExpenses = useMemo(() => {
    if (viewScope === 'personal' && activeMember) {
      return expenses.filter(
        (e) =>
          e.memberId === activeMember.id ||
          (!e.memberId && e.memberName?.toLowerCase() === activeMember.name.toLowerCase()),
      );
    }
    return expenses;
  }, [expenses, viewScope, activeMember]);

  const allDays = useMemo(() => buildDaySeries(scopedExpenses, new Date()), [scopedExpenses]);
  const totalDays = allDays.length;
  const indexByKey = useMemo(() => {
    const map = new Map<string, number>();
    allDays.forEach((d, i) => map.set(d.key, i));
    return map;
  }, [allDays]);

  // Пресеты — календарные окна, оканчивающиеся сегодня.
  const presetStartKey = (key: string): string => {
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth();
    if (key === '1M') return localKey(new Date(y, m, 1));
    if (key === '3M') return localKey(new Date(y, m - 2, 1));
    if (key === '6M') return localKey(new Date(y, m - 5, 1));
    if (key === '1Y') return localKey(new Date(y, 0, 1));
    return allDays.length ? allDays[0].key : localKey(now);
  };

  const initialStart = clamp(
    indexByKey.get(presetStartKey('1M')) ?? 0,
    0,
    Math.max(0, totalDays - Math.min(MIN_DAYS, totalDays)),
  );

  const [viewStart, setViewStart] = useState(initialStart);
  const [viewCount, setViewCount] = useState(() => Math.max(totalDays - initialStart, Math.min(MIN_DAYS, totalDays)));
  const [mode, setMode] = useState<ChartMode>('bars');
  const [preset, setPreset] = useState<string | null>('1M');
  const [activeIndex, setActiveIndex] = useState<number | null>(() => (totalDays > 0 ? totalDays - 1 : null));
  const [wrapRef, wrapWidth] = useWidth<HTMLDivElement>();

  const svgRef = useRef<SVGSVGElement | null>(null);
  const navRef = useRef<HTMLDivElement | null>(null);
  const pointersRef = useRef<Map<number, number>>(new Map());
  const gestureRef = useRef<Gesture | null>(null);
  const navDragRef = useRef<NavDrag | null>(null);
  const winRef = useRef({ start: 0, count: 0 });

  const minCount = Math.min(MIN_DAYS, totalDays);
  const effCount = Math.min(Math.max(viewCount, minCount), Math.max(totalDays, minCount));
  const effStart = clamp(viewStart, 0, Math.max(0, totalDays - effCount));

  useEffect(() => {
    winRef.current = { start: effStart, count: effCount };
  }, [effStart, effCount]);

  const visible = allDays.slice(effStart, effStart + effCount);
  const vn = visible.length;

  let acc = 0;
  const cumulative = visible.map((d) => {
    acc += d.total;
    return acc;
  });

  const visibleMonths = Array.from(new Set(visible.map((d) => d.key.slice(0, 7))));
  const periodLimit = visibleMonths.reduce((s, m) => s + getBudget(m).totalLimit, 0);
  const totalSpent = visible.reduce((s, d) => s + d.total, 0);
  const impulseSpent = visible.reduce((s, d) => s + d.impulse, 0);
  const impulseRatio = totalSpent > 0 ? impulseSpent / totalSpent : 0;

  const dataMax =
    mode === 'bars'
      ? visible.reduce((m, d) => Math.max(m, d.total), 0)
      : Math.max(cumulative.length ? cumulative[cumulative.length - 1] : 0, periodLimit);
  const yMax = niceMax(dataMax);

  const plotW = Math.max(wrapWidth - PAD.left - PAD.right, 10);
  const plotH = CHART_H - PAD.top - PAD.bottom;
  const bottom = PAD.top + plotH;
  const barW = plotW / Math.max(vn, 1);

  const money = (v: number) => (privacyMode ? '•••• ₽' : formatCurrency(v));
  const axisMoney = (v: number) => (privacyMode ? '•••' : compactMoney(v));

  const hasAnyData = scopedExpenses.length > 0;
  const rangeHasData = visible.some((d) => d.total > 0);
  const overLimit = periodLimit > 0 && totalSpent > periodLimit;
  const title = rangeTitle(visible);

  const clampStart = (start: number, count: number) => clamp(start, 0, Math.max(0, totalDays - count));

  const applyPreset = (p: { key: string }) => {
    if (totalDays === 0) return;
    const rawStart = indexByKey.get(presetStartKey(p.key)) ?? 0;
    const startIdx = clamp(rawStart, 0, Math.max(0, totalDays - Math.min(MIN_DAYS, totalDays)));
    const count = Math.max(totalDays - startIdx, Math.min(MIN_DAYS, totalDays));
    setPreset(p.key);
    setViewStart(startIdx);
    setViewCount(count);
    setActiveIndex(totalDays - 1);
  };

  const shiftWindow = (dir: -1 | 1) => {
    if (totalDays === 0) return;
    const step = Math.max(1, Math.round(effCount * 0.75));
    setPreset(null);
    setViewStart(clampStart(effStart + dir * step, effCount));
  };

  const localX = (clientX: number): number => {
    const el = svgRef.current;
    if (!el) return -1;
    return clientX - el.getBoundingClientRect().left;
  };

  const setActiveFromX = (x: number) => {
    if (vn === 0) return;
    const idx = Math.floor((x - PAD.left) / barW) + effStart;
    if (idx < effStart || idx >= effStart + effCount) return;
    setActiveIndex((prev) => (prev === idx ? prev : idx));
  };

  const handleDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (vn === 0) return;
    const el = svgRef.current;
    if (!el) return;
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      /* noop */
    }
    pointersRef.current.set(e.pointerId, e.clientX);
    if (pointersRef.current.size === 1) {
      gestureRef.current = {
        mode: 'pan', startClientX: e.clientX, startStart: effStart, startCount: effCount, lastDist: 0, moved: false,
      };
      if (preset !== null) setPreset(null);
    } else if (pointersRef.current.size === 2) {
      const xs = Array.from(pointersRef.current.values());
      const dist = Math.abs(xs[0] - xs[1]) || 1;
      gestureRef.current = {
        mode: 'pinch', startClientX: e.clientX, startStart: effStart, startCount: effCount, lastDist: dist, moved: true,
      };
    }
  };

  const handleMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const g = gestureRef.current;
    if (!g) {
      setActiveFromX(localX(e.clientX));
      return;
    }
    if (pointersRef.current.has(e.pointerId)) pointersRef.current.set(e.pointerId, e.clientX);

    if (g.mode === 'pan') {
      const dx = e.clientX - g.startClientX;
      if (Math.abs(dx) > 4) g.moved = true;
      const pxPerDay = plotW / Math.max(g.startCount, 1);
      setViewStart(clampStart(Math.round(g.startStart - dx / pxPerDay), g.startCount));
    } else {
      const xs = Array.from(pointersRef.current.values());
      if (xs.length < 2) return;
      const dist = Math.abs(xs[0] - xs[1]) || 1;
      const nextCount = clamp(Math.round(g.startCount * (g.lastDist / dist)), minCount, Math.max(totalDays, minCount));
      const center = g.startStart + g.startCount / 2;
      setViewCount(nextCount);
      setViewStart(clampStart(Math.round(center - nextCount / 2), nextCount));
    }
  };

  const handleUp = (e: React.PointerEvent<SVGSVGElement>) => {
    const g = gestureRef.current;
    const wasTap = Boolean(g && g.mode === 'pan' && !g.moved);
    pointersRef.current.delete(e.pointerId);
    try {
      svgRef.current?.releasePointerCapture(e.pointerId);
    } catch {
      /* noop */
    }
    if (pointersRef.current.size === 1) {
      const xs = Array.from(pointersRef.current.values());
      gestureRef.current = {
        mode: 'pan', startClientX: xs[0], startStart: winRef.current.start, startCount: winRef.current.count, lastDist: 0, moved: true,
      };
    } else if (pointersRef.current.size === 0) {
      gestureRef.current = null;
    }
    if (wasTap) setActiveFromX(localX(e.clientX));
  };

  const handleCancel = (e: React.PointerEvent<SVGSVGElement>) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size === 0) gestureRef.current = null;
  };

  // Wheel zoom (passive:false, чтобы гасить прокрутку страницы).
  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const onWheel = (ev: WheelEvent) => {
      ev.preventDefault();
      const cur = winRef.current;
      if (cur.count <= 0) return;
      const rect = el.getBoundingClientRect();
      const x = ev.clientX - rect.left;
      const pxPerDay = plotW / cur.count;
      const anchorIndex = cur.start + (x - PAD.left) / pxPerDay;
      const factor = ev.deltaY > 0 ? 1.15 : 1 / 1.15;
      const nextCount = clamp(Math.round(cur.count * factor), Math.min(MIN_DAYS, totalDays), totalDays);
      const nextStart = clamp(
        Math.round(anchorIndex - (x - PAD.left) / (plotW / nextCount)),
        0,
        Math.max(0, totalDays - nextCount),
      );
      setPreset(null);
      setViewCount(nextCount);
      setViewStart(nextStart);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [plotW, totalDays]);

  const navDown = (zone: NavZone, e: React.PointerEvent<HTMLElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const el = navRef.current;
    if (!el) return;
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      /* noop */
    }
    const rect = el.getBoundingClientRect();
    navDragRef.current = {
      zone, startClientX: e.clientX, startStart: effStart, startCount: effCount, width: Math.max(rect.width, 1),
    };
  };

  const navMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = navDragRef.current;
    if (!d) return;
    const dx = e.clientX - d.startClientX;
    const daysDelta = (dx / d.width) * totalDays;
    setPreset(null);
    if (d.zone === 'left') {
      const end = d.startStart + d.startCount - 1;
      const newStart = clamp(Math.round(d.startStart + daysDelta), 0, Math.max(0, end - minCount + 1));
      setViewStart(newStart);
      setViewCount(end - newStart + 1);
    } else if (d.zone === 'right') {
      const newCount = clamp(Math.round(d.startCount + daysDelta), minCount, Math.max(minCount, totalDays - d.startStart));
      setViewCount(newCount);
    } else {
      const newStart = clamp(Math.round(d.startStart + daysDelta), 0, Math.max(0, totalDays - d.startCount));
      setViewStart(newStart);
    }
  };

  const navUp = (e: React.PointerEvent<HTMLDivElement>) => {
    navDragRef.current = null;
    try {
      navRef.current?.releasePointerCapture(e.pointerId);
    } catch {
      /* noop */
    }
  };

  const ticks = buildTicks(visible, barW, plotW);

  const navMax = useMemo(() => allDays.reduce((m, d) => Math.max(m, d.total), 0) || 1, [allDays]);
  const navPath = useMemo(
    () =>
      allDays.length > 1
        ? allDays
            .map((d, i) => {
              const x = (i / (allDays.length - 1)) * 1000;
              const y = 44 - (d.total / navMax) * 38 - 3;
              return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
            })
            .join(' ')
        : '',
    [allDays, navMax],
  );
  const navArea = navPath ? `${navPath} L1000,44 L0,44 Z` : '';
  const selLeft = totalDays > 0 ? (effStart / totalDays) * 100 : 0;
  const selWidth = totalDays > 0 ? (effCount / totalDays) * 100 : 100;

  const activeVisibleIndex =
    activeIndex != null && activeIndex >= effStart && activeIndex < effStart + effCount
      ? activeIndex - effStart
      : -1;
  // Карточка дня: выбранный день, а если он уехал за пределы окна — последний видимый.
  const active = activeVisibleIndex >= 0 ? visible[activeVisibleIndex] : visible[vn - 1];

  const xCenter = (i: number) => PAD.left + (i + 0.5) * barW;
  const y = (v: number) => PAD.top + plotH - (v / yMax) * plotH;

  const cumPath = visible
    .map((_, i) => `${i === 0 ? 'M' : 'L'}${xCenter(i).toFixed(1)},${y(cumulative[i]).toFixed(1)}`)
    .join(' ');
  const cumArea =
    vn > 1 ? `${cumPath} L${xCenter(vn - 1).toFixed(1)},${bottom} L${xCenter(0).toFixed(1)},${bottom} Z` : '';
  const breakIndex = periodLimit > 0 ? cumulative.findIndex((v) => v >= periodLimit) : -1;

  const renderChart = () => (
    <div ref={wrapRef} className="w-full text-gray-400 dark:text-gray-500">
      {wrapWidth > 0 && (
        <svg
          ref={svgRef}
          width={wrapWidth}
          height={CHART_H}
          role="img"
          aria-label="График расходов"
          className="block select-none touch-none"
          onPointerDown={handleDown}
          onPointerMove={handleMove}
          onPointerUp={handleUp}
          onPointerCancel={handleCancel}
        >
          {/* Сетка */}
          {[0, 0.25, 0.5, 0.75, 1].map((f) => {
            const gy = PAD.top + plotH - f * plotH;
            return (
              <g key={f}>
                <line
                  x1={PAD.left}
                  y1={gy}
                  x2={PAD.left + plotW}
                  y2={gy}
                  stroke="currentColor"
                  strokeOpacity={0.18}
                  strokeDasharray={f === 0 ? undefined : '3 4'}
                />
                <text x={PAD.left - 6} y={gy + 3} textAnchor="end" fontSize="9" fill="currentColor">
                  {axisMoney(yMax * f)}
                </text>
              </g>
            );
          })}

          {/* Планка периода (режим «Кривая») */}
          {mode === 'cumulative' && periodLimit > 0 && (
            <g>
              <line
                x1={PAD.left}
                y1={y(periodLimit)}
                x2={PAD.left + plotW}
                y2={y(periodLimit)}
                stroke="#a855f7"
                strokeWidth={1.5}
                strokeDasharray="7 5"
              />
              <text
                x={PAD.left + plotW - 2}
                y={y(periodLimit) - 5}
                textAnchor="end"
                fontSize="9"
                fontWeight={700}
                fill="#a855f7"
              >
                планка {money(periodLimit)}
              </text>
            </g>
          )}

          {/* Столбцы по дням */}
          {mode === 'bars' &&
            visible.map((d, i) => {
              const bw = Math.min(Math.max(barW * 0.62, 1.2), 30);
              const bx = xCenter(i) - bw / 2;
              const ratio = d.total > 0 ? d.impulse / d.total : 0;
              const isActive = activeIndex === effStart + i;
              if (d.total <= 0) {
                return (
                  <rect key={d.key} x={bx} y={bottom - 2} width={bw} height={2} rx={1} fill="currentColor" opacity={0.22} />
                );
              }
              return (
                <rect
                  key={d.key}
                  x={bx}
                  y={y(d.total)}
                  width={bw}
                  height={(d.total / yMax) * plotH}
                  rx={Math.min(4, bw / 2)}
                  fill={impulseColor(ratio)}
                  opacity={isActive || activeIndex === null ? 1 : 0.55}
                />
              );
            })}

          {/* Накопительная кривая */}
          {mode === 'cumulative' && (
            <g>
              {cumArea && <path d={cumArea} fill="#7c3aed" fillOpacity={0.15} />}
              <path d={cumPath} fill="none" stroke="#7c3aed" strokeWidth={2} strokeLinejoin="round" />
              {breakIndex >= 0 && (
                <circle cx={xCenter(breakIndex)} cy={y(periodLimit)} r={4} fill="#f59e0b" stroke="#fff" strokeWidth={1.5} />
              )}
            </g>
          )}

          {/* Подписи оси X без наездов */}
          {ticks.map((t) => (
            <text
              key={`${t.index}-${t.label}`}
              x={t.x}
              y={CHART_H - 6}
              textAnchor={t.anchor}
              fontSize="9"
              fill="currentColor"
            >
              {t.label}
            </text>
          ))}

          {/* Кроссхейр */}
          {activeVisibleIndex >= 0 && (
            <g>
              <line
                x1={xCenter(activeVisibleIndex)}
                y1={PAD.top}
                x2={xCenter(activeVisibleIndex)}
                y2={bottom}
                stroke="currentColor"
                strokeOpacity={0.6}
                strokeDasharray="3 3"
              />
              {mode === 'bars' && visible[activeVisibleIndex].total > 0 && (
                <circle cx={xCenter(activeVisibleIndex)} cy={y(visible[activeVisibleIndex].total)} r={3.5} fill="#7c3aed" />
              )}
              {mode === 'cumulative' && (
                <circle cx={xCenter(activeVisibleIndex)} cy={y(cumulative[activeVisibleIndex])} r={3.5} fill="#7c3aed" />
              )}
            </g>
          )}
        </svg>
      )}
    </div>
  );

  const renderNavigator = () => (
    <div className="mt-2">
      <div
        ref={navRef}
        className="relative h-12 rounded-xl bg-gray-50 dark:bg-[#1a202c] border border-gray-100 dark:border-gray-800 overflow-hidden select-none touch-none"
        onPointerMove={navMove}
        onPointerUp={navUp}
        onPointerCancel={navUp}
      >
        <svg
          viewBox="0 0 1000 44"
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full text-gray-400 dark:text-gray-600"
          aria-hidden="true"
        >
          {navArea && <path d={navArea} fill="currentColor" fillOpacity={0.3} />}
          {navPath && <path d={navPath} fill="none" stroke="#a855f7" strokeWidth={1.4} strokeOpacity={0.85} />}
        </svg>

        <div
          className="absolute inset-y-0 border-x-2 border-purple-500/80 bg-purple-500/15"
          style={{ left: `${selLeft}%`, width: `${selWidth}%`, minWidth: 16 }}
        >
          <button
            type="button"
            onPointerDown={(e) => navDown('center', e)}
            className="absolute inset-0.5 cursor-grab active:cursor-grabbing touch-none z-0"
            aria-label="Сдвинуть окно"
          />
          <button
            type="button"
            onPointerDown={(e) => navDown('left', e)}
            className="absolute left-0 top-0 bottom-0 w-4 -translate-x-1/2 cursor-ew-resize touch-none z-10"
            aria-label="Расширить окно влево"
          >
            <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-1.5 h-7 rounded-full bg-purple-600" />
          </button>
          <button
            type="button"
            onPointerDown={(e) => navDown('right', e)}
            className="absolute right-0 top-0 bottom-0 w-4 translate-x-1/2 cursor-ew-resize touch-none z-10"
            aria-label="Расширить окно вправо"
          >
            <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-1.5 h-7 rounded-full bg-purple-600" />
          </button>
        </div>
      </div>
      <p className="text-[9px] text-gray-400 dark:text-gray-500 text-center mt-1">
        тяните полотно, щипок или колесо — масштаб · ползунки ниже — окно истории
      </p>
    </div>
  );

  return (
    <div className="px-4 pt-3 pb-6 flex flex-col gap-4 w-full overflow-x-hidden">
      {/* Заголовок */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-extrabold text-gray-900 dark:text-white tracking-tight">
            График расходов
          </h1>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
            Биржевой вид трат: импульсы, пробой планки и сводка по дням
          </p>
        </div>
        <div className="w-10 h-10 rounded-2xl bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 flex items-center justify-center border border-purple-100 dark:border-purple-900/50">
          <BarChart3 size={19} />
        </div>
      </div>

      {!hasAnyData ? (
        <div className="bg-white dark:bg-[#161b26] rounded-3xl p-6 border border-purple-100/60 dark:border-purple-500/20 text-center shadow-sm">
          <div className="w-12 h-12 rounded-2xl bg-purple-50 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 flex items-center justify-center mx-auto mb-2">
            <BarChart3 size={22} />
          </div>
          <p className="text-xs font-bold text-gray-900 dark:text-white">Пока нет трат</p>
          <p className="text-[11px] text-gray-400 max-w-[260px] mx-auto mt-1">
            Добавьте чеки или включите демо-режим — график построится по дням и месяцам
          </p>
        </div>
      ) : (
        <>
          {/* Управление */}
          <div className="bg-white dark:bg-[#161b26] rounded-3xl p-3 shadow-sm border border-purple-100/60 dark:border-purple-500/20 flex flex-col gap-2.5">
            <div className="grid grid-cols-5 gap-1 bg-gray-100/90 dark:bg-[#1a202c] p-1 rounded-2xl border border-gray-200/60 dark:border-gray-800">
              {PRESETS.map((p) => {
                const isSelected = preset === p.key;
                return (
                  <button
                    key={p.key}
                    onClick={() => applyPreset(p)}
                    className={`py-1.5 rounded-xl text-[11px] font-bold transition-all ${
                      isSelected
                        ? 'bg-white dark:bg-[#252d3d] text-purple-700 dark:text-purple-300 shadow-xs'
                        : 'text-gray-500 hover:text-gray-900 dark:text-gray-400'
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                onClick={() => shiftWindow(-1)}
                className="w-8 h-8 rounded-xl bg-gray-100 dark:bg-[#1a202c] border border-gray-200 dark:border-gray-700 flex items-center justify-center text-gray-500 dark:text-gray-300 hover:text-purple-600 active:scale-95 transition-all flex-shrink-0"
                title="Раньше"
              >
                <ChevronLeft size={16} />
              </button>
              <span className="flex-1 min-w-0 text-center text-[11.5px] font-black text-gray-900 dark:text-white truncate">
                {title}
              </span>
              <button
                onClick={() => shiftWindow(1)}
                className="w-8 h-8 rounded-xl bg-gray-100 dark:bg-[#1a202c] border border-gray-200 dark:border-gray-700 flex items-center justify-center text-gray-500 dark:text-gray-300 hover:text-purple-600 active:scale-95 transition-all flex-shrink-0"
                title="Позже"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>

          {/* Сводка */}
          <div className="grid grid-cols-3 gap-2">
            <div className="p-2.5 rounded-2xl bg-white dark:bg-[#161b26] border border-purple-100/60 dark:border-purple-500/20 shadow-sm">
              <p className="text-[9px] text-gray-400 font-medium flex items-center gap-0.5">
                <Wallet size={10} /> Расходы
              </p>
              <p className="text-[13px] font-black text-gray-900 dark:text-white truncate mt-0.5">
                {money(totalSpent)}
              </p>
            </div>
            <div className="p-2.5 rounded-2xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-100 dark:border-amber-900/40">
              <p className="text-[9px] text-amber-600 dark:text-amber-400 font-medium">Импульсы</p>
              <p className="text-[13px] font-black text-gray-900 dark:text-white truncate mt-0.5">
                {money(impulseSpent)}
                <span className="text-[9px] font-bold text-amber-500 ml-1">{Math.round(impulseRatio * 100)}%</span>
              </p>
            </div>
            <div
              className={`p-2.5 rounded-2xl border shadow-sm ${
                overLimit
                  ? 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-100 dark:border-rose-900/40'
                  : 'bg-white dark:bg-[#161b26] border-purple-100/60 dark:border-purple-500/20'
              }`}
            >
              <p className={`text-[9px] font-medium ${overLimit ? 'text-rose-600 dark:text-rose-400' : 'text-gray-400'}`}>
                {overLimit ? 'Перерасход' : 'Планка'}
              </p>
              <p
                className={`text-[13px] font-black truncate mt-0.5 ${
                  overLimit ? 'text-rose-600 dark:text-rose-400' : 'text-gray-900 dark:text-white'
                }`}
              >
                {money(periodLimit)}
              </p>
            </div>
          </div>

          {!rangeHasData && (
            <div className="p-2.5 rounded-2xl bg-gray-50 dark:bg-[#1a202c]/60 border border-gray-200 dark:border-gray-800 text-[11px] text-gray-500 dark:text-gray-400 text-center">
              В выбранном окне трат нет — сдвиньте окно по мини-карте или колесом/щипком
            </div>
          )}

          {/* График */}
          <div className="bg-white dark:bg-[#161b26] rounded-3xl p-3 shadow-sm border border-purple-100/60 dark:border-purple-500/20">
            <div className="flex items-center justify-between mb-2 px-1">
              <div className="flex items-center bg-gray-100/90 dark:bg-[#1a202c] p-0.5 rounded-xl border border-gray-200/60 dark:border-gray-800">
                <button
                  onClick={() => setMode('bars')}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all ${
                    mode === 'bars'
                      ? 'bg-white dark:bg-[#252d3d] text-purple-700 dark:text-purple-300 shadow-xs'
                      : 'text-gray-500 hover:text-gray-900 dark:text-gray-400'
                  }`}
                >
                  <BarChart3 size={12} />
                  <span>Столбцы</span>
                </button>
                <button
                  onClick={() => setMode('cumulative')}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all ${
                    mode === 'cumulative'
                      ? 'bg-white dark:bg-[#252d3d] text-purple-700 dark:text-purple-300 shadow-xs'
                      : 'text-gray-500 hover:text-gray-900 dark:text-gray-400'
                  }`}
                >
                  <TrendingUp size={12} />
                  <span>Кривая</span>
                </button>
              </div>
              {mode === 'bars' ? (
                <span className="text-[9px] font-bold text-gray-400 flex items-center gap-1">
                  <span
                    className="inline-block w-4 h-1.5 rounded-full"
                    style={{ background: 'linear-gradient(90deg,#10b981,#f59e0b,#ef4444)' }}
                  />
                  доля импульсов
                </span>
              ) : (
                <span className="text-[9px] font-bold text-purple-500 dark:text-purple-400">накопительно vs планка</span>
              )}
            </div>

            {renderChart()}
            {renderNavigator()}

            {/* Карточка выбранного дня */}
            {active && (
              <div className="mt-2 p-3 rounded-2xl bg-gray-50/80 dark:bg-[#1a202c]/60 border border-gray-100 dark:border-gray-800">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-black text-gray-900 dark:text-white truncate">{dayFullLabel(active)}</p>
                  <span className="text-[12px] font-black text-purple-700 dark:text-purple-300 whitespace-nowrap">
                    {money(active.total)}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 mt-1.5">
                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
                    База {money(active.essential)}
                  </span>
                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300">
                    Импульс {money(active.impulse)}
                  </span>
                </div>

                {active.expenses.length > 0 ? (
                  <div className="mt-2.5 pt-2 border-t border-gray-100 dark:border-gray-800 space-y-1.5">
                    {active.expenses
                      .slice()
                      .sort((a, b) => b.date.localeCompare(a.date))
                      .slice(0, 4)
                      .map((exp) => (
                        <div key={exp.id} className="flex items-center gap-2">
                          <div className="w-6 h-6 rounded-lg bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-400 flex items-center justify-center flex-shrink-0">
                            <Receipt size={12} />
                          </div>
                          <span className="flex-1 min-w-0 text-[11px] font-semibold text-gray-700 dark:text-gray-200 truncate">
                            {exp.merchant}
                          </span>
                          <span className="text-[11px] font-bold text-gray-900 dark:text-white whitespace-nowrap">
                            {money(exp.total)}
                          </span>
                        </div>
                      ))}
                    {active.expenses.length > 4 && (
                      <p className="text-[10px] text-gray-400 text-center pt-0.5">… и ещё {active.expenses.length - 4}</p>
                    )}
                  </div>
                ) : (
                  <p className="mt-2 pt-2 border-t border-gray-100 dark:border-gray-800 text-[10.5px] text-gray-400">
                    В этот день чеков не было
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Запас под фиксированное нижнее меню (реальная высота, не только padding). */}
          <div className="h-24" aria-hidden="true" />
        </>
      )}
    </div>
  );
};

export default ChartPage;
