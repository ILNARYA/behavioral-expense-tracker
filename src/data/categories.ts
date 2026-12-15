import type { ComponentType } from 'react';
import {
  ShoppingCart, Home, Bus, Package, Cookie, Pizza, Candy, Gem, Coffee, Wine, HelpCircle,
} from 'lucide-react';
import type { ExpenseCategory, ExpenseCategoryType } from '../types/finance';

export type CategoryIcon = ComponentType<{ size?: number; className?: string; strokeWidth?: number }>;

export const DEFAULT_TOTAL_MONTHLY_LIMIT = 60000;

export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  // — Базовые —
  { id: 'groceries', label: 'Продукты', type: 'essential', color: '#10b981', defaultLimit: 25000, keywords: ['молоко', 'хлеб', 'сыр', 'мясо', 'курица', 'овощи', 'фрукты', 'яйца', 'крупа', 'мука', 'масло', 'продукты', 'бакалея', 'супермаркет', 'пятёрочка', 'магнит', 'перекрёсток', 'ашан', 'кефир', 'творог', 'сметана', 'гречка', 'рис', 'макароны', 'рыба', 'хлебобулочн', 'grocery', 'milk', 'bread'] },
  { id: 'utilities', label: 'ЖКХ и связь', type: 'essential', color: '#3b82f6', defaultLimit: 8000, keywords: ['жкх', 'квартплата', 'коммуналь', 'электричество', 'электроэнергия', 'газ', 'вода', 'отопление', 'водоснабжение', 'интернет', 'сотовая связь', 'связь', 'тариф', 'квитанция', 'utility'] },
  { id: 'transport', label: 'Транспорт', type: 'essential', color: '#6366f1', defaultLimit: 5000, keywords: ['метро', 'автобус', 'трамвай', 'троллейбус', 'такси', 'бензин', 'азс', 'заправка', 'топливо', 'проезд', 'транспорт', 'парковка', 'каршеринг', 'яндекс го', 'uber', 'transport', 'fuel'] },
  { id: 'household', label: 'Дом и быт', type: 'essential', color: '#14b8a6', defaultLimit: 5000, keywords: ['бытовая химия', 'порошок', 'стиральный', 'чистящ', 'губка', 'салфетки', 'туалетная бумага', 'посуда', 'мыло', 'шампунь', 'зубная', 'батарейки', 'лампочка', 'household'] },
  // — Импульсивные / зоны внимания —
  { id: 'junkfood', label: 'Вредная еда', type: 'impulse', color: '#f59e0b', defaultLimit: 3000, keywords: ['чипсы', 'сухарики', 'газировка', 'кола', 'пепси', 'шоколад', 'конфеты', 'сладкое', 'мороженое', 'торт', 'пирожное', 'вредная', 'junk', 'soda', 'chips'] },
  { id: 'fastfood', label: 'Фастфуд', type: 'impulse', color: '#f97316', defaultLimit: 3000, keywords: ['бургер', 'картофель фри', 'картошка фри', 'пицца', 'шаурма', 'шаверма', 'фастфуд', 'наггетсы', 'kfc', 'макдоналдс', 'бургер кинг', 'додо', 'вкусно и точка', 'ростерс', 'fastfood', 'burger', 'pizza'] },
  { id: 'snacks', label: 'Снеки и перекусы', type: 'impulse', color: '#eab308', defaultLimit: 2000, keywords: ['орешки', 'батончик', 'печенье', 'попкорн', 'крекер', 'сушка', 'пряник', 'вафли', 'козинак', 'снэк', 'перекус', 'snack', 'cookie'] },
  { id: 'trinkets', label: 'Безделушки', type: 'impulse', color: '#ec4899', defaultLimit: 2000, keywords: ['сувенир', 'игрушка', 'гаджет', 'аксессуар', 'безделушка', 'декор', 'магнитик', 'брелок', 'чехол', 'статуэтка', 'фигурка', 'trinket', 'toy', 'souvenir'] },
  { id: 'coffee', label: 'Кофе на вынос', type: 'impulse', color: '#a16207', defaultLimit: 1500, keywords: ['кофе', 'капучино', 'латте', 'американо', 'эспрессо', 'раф', 'кофейня', 'cappuccino', 'coffee', 'latte'] },
  { id: 'alcohol', label: 'Алкоголь', type: 'impulse', color: '#ef4444', defaultLimit: 1500, keywords: ['алкоголь', 'пиво', 'вино', 'водка', 'коньяк', 'виски', 'шампанское', 'сидр', 'пивной', 'alcohol', 'beer', 'wine', 'vodka'] },
  // — Fallback —
  { id: 'other', label: 'Прочее', type: 'essential', color: '#94a3b8', defaultLimit: 0, keywords: [] },
];

export const CATEGORY_BY_ID: Record<string, ExpenseCategory> = Object.fromEntries(
  EXPENSE_CATEGORIES.map((c) => [c.id, c] as const),
);

export const CATEGORY_ICONS: Record<string, CategoryIcon> = {
  groceries: ShoppingCart,
  utilities: Home,
  transport: Bus,
  household: Package,
  junkfood: Cookie,
  fastfood: Pizza,
  snacks: Candy,
  trinkets: Gem,
  coffee: Coffee,
  alcohol: Wine,
  other: HelpCircle,
};

export const ESSENTIAL_CATEGORIES: ExpenseCategory[] = EXPENSE_CATEGORIES.filter((c) => c.type === 'essential');
export const IMPULSE_CATEGORIES: ExpenseCategory[] = EXPENSE_CATEGORIES.filter((c) => c.type === 'impulse');

export function getCategory(id: string): ExpenseCategory {
  return CATEGORY_BY_ID[id] ?? CATEGORY_BY_ID['other'];
}

export function getCategoryIcon(id: string): CategoryIcon {
  return CATEGORY_ICONS[id] ?? HelpCircle;
}

/** Автоопределение категории по названию позиции (для Vision и ручного ввода). */
export function guessCategoryId(name: string): string {
  const text = (name || '').toLowerCase();
  for (const c of EXPENSE_CATEGORIES) {
    if (c.id === 'other') continue;
    if (c.keywords.some((k) => text.includes(k.toLowerCase()))) return c.id;
  }
  return 'other';
}

export function categoryTypeLabel(type: ExpenseCategoryType): string {
  return type === 'essential' ? 'Базовые' : 'Импульсивные';
}
