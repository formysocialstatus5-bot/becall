import type {
  LeaderboardEntry,
  OperatorProfile,
  Order,
  OrderFormInput,
  OrderStatus,
  SalesWeekBounds,
  WeeklyStats,
} from '../types/becall';

export const DEFAULT_COMPANY = 'Becall';
export const DEFAULT_PRODUCT = 'Nova line & Universal Max';
export const DEFAULT_SPECIALIST = 'Sardor Sobirov';
export const DEFAULT_QUANTITY = 1;
export const DEFAULT_UNIT_PRICE = 1_256_000;
export const COMMISSION_RATE = 0.12;

export const ORDER_STATUS_META: Record<
  OrderStatus,
  {
    label: string;
    shortLabel: string;
    description: string;
    badgeClass: string;
    dotClass: string;
  }
> = {
  zakas: {
    label: 'Zakas (Yangi)',
    shortLabel: 'Zakas',
    description: 'Operator kiritgan yangi zakas, logist jo‘natishini kutmoqda',
    badgeClass: 'bg-violet-500/15 text-violet-300 border-violet-500/35',
    dotClass: 'bg-violet-400',
  },
  uspeshno: {
    label: 'Uspeshno (Qabul qilib olingan)',
    shortLabel: 'Uspeshno',
    description: 'Mijoz tomonidan qabul qilingan va kassaga tushgan',
    badgeClass: 'bg-[#22C55E]/15 text-[#4ADE80] border-[#22C55E]/35',
    dotClass: 'bg-[#22C55E]',
  },
  yolda: {
    label: "Yo'lda",
    shortLabel: "Yo'lda",
    description: 'Yetkazib berish jarayonida',
    badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-500/35',
    dotClass: 'bg-sky-400',
  },
  ndz: {
    label: 'NDZ',
    shortLabel: 'NDZ',
    description: "Qo'ng'iroqqa javob bermadi / bog'lanib bo'lmadi",
    badgeClass: 'bg-[#F59E0B]/15 text-[#FBBF24] border-[#F59E0B]/35',
    dotClass: 'bg-[#F59E0B]',
  },
  atkaz: {
    label: 'Atkaz',
    shortLabel: 'Atkaz',
    description: 'Mijoz rad etdi / bekor qilindi',
    badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-500/35',
    dotClass: 'bg-rose-400',
  },
};

export const UZBEKISTAN_REGIONS = [
  'Toshkent shahri',
  'Toshkent viloyati',
  'Qashqadaryo',
  'Samarqand',
  'Farg‘ona',
  'Andijon',
  'Namangan',
  'Buxoro',
  'Xorazm',
  'Surxondaryo',
  'Jizzax',
  'Sirdaryo',
  'Navoiy',
  'Qoraqalpog‘iston',
];

export function formatUzs(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  const sign = safe < 0 ? '-' : '';
  const absStr = Math.abs(safe).toString();
  const grouped = absStr.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${sign}${grouped}`;
}

export function parseUzsInput(raw: string): number {
  const digits = raw.replace(/[^\d]/g, '');
  if (!digits) return 0;
  const parsed = Number.parseInt(digits, 10);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function formatDateDDMMYYYY(date: Date): string {
  const d = String(date.getDate()).padStart(2, '0');
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const y = date.getFullYear();
  return `${d}.${m}.${y}`;
}

export function formatISOWeekKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Computes the current Becall sales week running from Saturday 19:00:00
 * to the following Saturday 19:00:00.
 */
export function getCurrentSalesWeekBounds(now: Date = new Date()): SalesWeekBounds {
  const ref = new Date(now.getTime());
  const day = ref.getDay(); // 0=Sun ... 6=Sat
  const hours = ref.getHours();

  let daysBack = 0;
  if (day === 6) {
    daysBack = hours >= 19 ? 0 : 7;
  } else {
    daysBack = day + 1;
  }

  const start = new Date(
    ref.getFullYear(),
    ref.getMonth(),
    ref.getDate() - daysBack,
    19,
    0,
    0,
    0,
  );
  const end = new Date(
    start.getFullYear(),
    start.getMonth(),
    start.getDate() + 7,
    19,
    0,
    0,
    0,
  );

  const weekKey = formatISOWeekKey(end);
  const label = `${formatDateDDMMYYYY(start)} 19:00 — ${formatDateDDMMYYYY(end)} 19:00`;

  return { weekKey, start, end, label };
}

export function getCountdownToSaturday1900(now: Date = new Date()): {
  days: number;
  hours: number;
  minutes: number;
  targetDateLabel: string;
} {
  const { end } = getCurrentSalesWeekBounds(now);
  const diffMs = Math.max(0, end.getTime() - now.getTime());
  const totalMinutes = Math.floor(diffMs / 60000);
  const days = Math.floor(totalMinutes / (24 * 60));
  const hours = Math.floor((totalMinutes % (24 * 60)) / 60);
  const minutes = totalMinutes % 60;

  return {
    days,
    hours,
    minutes,
    targetDateLabel: `${formatDateDDMMYYYY(end)} 19:00`,
  };
}

export function calculateCommission12(acceptedKassa: number): number {
  if (!Number.isFinite(acceptedKassa) || acceptedKassa <= 0) return 0;
  return Math.round(acceptedKassa * COMMISSION_RATE);
}

export function canOperatorEditOrder(order: Pick<Order, 'status'>): boolean {
  return order.status === 'zakas';
}

export function canOperatorDeleteOrder(order: Pick<Order, 'status'>): boolean {
  return order.status === 'zakas';
}

export function calculateWeeklyStats(
  orders: readonly Order[],
  weeklyTarget: number = 0,
): WeeklyStats {
  let zakasCount = 0;
  let acceptedCount = 0;
  let inTransitCount = 0;
  let ndzCount = 0;
  let atkazCount = 0;

  let zakasKassa = 0;
  let acceptedKassa = 0;
  let inTransitKassa = 0;
  let ndzKassa = 0;
  let atkazKassa = 0;

  for (const order of orders) {
    const amount = Number.isFinite(order.totalAmount) ? order.totalAmount : 0;
    switch (order.status) {
      case 'zakas':
        zakasCount += 1;
        zakasKassa += amount;
        break;
      case 'uspeshno':
        acceptedCount += 1;
        acceptedKassa += amount;
        break;
      case 'yolda':
        inTransitCount += 1;
        inTransitKassa += amount;
        break;
      case 'ndz':
        ndzCount += 1;
        ndzKassa += amount;
        break;
      case 'atkaz':
        atkazCount += 1;
        atkazKassa += amount;
        break;
    }
  }

  const totalOrders = orders.length;
  const operatorPayout12 = calculateCommission12(acceptedKassa);
  const companyNetAfter12 = Math.max(0, acceptedKassa - operatorPayout12);
  const targetProgressPct =
    weeklyTarget > 0 ? Math.min(100, Math.round((acceptedKassa / weeklyTarget) * 100)) : 0;
  const conversionPct =
    totalOrders > 0 ? Math.round((acceptedCount / totalOrders) * 100) : 0;

  return {
    totalOrders,
    zakasCount,
    acceptedCount,
    inTransitCount,
    ndzCount,
    atkazCount,
    zakasKassa,
    acceptedKassa,
    inTransitKassa,
    ndzKassa,
    atkazKassa,
    operatorPayout12,
    companyNetAfter12,
    weeklyTarget,
    targetProgressPct,
    conversionPct,
  };
}

export function buildOperatorLeaderboard(
  operators: readonly OperatorProfile[],
  orders: readonly Order[],
): {
  entries: LeaderboardEntry[];
  topThree: LeaderboardEntry[];
  teamTotalAcceptedKassa: number;
  teamTotalPayout12: number;
  teamTotalOrders: number;
} {
  const byOperator = new Map<string, Order[]>();
  for (const op of operators) {
    byOperator.set(op.id, []);
  }
  for (const order of orders) {
    const bucket = byOperator.get(order.operatorId);
    if (bucket) {
      bucket.push(order);
    }
  }

  const rawEntries = operators.map((op) => {
    const opOrders = byOperator.get(op.id) ?? [];
    // When operators only see their own /orders in Firebase due to PII rules,
    // use aggregated operator doc counters if no detailed orders exist for others.
    const hasDetailedOrders = opOrders.length > 0;
    const acceptedKassa = hasDetailedOrders
      ? opOrders.filter((o) => o.status === 'uspeshno').reduce((sum, o) => sum + o.totalAmount, 0)
      : op.acceptedKassa;
    const inTransitKassa = hasDetailedOrders
      ? opOrders
          .filter((o) => o.status === 'zakas' || o.status === 'yolda')
          .reduce((sum, o) => sum + o.totalAmount, 0)
      : op.pendingKassa;
    const ordersCount = hasDetailedOrders ? opOrders.length : op.ordersCount;
    const acceptedCount = hasDetailedOrders
      ? opOrders.filter((o) => o.status === 'uspeshno').length
      : op.acceptedCount;

    const operatorPayout12 = calculateCommission12(acceptedKassa);
    const targetProgressPct =
      op.weeklyTarget > 0 ? Math.min(100, Math.round((acceptedKassa / op.weeklyTarget) * 100)) : 0;
    const conversionPct =
      ordersCount > 0 ? Math.round((acceptedCount / ordersCount) * 100) : 0;

    return {
      operator: op,
      acceptedKassa,
      inTransitKassa,
      operatorPayout12,
      ordersCount,
      acceptedCount,
      weeklyTarget: op.weeklyTarget,
      targetProgressPct,
      conversionPct,
    };
  });

  rawEntries.sort((a, b) => {
    if (b.acceptedKassa !== a.acceptedKassa) return b.acceptedKassa - a.acceptedKassa;
    if (b.acceptedCount !== a.acceptedCount) return b.acceptedCount - a.acceptedCount;
    if (b.ordersCount !== a.ordersCount) return b.ordersCount - a.ordersCount;
    return a.operator.slotNumber - b.operator.slotNumber;
  });

  const entries: LeaderboardEntry[] = rawEntries.map((item, idx) => ({
    ...item,
    rank: idx + 1,
    isTopThree: idx < 3,
  }));

  const teamTotalAcceptedKassa = entries.reduce((sum, e) => sum + e.acceptedKassa, 0);
  const teamTotalPayout12 = calculateCommission12(teamTotalAcceptedKassa);
  const teamTotalOrders = entries.reduce((sum, e) => sum + e.ordersCount, 0);

  return {
    entries,
    topThree: entries.slice(0, 3),
    teamTotalAcceptedKassa,
    teamTotalPayout12,
    teamTotalOrders,
  };
}

export function resolveTeamWeeklyTarget(
  operators: readonly Pick<OperatorProfile, 'weeklyTarget'>[],
  customTeamTarget?: number | null,
): number {
  if (
    typeof customTeamTarget === 'number' &&
    Number.isFinite(customTeamTarget) &&
    customTeamTarget > 0
  ) {
    return Math.round(customTeamTarget);
  }
  return operators.reduce(
    (sum, op) => sum + (Number.isFinite(op.weeklyTarget) && op.weeklyTarget > 0 ? op.weeklyTarget : 0),
    0,
  );
}

export function formatOrderTemplate(order: {
  company: string;
  product: string;
  specialist: string;
  clientName: string;
  phone: string;
  region: string;
  district: string;
  landmark: string;
  quantity: number;
  unitPrice?: number;
  totalAmount?: number;
  deliveryDate: string;
  condition: string;
}): string {
  const displayPrice =
    typeof order.totalAmount === 'number' && order.totalAmount > 0
      ? order.totalAmount
      : (order.unitPrice ?? DEFAULT_UNIT_PRICE) * (order.quantity || 1);

  return [
    `Kompaniya : ${order.company}`,
    `Maxsulot : ${order.product}`,
    `Mutaxasis : ${order.specialist}`,
    `Klient : ${order.clientName}`,
    `Nomer : ${order.phone}`,
    `Viloyat : ${order.region}`,
    `Tuman : ${order.district}`,
    `Orentr : ${order.landmark}`,
    `Son : ${order.quantity}`,
    `Narx : ${formatUzs(displayPrice)}`,
    `Yetqazish kuni : ${order.deliveryDate}`,
    `Kasallik : ${order.condition || '-'}`,
  ].join('\n');
}

export interface ValidationResult {
  valid: boolean;
  errors: Partial<Record<keyof OrderFormInput, string>>;
}

export function validateOrderInput(input: OrderFormInput): ValidationResult {
  const errors: Partial<Record<keyof OrderFormInput, string>> = {};

  if (!input.clientName.trim() || input.clientName.trim().length > 160) {
    errors.clientName = 'Klient ism-familiyasini kiriting (1–160 belgi)';
  }
  const cleanPhone = input.phone.replace(/\s+/g, '');
  if (cleanPhone.length < 7 || cleanPhone.length > 32) {
    errors.phone = 'Telefon raqamini to‘g‘ri kiriting (masalan: 914673441)';
  }
  if (!input.region.trim() || input.region.trim().length > 80) {
    errors.region = 'Viloyatni kiriting';
  }
  if (!input.district.trim() || input.district.trim().length > 80) {
    errors.district = 'Tumanni kiriting';
  }
  if (!input.landmark.trim() || input.landmark.trim().length > 200) {
    errors.landmark = 'Orentrni kiriting';
  }
  if (!Number.isInteger(input.quantity) || input.quantity < 1 || input.quantity > 1000) {
    errors.quantity = 'Son kamida 1 bo‘lishi kerak';
  }
  if (!Number.isFinite(input.unitPrice) || input.unitPrice <= 0 || input.unitPrice > 1_000_000_000) {
    errors.unitPrice = 'Narxni to‘g‘ri kiriting';
  }
  if (!input.deliveryDate.trim() || input.deliveryDate.trim().length > 20) {
    errors.deliveryDate = 'Yetqazish kunini kiriting';
  }
  if (input.condition.trim().length > 300) {
    errors.condition = 'Kasallik izohi 300 belgidan oshmasin';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}
