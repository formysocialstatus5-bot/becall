import type { OperatorProfile, Order } from '../types/becall';
import {
  buildOperatorLeaderboard,
  calculateCommission12,
  formatDateDDMMYYYY,
  getCurrentSalesWeekBounds,
} from './calculations';

export interface CycleDayKassaPoint {
  dayIndex: number;
  dayLabel: string;
  dateLabel: string;
  acceptedKassa: number;
  pipelineKassa: number;
  rejectedKassa: number;
  ordersCount: number;
  cumulativeAcceptedKassa: number | null;
  targetPaceKassa: number;
  isElapsed: boolean;
}

export interface WeeklyKassaPoint {
  weekKey: string;
  weekLabel: string;
  acceptedKassa: number;
  pipelineKassa: number;
  rejectedKassa: number;
  payout12: number;
  ordersCount: number;
  acceptedCount: number;
  growthPct: number | null;
}

export interface OperatorSalesGrowthPoint {
  operatorId: string;
  slotNumber: number;
  name: string;
  shortName: string;
  acceptedKassa: number;
  pipelineKassa: number;
  potentialTotalKassa: number;
  weeklyTarget: number;
  payout12: number;
  ordersCount: number;
  acceptedCount: number;
  targetProgressPct: number;
  growthWithPipelinePct: number;
  previousWeekKassa: number;
  wowGrowthPct: number | null;
}

const CYCLE_DAY_LABELS = [
  'Shan 19+',
  'Yak',
  'Dush',
  'Sesh',
  'Chor',
  'Pay',
  'Jum',
  'Shan <19',
] as const;

/**
 * Maps a timestamp inside a Saturday 19:00 -> Saturday 19:00 sales week
 * to day bucket index 0..7 matching local calendar boundaries.
 */
export function getSalesCycleDayIndex(date: Date, weekStart: Date): number {
  const diffHours = (date.getTime() - weekStart.getTime()) / 3_600_000;
  if (!Number.isFinite(diffHours) || diffHours < 5) return 0;
  if (diffHours < 29) return 1;
  if (diffHours < 53) return 2;
  if (diffHours < 77) return 3;
  if (diffHours < 101) return 4;
  if (diffHours < 125) return 5;
  if (diffHours < 149) return 6;
  return 7;
}

function getCycleBucketDateLabel(weekStart: Date, dayIndex: number): string {
  const offsetDays = dayIndex === 0 ? 0 : dayIndex;
  const d = new Date(
    weekStart.getFullYear(),
    weekStart.getMonth(),
    weekStart.getDate() + offsetDays,
  );
  return formatDateDDMMYYYY(d).slice(0, 5);
}

function formatWeekKeyShort(weekKey: string): string {
  const parts = weekKey.split('-');
  if (parts.length !== 3) return weekKey;
  return `${parts[2]}.${parts[1]}`;
}

export function abbreviateOperatorName(name: string, slotNumber: number): string {
  const trimmed = name.trim();
  if (!trimmed) return `${slotNumber}-ishchi`;
  const parts = trimmed.split(/\s+/);
  if (parts.length === 1) {
    return `${slotNumber}. ${parts[0]}`;
  }
  return `${slotNumber}. ${parts[0]} ${parts[1][0]}.`;
}

/**
 * Builds the 8-milestone Saturday 19:00 -> Saturday 19:00 daily & cumulative kassa curve
 * reconciled with team operator aggregates.
 */
export function buildCycleDailyKassaSeries(
  operators: readonly OperatorProfile[],
  orders: readonly Order[],
  now: Date = new Date(),
): {
  points: CycleDayKassaPoint[];
  teamWeeklyTarget: number;
  currentDayIndex: number;
  totalAcceptedKassa: number;
  totalPipelineKassa: number;
} {
  const bounds = getCurrentSalesWeekBounds(now);
  const currentDayIndex = getSalesCycleDayIndex(now, bounds.start);

  const currentWeekOrders = orders.filter((o) => o.weekKey === bounds.weekKey);
  const sourceOrders =
    currentWeekOrders.length > 0 || orders.length === 0 ? currentWeekOrders : orders;
  const board = buildOperatorLeaderboard(operators, sourceOrders);

  const teamWeeklyTarget = operators.reduce(
    (sum, op) => sum + (Number.isFinite(op.weeklyTarget) ? op.weeklyTarget : 0),
    0,
  );

  const buckets = Array.from({ length: 8 }, (_, dayIndex) => ({
    dayIndex,
    dayLabel: CYCLE_DAY_LABELS[dayIndex],
    dateLabel: getCycleBucketDateLabel(bounds.start, dayIndex),
    acceptedKassa: 0,
    pipelineKassa: 0,
    rejectedKassa: 0,
    ordersCount: 0,
  }));

  let trackedAccepted = 0;
  let trackedPipeline = 0;

  for (const order of sourceOrders) {
    const parsed = new Date(order.createdAt);
    const orderDate = Number.isNaN(parsed.getTime()) ? now : parsed;
    const idx =
      order.weekKey === bounds.weekKey
        ? getSalesCycleDayIndex(orderDate, bounds.start)
        : currentDayIndex;
    const bucket = buckets[idx];
    const amount = Number.isFinite(order.totalAmount) ? order.totalAmount : 0;
    bucket.ordersCount += 1;

    if (order.status === 'uspeshno') {
      bucket.acceptedKassa += amount;
      trackedAccepted += amount;
    } else if (order.status === 'zakas' || order.status === 'yolda') {
      bucket.pipelineKassa += amount;
      trackedPipeline += amount;
    } else {
      bucket.rejectedKassa += amount;
    }
  }

  // Reconcile preset operator counters that don't have individual order rows yet
  const baselineAcceptedGap = Math.max(0, board.teamTotalAcceptedKassa - trackedAccepted);
  if (baselineAcceptedGap > 0) {
    buckets[0].acceptedKassa += baselineAcceptedGap;
  }
  const boardPipelineTotal = board.entries.reduce((sum, e) => sum + e.inTransitKassa, 0);
  const baselinePipelineGap = Math.max(0, boardPipelineTotal - trackedPipeline);
  if (baselinePipelineGap > 0) {
    buckets[0].pipelineKassa += baselinePipelineGap;
  }

  let runningAccepted = 0;
  const points: CycleDayKassaPoint[] = buckets.map((bucket) => {
    const isElapsed = bucket.dayIndex <= currentDayIndex;
    runningAccepted += bucket.acceptedKassa;
    const targetPaceKassa =
      teamWeeklyTarget > 0
        ? Math.round((teamWeeklyTarget * (bucket.dayIndex + 1)) / 8)
        : 0;

    return {
      ...bucket,
      cumulativeAcceptedKassa: isElapsed ? runningAccepted : null,
      targetPaceKassa,
      isElapsed,
    };
  });

  return {
    points,
    teamWeeklyTarget,
    currentDayIndex,
    totalAcceptedKassa: Math.max(trackedAccepted, board.teamTotalAcceptedKassa),
    totalPipelineKassa: Math.max(trackedPipeline, boardPipelineTotal),
  };
}

/**
 * Aggregates all orders by Saturday 19:00 sales weekKey and computes week-over-week growth %.
 */
export function buildWeeklyKassaSeries(
  operators: readonly OperatorProfile[],
  orders: readonly Order[],
  now: Date = new Date(),
): WeeklyKassaPoint[] {
  const { weekKey: currentWeekKey } = getCurrentSalesWeekBounds(now);
  const currentWeekOrders = orders.filter((o) => !o.weekKey || o.weekKey === currentWeekKey);
  const currentBoard = buildOperatorLeaderboard(operators, currentWeekOrders);
  const byWeek = new Map<
    string,
    {
      acceptedKassa: number;
      pipelineKassa: number;
      rejectedKassa: number;
      ordersCount: number;
      acceptedCount: number;
    }
  >();

  for (const order of orders) {
    const wk = order.weekKey || currentWeekKey;
    const existing = byWeek.get(wk) ?? {
      acceptedKassa: 0,
      pipelineKassa: 0,
      rejectedKassa: 0,
      ordersCount: 0,
      acceptedCount: 0,
    };
    const amount = Number.isFinite(order.totalAmount) ? order.totalAmount : 0;
    existing.ordersCount += 1;

    if (order.status === 'uspeshno') {
      existing.acceptedKassa += amount;
      existing.acceptedCount += 1;
    } else if (order.status === 'zakas' || order.status === 'yolda') {
      existing.pipelineKassa += amount;
    } else {
      existing.rejectedKassa += amount;
    }

    byWeek.set(wk, existing);
  }

  const boardPipelineTotal = currentBoard.entries.reduce((sum, e) => sum + e.inTransitKassa, 0);

  if (!byWeek.has(currentWeekKey) && (currentBoard.teamTotalAcceptedKassa > 0 || operators.length > 0)) {
    byWeek.set(currentWeekKey, {
      acceptedKassa: currentBoard.teamTotalAcceptedKassa,
      pipelineKassa: boardPipelineTotal,
      rejectedKassa: 0,
      ordersCount: currentBoard.teamTotalOrders,
      acceptedCount: currentBoard.entries.reduce((sum, e) => sum + e.acceptedCount, 0),
    });
  } else if (byWeek.has(currentWeekKey)) {
    const current = byWeek.get(currentWeekKey)!;
    if (currentBoard.teamTotalAcceptedKassa > current.acceptedKassa) {
      current.acceptedKassa = currentBoard.teamTotalAcceptedKassa;
    }
    if (boardPipelineTotal > current.pipelineKassa) {
      current.pipelineKassa = boardPipelineTotal;
    }
  }

  const sortedWeeks = Array.from(byWeek.keys()).sort((a, b) => a.localeCompare(b));

  return sortedWeeks.map((wk, idx) => {
    const row = byWeek.get(wk)!;
    const prevAccepted = idx > 0 ? byWeek.get(sortedWeeks[idx - 1])!.acceptedKassa : 0;
    const growthPct =
      idx > 0 && prevAccepted > 0
        ? Math.round(((row.acceptedKassa - prevAccepted) / prevAccepted) * 100)
        : null;

    return {
      weekKey: wk,
      weekLabel: formatWeekKeyShort(wk),
      acceptedKassa: row.acceptedKassa,
      pipelineKassa: row.pipelineKassa,
      rejectedKassa: row.rejectedKassa,
      payout12: calculateCommission12(row.acceptedKassa),
      ordersCount: row.ordersCount,
      acceptedCount: row.acceptedCount,
      growthPct,
    };
  });
}

/**
 * Builds operator-by-operator sales growth & target fulfillment series.
 */
export function buildOperatorSalesGrowthSeries(
  operators: readonly OperatorProfile[],
  orders: readonly Order[],
  now: Date = new Date(),
): {
  entries: OperatorSalesGrowthPoint[];
  hasMultiWeekComparison: boolean;
  totalTarget: number;
  totalPotentialKassa: number;
  avgTargetProgressPct: number;
} {
  const { weekKey: currentWeekKey } = getCurrentSalesWeekBounds(now);
  const distinctWeeks = Array.from(new Set(orders.map((o) => o.weekKey).filter(Boolean))).sort();
  const prevWeekKey =
    distinctWeeks.length >= 2
      ? distinctWeeks.filter((w) => w < currentWeekKey).slice(-1)[0] ?? null
      : null;

  const currentWeekOrders =
    distinctWeeks.length > 1
      ? orders.filter((o) => !o.weekKey || o.weekKey === currentWeekKey)
      : orders;
  const board = buildOperatorLeaderboard(operators, currentWeekOrders);

  const prevWeekByOperator = new Map<string, number>();
  if (prevWeekKey) {
    for (const order of orders) {
      if (order.weekKey === prevWeekKey && order.status === 'uspeshno') {
        const cur = prevWeekByOperator.get(order.operatorId) ?? 0;
        prevWeekByOperator.set(
          order.operatorId,
          cur + (Number.isFinite(order.totalAmount) ? order.totalAmount : 0),
        );
      }
    }
  }

  const entries: OperatorSalesGrowthPoint[] = board.entries.map((item) => {
    const potentialTotalKassa = item.acceptedKassa + item.inTransitKassa;
    const growthWithPipelinePct =
      item.weeklyTarget > 0
        ? Math.round((potentialTotalKassa / item.weeklyTarget) * 100)
        : 0;
    const previousWeekKassa = prevWeekByOperator.get(item.operator.id) ?? 0;
    const wowGrowthPct =
      previousWeekKassa > 0
        ? Math.round(((item.acceptedKassa - previousWeekKassa) / previousWeekKassa) * 100)
        : null;

    return {
      operatorId: item.operator.id,
      slotNumber: item.operator.slotNumber,
      name: item.operator.name,
      shortName: abbreviateOperatorName(item.operator.name, item.operator.slotNumber),
      acceptedKassa: item.acceptedKassa,
      pipelineKassa: item.inTransitKassa,
      potentialTotalKassa,
      weeklyTarget: item.weeklyTarget,
      payout12: item.operatorPayout12,
      ordersCount: item.ordersCount,
      acceptedCount: item.acceptedCount,
      targetProgressPct: item.targetProgressPct,
      growthWithPipelinePct,
      previousWeekKassa,
      wowGrowthPct,
    };
  });

  const totalTarget = entries.reduce((sum, e) => sum + e.weeklyTarget, 0);
  const totalPotentialKassa = entries.reduce((sum, e) => sum + e.potentialTotalKassa, 0);
  const totalAccepted = entries.reduce((sum, e) => sum + e.acceptedKassa, 0);
  const avgTargetProgressPct =
    totalTarget > 0 ? Math.round((totalAccepted / totalTarget) * 100) : 0;

  return {
    entries,
    hasMultiWeekComparison: prevWeekKey !== null,
    totalTarget,
    totalPotentialKassa,
    avgTargetProgressPct,
  };
}
