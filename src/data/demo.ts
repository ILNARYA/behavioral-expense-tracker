import type { Biomarker, HealthScore, Expense, Doctor, AnalysisResult, HealthTrend, MonthData } from '../types';
import type {
  Expense as FinanceExpense, ExpenseSource, MonthlyBudget, ReceiptItem, WishlistItem,
} from '../types/finance';
import { EXPENSE_CATEGORIES } from './categories';

export const monthsData: MonthData[] = [
  {
    id: 'nov2026',
    label: 'Ноябрь 2026',
    notes: 'Контроль липидов и маркеров воспаления после терапии',
    score: {
      metabolism: 76,    // Холестерин повышен
      sleepRecovery: 88, // Витамин D3 нормализуется (38 нг/мл)
      immune: 70,        // Лейкоциты и СОЭ на верхней границе
      kidney: 96,        // eGFR и креатинин отличные
      liver: 92,         // АЛТ, АСТ в норме
      blood: 95,         // Гемоглобин 145 г/л
      overall: 88.2,
    },
    biomarkers: [
      {
        id: 'nb1',
        name: 'eGFR (СКФ)',
        category: 'kidney',
        value: 4.2,
        unit: 'mL/min',
        refMin: 3.5,
        refMax: 5.0,
        date: '05.11.2026',
        status: 'in-range',
        clinicalNote: 'Фильтрационная функция почек сохранена на высоком уровне',
      },
      {
        id: 'nb2',
        name: 'Креатинин сыворотки',
        category: 'kidney',
        value: 0.64,
        unit: 'mg/dL',
        refMin: 0.7,
        refMax: 1.3,
        date: '05.11.2026',
        status: 'below',
        clinicalNote: 'Незначительное снижение, клинически не опасно (диета/мышечная масса)',
      },
      {
        id: 'nb3',
        name: 'Глюкоза натощак',
        category: 'metabolism',
        value: 5.1,
        unit: 'ммоль/л',
        refMin: 3.9,
        refMax: 5.8,
        date: '05.11.2026',
        status: 'in-range',
        clinicalNote: 'Углеводный обмен стабилен, риск инсулинорезистентности низкий',
      },
      {
        id: 'nb4',
        name: 'Холестерин общий',
        category: 'metabolism',
        value: 6.8,
        unit: 'ммоль/л',
        refMin: 3.6,
        refMax: 5.2,
        date: '05.11.2026',
        status: 'above',
        clinicalNote: 'Гиперхолестеринемия — показана консультация кардиолога и диета',
      },
      {
        id: 'nb5',
        name: 'Витамин D3 (25-OH)',
        category: 'sleepRecovery',
        value: 38,
        unit: 'нг/мл',
        refMin: 30,
        refMax: 80,
        date: '05.11.2026',
        status: 'in-range',
        clinicalNote: 'Целевой уровень достигнут; способствует нормализации фаз сна',
      },
      {
        id: 'nb6',
        name: 'Ферритин (депо железа)',
        category: 'sleepRecovery',
        value: 65,
        unit: 'мкг/л',
        refMin: 30,
        refMax: 200,
        date: '05.11.2026',
        status: 'in-range',
        clinicalNote: 'Достаточный уровень для синтеза дофамина и глубокого сна',
      },
      {
        id: 'nb7',
        name: 'Лейкоциты (WBC)',
        category: 'immune',
        value: 11.2,
        unit: '×10⁹/л',
        refMin: 4.0,
        refMax: 9.0,
        date: '05.11.2026',
        status: 'above',
        clinicalNote: 'Умеренный лейкоцитоз, признак перенесенного ОРВИ',
      },
      {
        id: 'nb8',
        name: 'СОЭ (по Вестергрену)',
        category: 'immune',
        value: 18,
        unit: 'мм/ч',
        refMin: 2,
        refMax: 15,
        date: '05.11.2026',
        status: 'above',
        clinicalNote: 'Остаточная воспалительная реакция',
      },
    ],
    expenses: [
      { id: 'e1', category: 'doctor', title: 'Приём терапевта', amount: 3500, date: '2026-11-03', doctor: 'Иванова А.С.', specialty: 'Терапевт', memberId: 'member_head', memberName: 'Алексей' },
      { id: 'e2', category: 'analysis', title: 'Общий анализ крови + СОЭ', amount: 2800, date: '2026-11-05', doctor: 'Инвитро', memberId: 'member_head', memberName: 'Алексей' },
      { id: 'e3', category: 'analysis', title: 'Липидный профиль и глюкоза', amount: 3200, date: '2026-11-06', doctor: 'Инвитро', memberId: 'member_spouse', memberName: 'Елена' },
      { id: 'e4', category: 'doctor', title: 'Приём кардиолога', amount: 5000, date: '2026-11-08', doctor: 'Петров М.В.', specialty: 'Кардиолог', memberId: 'member_head', memberName: 'Алексей' },
      { id: 'e5', category: 'medicine', title: 'Омега-3 и витаминные комплексы', amount: 3050, date: '2026-11-09', memberId: 'member_spouse', memberName: 'Елена' },
      { id: 'e6', category: 'procedure', title: 'МРТ головного мозга', amount: 8500, date: '2026-11-12', doctor: 'Клиника «Медси»', memberId: 'member_spouse', memberName: 'Елена' },
      { id: 'e7', category: 'doctor', title: 'Приём стоматолога', amount: 7000, date: '2026-11-14', doctor: 'Сидорова Е.К.', specialty: 'Стоматолог', memberId: 'member_spouse', memberName: 'Елена' },
    ],
  },
  {
    id: 'oct2026',
    label: 'Октябрь 2026',
    notes: 'Плановый биохимический скрининг печени и почек',
    score: {
      metabolism: 70,
      sleepRecovery: 79,
      immune: 89,
      kidney: 94,
      liver: 82,
      blood: 92,
      overall: 84.6,
    },
    biomarkers: [
      { id: 'ob1', name: 'eGFR (СКФ)', category: 'kidney', value: 4.1, unit: 'mL/min', refMin: 3.5, refMax: 5.0, date: '12.10.2026', status: 'in-range' },
      { id: 'ob2', name: 'Креатинин', category: 'kidney', value: 0.72, unit: 'mg/dL', refMin: 0.7, refMax: 1.3, date: '12.10.2026', status: 'in-range' },
      { id: 'ob3', name: 'Глюкоза', category: 'metabolism', value: 5.4, unit: 'ммоль/л', refMin: 3.9, refMax: 5.8, date: '12.10.2026', status: 'in-range' },
      { id: 'ob4', name: 'Холестерин общий', category: 'metabolism', value: 7.1, unit: 'ммоль/л', refMin: 3.6, refMax: 5.2, date: '12.10.2026', status: 'above' },
      { id: 'ob5', name: 'Витамин D3', category: 'sleepRecovery', value: 29, unit: 'нг/мл', refMin: 30, refMax: 80, date: '12.10.2026', status: 'below' },
      { id: 'ob6', name: 'АЛТ (фермент печени)', category: 'liver', value: 42, unit: 'Ед/л', refMin: 10, refMax: 40, date: '12.10.2026', status: 'above' },
    ],
    expenses: [
      { id: 'oe1', category: 'doctor', title: 'Приём гастроэнтеролога', amount: 4500, date: '2026-10-10', doctor: 'Васильев П.Н.', specialty: 'Гастроэнтеролог', memberId: 'member_head', memberName: 'Алексей' },
      { id: 'oe2', category: 'analysis', title: 'Биохимия расширенная (18 пок.)', amount: 4200, date: '2026-10-12', doctor: 'Гемотест', memberId: 'member_head', memberName: 'Алексей' },
      { id: 'oe3', category: 'medicine', title: 'Гепатопротекторы (Урсосан)', amount: 2800, date: '2026-10-14', memberId: 'member_spouse', memberName: 'Елена' },
      { id: 'oe4', category: 'doctor', title: 'Приём терапевта', amount: 3500, date: '2026-10-20', doctor: 'Иванова А.С.', specialty: 'Терапевт', memberId: 'member_head', memberName: 'Алексей' },
      { id: 'oe5', category: 'procedure', title: 'УЗИ брюшной полости', amount: 3800, date: '2026-10-22', doctor: 'Клиника «Медси»', memberId: 'member_spouse', memberName: 'Елена' },
      { id: 'oe6', category: 'medicine', title: 'Витамин D3 водный раствор', amount: 950, date: '2026-10-24', memberId: 'member_spouse', memberName: 'Елена' },
      { id: 'oe7', category: 'doctor', title: 'Приём невролога', amount: 4450, date: '2026-10-25', doctor: 'Козлов Д.А.', specialty: 'Невролог', memberId: 'member_head', memberName: 'Алексей' },
    ],
  },
  {
    id: 'sep2026',
    label: 'Сентябрь 2026',
    notes: 'Скрининг утомляемости и качества сна',
    score: {
      metabolism: 82,
      sleepRecovery: 68,
      immune: 88,
      kidney: 92,
      liver: 89,
      blood: 74,
      overall: 81.9,
    },
    biomarkers: [
      { id: 'sb1', name: 'Витамин D3 (25-OH)', category: 'sleepRecovery', value: 19, unit: 'нг/мл', refMin: 30, refMax: 80, date: '18.09.2026', status: 'below', clinicalNote: 'Выраженный дефицит, ассоциированный с нарушением фаз сна' },
      { id: 'sb2', name: 'Ферритин', category: 'sleepRecovery', value: 22, unit: 'мкг/л', refMin: 30, refMax: 200, date: '18.09.2026', status: 'below', clinicalNote: 'Латентный дефицит железа' },
      { id: 'sb3', name: 'Гемоглобин', category: 'blood', value: 128, unit: 'г/л', refMin: 130, refMax: 160, date: '18.09.2026', status: 'below' },
      { id: 'sb4', name: 'Глюкоза', category: 'metabolism', value: 4.9, unit: 'ммоль/л', refMin: 3.9, refMax: 5.8, date: '18.09.2026', status: 'in-range' },
      { id: 'sb5', name: 'eGFR', category: 'kidney', value: 4.2, unit: 'mL/min', refMin: 3.5, refMax: 5.0, date: '18.09.2026', status: 'in-range' },
    ],
    expenses: [
      { id: 'se1', category: 'analysis', title: 'Комплекс «Энергия и сон»', amount: 5600, date: '2026-09-18', doctor: 'Инвитро', memberId: 'member_head', memberName: 'Алексей' },
      { id: 'se2', category: 'doctor', title: 'Приём терапевта', amount: 3500, date: '2026-09-20', doctor: 'Иванова А.С.', memberId: 'member_spouse', memberName: 'Елена' },
      { id: 'se3', category: 'medicine', title: 'Препараты железа + Вит D 5000ME', amount: 3400, date: '2026-09-22', memberId: 'member_spouse', memberName: 'Елена' },
      { id: 'se4', category: 'procedure', title: 'ЭКГ с расшифровкой', amount: 2000, date: '2026-09-25', doctor: 'Инвитро', memberId: 'member_head', memberName: 'Алексей' },
      { id: 'se5', category: 'doctor', title: 'Приём сомнологический', amount: 4000, date: '2026-09-28', doctor: 'Козлов Д.А.', memberId: 'member_head', memberName: 'Алексей' },
    ],
  },
];

export const demoBiomarkers: Biomarker[] = monthsData[0].biomarkers;
export const demoHealthScore: HealthScore = monthsData[0].score;
export const demoExpenses: Expense[] = monthsData[0].expenses;

export const demoDoctors: Doctor[] = [
  {
    id: '1',
    name: 'Иванова А.С.',
    specialty: 'Терапевт',
    totalSpent: 10500,
    visits: 3,
    lastVisit: '2026-11-03',
    avatar: '👩‍⚕️',
  },
  {
    id: '2',
    name: 'Петров М.В.',
    specialty: 'Кардиолог',
    totalSpent: 15000,
    visits: 3,
    lastVisit: '2026-11-08',
    avatar: '👨‍⚕️',
  },
  {
    id: '3',
    name: 'Сидорова Е.К.',
    specialty: 'Стоматолог',
    totalSpent: 21000,
    visits: 3,
    lastVisit: '2026-11-14',
    avatar: '👩‍⚕️',
  },
  {
    id: '4',
    name: 'Козлов Д.А.',
    specialty: 'Невролог / Сомнолог',
    totalSpent: 8450,
    visits: 2,
    lastVisit: '2026-10-25',
    avatar: '👨‍⚕️',
  },
];

export const demoHealthTrend: HealthTrend[] = [
  { date: 'Июн', score: 79.4 },
  { date: 'Июл', score: 81.1 },
  { date: 'Авг', score: 80.5 },
  { date: 'Сен', score: 81.9 },
  { date: 'Окт', score: 84.6 },
  { date: 'Ноя', score: 88.2 },
];

export const demoAnalysisResult: AnalysisResult = {
  id: '1',
  fileName: 'Анализ_крови_05.11.2026.pdf',
  date: '2026-11-05',
  biomarkers: demoBiomarkers,
  summary: 'Выявлены отклонения в 3 из 8 показателей: лейкоцитоз и СОЭ указывают на перенесенный воспалительный процесс, холестерин выше нормы. Маркеры сна и детоксикации (Вит D3, ферритин) в стабильной норме.',
  recommendations: [
    'Консультация терапевта по контролю динамики воспалительных маркеров',
    'Развернутый липидный профиль (ЛПВП, ЛПНП, триглицериды)',
    'Поддержание приема профилактической дозы Витамина D3 (2000 МЕ)',
    'Средиземноморская диета для оптимизации холестерина',
  ],
};

export const categoryLabels: Record<string, string> = {
  doctor: 'Приём врача',
  analysis: 'Анализы',
  medicine: 'Лекарства',
  procedure: 'Процедуры',
};

export const categoryColors: Record<string, string> = {
  doctor: '#7c3aed',
  analysis: '#3b82f6',
  medicine: '#10b981',
  procedure: '#f59e0b',
};

export const allDemoExpenses: Expense[] = monthsData.flatMap((m) => m.expenses);

// === ФИНАНСОВЫЙ ДЕМО-НАБОР: чеки с позициями, привязанные к текущему месяцу ===

interface DemoItemSeed {
  name: string;
  price: number;
  categoryId: string;
  qty?: number;
}

interface DemoReceiptSeed {
  merchant: string;
  day: number;
  source: ExpenseSource;
  items: DemoItemSeed[];
}

const it = (name: string, price: number, categoryId: string, qty = 1): DemoItemSeed => ({
  name, price, categoryId, qty,
});

const DEMO_TOTAL_LIMIT = 52000;

const DEMO_CATEGORY_LIMITS: Record<string, number> = {
  groceries: 22000,
  utilities: 8000,
  transport: 5000,
  household: 5000,
  junkfood: 2000,
  fastfood: 2500,
  snacks: 1500,
  trinkets: 2000,
  coffee: 1500,
  alcohol: 1500,
  other: 0,
};

const currentMonthSeeds: DemoReceiptSeed[] = [
  {
    merchant: 'Пятёрочка', day: 1, source: 'vision',
    items: [
      it('Молоко 2,5% 1 л', 92, 'groceries'),
      it('Хлеб «Бородинский»', 68, 'groceries'),
      it('Куриная грудка', 389, 'groceries'),
      it('Сыр «Российский» 300 г', 459, 'groceries'),
      it('Овощи (огурцы, помидоры)', 312, 'groceries'),
      it('Яйца С1, 10 шт', 149, 'groceries'),
    ],
  },
  {
    merchant: 'ЖКХ и связь', day: 2, source: 'manual',
    items: [
      it('Квитанция ЖКХ за месяц', 6480, 'utilities'),
      it('Домашний интернет 300 Мбит', 890, 'utilities'),
    ],
  },
  {
    merchant: 'Магнит', day: 3, source: 'vision',
    items: [
      it('Гречка 900 г', 89, 'groceries'),
      it('Рис 1 кг', 119, 'groceries'),
      it('Макароны', 98, 'groceries'),
      it('Масло растительное', 159, 'groceries'),
      it('Творог 5%', 189, 'groceries'),
    ],
  },
  {
    merchant: 'Вкусно и точка', day: 4, source: 'vision',
    items: [
      it('Чизбургер', 189, 'fastfood'),
      it('Картофель фри', 149, 'fastfood'),
      it('Кола 0,5 л', 129, 'fastfood'),
    ],
  },
  {
    merchant: 'Пятёрочка', day: 5, source: 'vision',
    items: [
      it('Чипсы Lays', 219, 'junkfood'),
      it('Газировка 1,5 л', 189, 'junkfood'),
      it('Шоколад «Алёнка»', 159, 'junkfood'),
      it('Сухарики', 89, 'junkfood'),
      it('Мороженое', 259, 'junkfood'),
      it('Конфеты «Коркунов»', 249, 'junkfood'),
      it('Батончик Snickers', 89, 'snacks'),
    ],
  },
  {
    merchant: 'Лента', day: 6, source: 'vision',
    items: [
      it('Говядина 1 кг', 1240, 'groceries'),
      it('Лосось 500 г', 980, 'groceries'),
      it('Овощи и зелень', 760, 'groceries'),
      it('Фрукты', 890, 'groceries'),
      it('Молоко 2 шт', 184, 'groceries'),
      it('Хлеб 2 шт', 136, 'groceries'),
      it('Яйца 2 уп.', 298, 'groceries'),
      it('Сыр 2 уп.', 918, 'groceries'),
      it('Крупы и макароны', 450, 'groceries'),
    ],
  },
  {
    merchant: 'Ozon', day: 7, source: 'manual',
    items: [
      it('Чехол для телефона', 890, 'trinkets'),
      it('Брелок для ключей', 349, 'trinkets'),
    ],
  },
  {
    merchant: 'Перекрёсток', day: 8, source: 'vision',
    items: [
      it('Мясо (говядина)', 890, 'groceries'),
      it('Рыба (лосось)', 1290, 'groceries'),
      it('Фрукты', 640, 'groceries'),
      it('Кефир', 119, 'groceries'),
      it('Сметана', 159, 'groceries'),
      it('Сыр', 459, 'groceries'),
    ],
  },
  {
    merchant: 'Кофейня «Шоколадница»', day: 8, source: 'manual',
    items: [
      it('Капучино 0,3 л', 289, 'coffee'),
      it('Круассан с миндалём', 219, 'snacks'),
    ],
  },
  {
    merchant: 'Ашан', day: 9, source: 'vision',
    items: [
      it('Стиральный порошок', 799, 'household'),
      it('Средство для посуды', 389, 'household'),
      it('Туалетная бумага, 12 рул.', 469, 'household'),
      it('Губки и салфетки', 129, 'household'),
    ],
  },
  {
    merchant: 'Магнит', day: 9, source: 'vision',
    items: [
      it('Печенье Oreo', 169, 'snacks'),
      it('Мороженое', 219, 'junkfood'),
      it('Сухарики', 79, 'junkfood'),
      it('Орешки', 159, 'snacks'),
      it('Пряники', 119, 'snacks'),
    ],
  },
  {
    merchant: 'Метро / Такси', day: 9, source: 'manual',
    items: [
      it('Пополнение «Тройки»', 500, 'transport'),
      it('Такси Яндекс Go', 490, 'transport'),
      it('Парковка', 150, 'transport'),
    ],
  },
  {
    merchant: 'KFC', day: 10, source: 'vision',
    items: [
      it('Комбо Шефбургер', 699, 'fastfood'),
      it('Крылышки 6 шт', 399, 'fastfood'),
    ],
  },
  {
    merchant: 'Пятёрочка', day: 10, source: 'vision',
    items: [
      it('Овощи', 389, 'groceries'),
      it('Курица', 420, 'groceries'),
      it('Молоко', 92, 'groceries'),
      it('Хлеб', 68, 'groceries'),
      it('Чипсы', 219, 'junkfood'),
      it('Газировка', 129, 'junkfood'),
    ],
  },
  {
    merchant: 'Винный магазин', day: 10, source: 'manual',
    items: [
      it('Вино красное', 890, 'alcohol'),
      it('Пиво крафтовое', 249, 'alcohol'),
    ],
  },
  {
    merchant: 'Додо Пицца', day: 6, source: 'vision',
    items: [
      it('Пицца Пепперони 30 см', 899, 'fastfood'),
      it('Комбо с напитком', 349, 'fastfood'),
    ],
  },
];

const previousMonthSeeds: DemoReceiptSeed[] = [
  {
    merchant: 'Лента', day: 3, source: 'vision',
    items: [
      it('Говядина 2 кг', 2480, 'groceries'),
      it('Лосось 1 кг', 1960, 'groceries'),
      it('Овощи и зелень', 1120, 'groceries'),
      it('Фрукты', 1340, 'groceries'),
      it('Молочные продукты', 1550, 'groceries'),
    ],
  },
  {
    merchant: 'Перекрёсток', day: 7, source: 'vision',
    items: [
      it('Курица', 1290, 'groceries'),
      it('Сыр', 1380, 'groceries'),
      it('Хлеб и выпечка', 640, 'groceries'),
      it('Крупы', 890, 'groceries'),
      it('Яйца', 598, 'groceries'),
      it('Масло', 502, 'groceries'),
    ],
  },
  {
    merchant: 'Пятёрочка', day: 12, source: 'vision',
    items: [
      it('Молоко', 368, 'groceries'),
      it('Творог', 378, 'groceries'),
      it('Овощи', 980, 'groceries'),
      it('Фрукты', 1240, 'groceries'),
      it('Мясо', 1234, 'groceries'),
    ],
  },
  {
    merchant: 'Ашан', day: 9, source: 'vision',
    items: [
      it('Стиральный порошок', 799, 'household'),
      it('Средства для уборки', 1240, 'household'),
      it('Бумага и салфетки', 938, 'household'),
      it('Посуда', 1623, 'household'),
    ],
  },
  {
    merchant: 'ЖКХ и связь', day: 5, source: 'manual',
    items: [
      it('Квитанция ЖКХ', 6950, 'utilities'),
      it('Домашний интернет', 950, 'utilities'),
    ],
  },
  {
    merchant: 'Транспорт', day: 14, source: 'manual',
    items: [
      it('Проездной на месяц', 2600, 'transport'),
      it('Такси', 1600, 'transport'),
    ],
  },
  {
    merchant: 'Вкусно и точка', day: 16, source: 'vision',
    items: [
      it('Комбо обед', 1290, 'fastfood'),
      it('Комбо для двоих', 1910, 'fastfood'),
    ],
  },
  {
    merchant: 'Магнит', day: 18, source: 'vision',
    items: [
      it('Чипсы', 219, 'junkfood'),
      it('Газировка', 189, 'junkfood'),
      it('Шоколад', 159, 'junkfood'),
      it('Сухарики', 89, 'junkfood'),
      it('Мороженое', 259, 'junkfood'),
      it('Конфеты', 249, 'junkfood'),
      it('Торт', 690, 'junkfood'),
      it('Пирожное', 249, 'junkfood'),
    ],
  },
  {
    merchant: 'Пятёрочка', day: 21, source: 'vision',
    items: [
      it('Печенье', 189, 'snacks'),
      it('Орешки', 159, 'snacks'),
      it('Попкорн', 129, 'snacks'),
      it('Вафли', 139, 'snacks'),
      it('Пряники', 119, 'snacks'),
      it('Крекеры', 99, 'snacks'),
      it('Батончики, 3 шт', 267, 'snacks'),
      it('Набор орехов в подарок', 990, 'snacks'),
    ],
  },
  {
    merchant: 'Ozon', day: 23, source: 'manual',
    items: [
      it('Чехол для планшета', 1290, 'trinkets'),
      it('Настольная лампа-кольцо', 1310, 'trinkets'),
    ],
  },
  {
    merchant: 'Кофейня «Шоколадница»', day: 25, source: 'manual',
    items: [
      it('Капучино 0,3 л', 289, 'coffee', 3),
      it('Латте 0,4 л', 329, 'coffee', 2),
      it('Круассан', 175, 'snacks'),
    ],
  },
  {
    merchant: 'Винный магазин', day: 27, source: 'manual',
    items: [
      it('Вино красное', 1190, 'alcohol'),
      it('Виски', 610, 'alcohol'),
    ],
  },
];

/** Исторические данные на месяц -2 (чтобы таймфреймы 3М/6М были сразу наполнены). */
const twoMonthsAgoSeeds: DemoReceiptSeed[] = [
  {
    merchant: 'Пятёрочка', day: 2, source: 'vision',
    items: [
      it('Молоко', 276, 'groceries'),
      it('Хлеб', 136, 'groceries'),
      it('Курица', 610, 'groceries'),
      it('Овощи', 880, 'groceries'),
      it('Яйца', 298, 'groceries'),
    ],
  },
  {
    merchant: 'ЖКХ и связь', day: 5, source: 'manual',
    items: [
      it('Квитанция ЖКХ', 7120, 'utilities'),
      it('Интернет', 890, 'utilities'),
    ],
  },
  {
    merchant: 'Перекрёсток', day: 6, source: 'vision',
    items: [
      it('Мясо', 1140, 'groceries'),
      it('Рыба', 980, 'groceries'),
      it('Фрукты', 1240, 'groceries'),
      it('Молочные продукты', 920, 'groceries'),
    ],
  },
  {
    merchant: 'Ашан', day: 9, source: 'vision',
    items: [
      it('Порошок', 799, 'household'),
      it('Средство для посуды', 389, 'household'),
      it('Бумага', 469, 'household'),
    ],
  },
  {
    merchant: 'Вкусно и точка', day: 11, source: 'vision',
    items: [
      it('Комбо обед', 429, 'fastfood'),
      it('Наггетсы', 189, 'fastfood'),
    ],
  },
  {
    merchant: 'Метро / Такси', day: 14, source: 'manual',
    items: [
      it('Тройка', 500, 'transport'),
      it('Такси', 780, 'transport'),
    ],
  },
  {
    merchant: 'Магнит', day: 17, source: 'vision',
    items: [
      it('Чипсы', 219, 'junkfood'),
      it('Газировка', 189, 'junkfood'),
      it('Шоколад', 318, 'junkfood'),
    ],
  },
  {
    merchant: 'Кофейня «Шоколадница»', day: 19, source: 'manual',
    items: [
      it('Капучино', 289, 'coffee', 2),
      it('Круассан', 219, 'snacks'),
    ],
  },
  {
    merchant: 'Ozon', day: 22, source: 'manual',
    items: [
      it('Провод и адаптер', 1240, 'trinkets'),
      it('Органайзер', 690, 'trinkets'),
    ],
  },
  {
    merchant: 'Винный магазин', day: 25, source: 'manual',
    items: [
      it('Пиво', 498, 'alcohol'),
    ],
  },
];

/** Исторические данные на месяц -3. */
const threeMonthsAgoSeeds: DemoReceiptSeed[] = [
  {
    merchant: 'Лента', day: 3, source: 'vision',
    items: [
      it('Говядина', 1680, 'groceries'),
      it('Лосось', 1340, 'groceries'),
      it('Овощи и зелень', 920, 'groceries'),
      it('Крупы', 760, 'groceries'),
    ],
  },
  {
    merchant: 'ЖКХ и связь', day: 6, source: 'manual',
    items: [
      it('Квитанция ЖКХ', 6900, 'utilities'),
      it('Связь', 700, 'utilities'),
    ],
  },
  {
    merchant: 'Пятёрочка', day: 9, source: 'vision',
    items: [
      it('Молоко', 184, 'groceries'),
      it('Творог', 378, 'groceries'),
      it('Овощи', 540, 'groceries'),
      it('Хлеб', 136, 'groceries'),
    ],
  },
  {
    merchant: 'Перекрёсток', day: 13, source: 'vision',
    items: [
      it('Курица', 690, 'groceries'),
      it('Сыр', 918, 'groceries'),
      it('Фрукты', 1100, 'groceries'),
    ],
  },
  {
    merchant: 'KFC', day: 16, source: 'vision',
    items: [
      it('Комбо', 599, 'fastfood'),
      it('Крылышки', 399, 'fastfood'),
    ],
  },
  {
    merchant: 'Метро / Такси', day: 18, source: 'manual',
    items: [
      it('Проездной', 2600, 'transport'),
      it('Такси', 720, 'transport'),
    ],
  },
  {
    merchant: 'Магнит', day: 21, source: 'vision',
    items: [
      it('Печенье', 189, 'snacks'),
      it('Орешки', 159, 'snacks'),
      it('Мороженое', 219, 'junkfood'),
    ],
  },
  {
    merchant: 'Ozon', day: 24, source: 'manual',
    items: [
      it('Наушники', 1890, 'trinkets'),
    ],
  },
];

function monthKeyOf(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function shiftMonthKey(key: string, delta: number): string {
  const [y, m] = key.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return monthKeyOf(d);
}

function daysInMonthOf(key: string): number {
  const [y, m] = key.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}

function buildMonthlyExpenses(monthKey: string, seeds: DemoReceiptSeed[], maxDay: number): FinanceExpense[] {
  return seeds.map((seed, ri) => {
    const day = Math.min(Math.max(seed.day, 1), maxDay);
    const date = `${monthKey}-${String(day).padStart(2, '0')}`;
    const items: ReceiptItem[] = seed.items.map((row, ii) => ({
      id: `demo-item-${monthKey}-${ri + 1}-${ii + 1}`,
      name: row.name,
      price: row.price,
      qty: row.qty ?? 1,
      categoryId: row.categoryId,
    }));
    const total = Math.round(items.reduce((s, i) => s + i.price * i.qty, 0) * 100) / 100;
    const isSpouse = ri % 3 === 2;
    return {
      id: `demo-fin-${monthKey}-${String(ri + 1).padStart(2, '0')}`,
      merchant: seed.merchant,
      date,
      total,
      fiscalNumber: seed.source === 'vision' ? `ФД: ${1002041 + ri * 137} · ФП: ${7610293 + ri * 271}` : undefined,
      source: seed.source,
      memberId: isSpouse ? 'member_spouse' : 'member_head',
      memberName: isSpouse ? 'Елена' : 'Алексей',
      items,
    };
  });
}

function buildDemoBudget(monthKey: string, now: Date): MonthlyBudget {
  const stamp = now.toISOString();
  return {
    id: monthKey,
    month: monthKey,
    totalLimit: DEMO_TOTAL_LIMIT,
    categoryLimits: EXPENSE_CATEGORIES.map((c) => ({
      categoryId: c.id,
      limit: DEMO_CATEGORY_LIMITS[c.id] ?? c.defaultLimit,
    })),
    createdAt: stamp,
    updatedAt: stamp,
  };
}

/** Реалистичный демо-набор чеков за текущий и 3 предыдущих месяца (для таймфреймов графика). */
export function createDemoFinanceData(now: Date = new Date()): {
  expenses: FinanceExpense[];
  budgets: Record<string, MonthlyBudget>;
} {
  const current = monthKeyOf(now);
  const previous = shiftMonthKey(current, -1);
  const twoAgo = shiftMonthKey(current, -2);
  const threeAgo = shiftMonthKey(current, -3);
  const expenses = [
    ...buildMonthlyExpenses(current, currentMonthSeeds, now.getDate()),
    ...buildMonthlyExpenses(previous, previousMonthSeeds, daysInMonthOf(previous)),
    ...buildMonthlyExpenses(twoAgo, twoMonthsAgoSeeds, daysInMonthOf(twoAgo)),
    ...buildMonthlyExpenses(threeAgo, threeMonthsAgoSeeds, daysInMonthOf(threeAgo)),
  ];
  return {
    expenses,
    budgets: {
      [current]: buildDemoBudget(current, now),
      [previous]: buildDemoBudget(previous, now),
      [twoAgo]: buildDemoBudget(twoAgo, now),
      [threeAgo]: buildDemoBudget(threeAgo, now),
    },
  };
}

export const demoFinanceExpenses: FinanceExpense[] = createDemoFinanceData().expenses;

/** Демо-хотелки «Пауза 48ч»: активный таймер + завершённые (копилка и покупка). */
export function createDemoWishlist(now: Date = new Date()): WishlistItem[] {
  const hour = 3_600_000;
  const activeAt = now.getTime() + 40 * hour;
  const savedAt = now.getTime() - 3 * hour;
  const boughtAt = now.getTime() - 26 * hour;
  return [
    {
      id: 'demo-wish-active',
      name: 'Наушники беспроводные',
      price: 3490,
      categoryId: 'trinkets',
      createdAt: now.getTime() - 8 * hour,
      unlockAt: activeAt,
      status: 'active',
    },
    {
      id: 'demo-wish-saved',
      name: 'Смарт-часы',
      price: 5990,
      categoryId: 'trinkets',
      createdAt: now.getTime() - 51 * hour,
      unlockAt: savedAt,
      status: 'saved',
      resolvedAt: savedAt,
    },
    {
      id: 'demo-wish-bought',
      name: 'Кофе в зёрнах',
      price: 890,
      categoryId: 'coffee',
      createdAt: now.getTime() - 32 * hour,
      unlockAt: boughtAt,
      status: 'bought',
      resolvedAt: boughtAt,
    },
  ];
}

