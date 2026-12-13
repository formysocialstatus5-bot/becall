import test from 'node:test';
import assert from 'node:assert/strict';
import {
  abbreviateOperatorName,
  buildCycleDailyKassaSeries,
  buildOperatorSalesGrowthSeries,
  buildWeeklyKassaSeries,
  getSalesCycleDayIndex,
} from './analytics';
import {
  DEFAULT_COMPANY,
  DEFAULT_PRODUCT,
  DEFAULT_SPECIALIST,
  DEFAULT_UNIT_PRICE,
  getCurrentSalesWeekBounds,
} from './calculations';
import type { OperatorProfile, Order } from '../types/becall';

function makeOrder(overrides: Partial<Order>): Order {
  return {
    id: 'ord_1',
    operatorId: 'op_1',
    operatorUid: 'uid_1',
    operatorName: 'Sardor Sobirov',
    company: DEFAULT_COMPANY,
    product: DEFAULT_PRODUCT,
    specialist: DEFAULT_SPECIALIST,
    clientName: 'Klient',
    phone: '901112233',
    region: 'Toshkent',
    district: 'Chilonzor',
    landmark: 'Metro',
    quantity: 1,
    unitPrice: DEFAULT_UNIT_PRICE,
    totalAmount: DEFAULT_UNIT_PRICE,
    deliveryDate: '15.12.2026',
    condition: 'Davleniya',
    status: 'uspeshno',
    weekKey: '2026-12-19',
    createdAt: '2026-12-14T10:00:00.000Z',
    updatedAt: '2026-12-14T10:00:00.000Z',
    ...overrides,
  };
}

function makeOperator(slotNumber: number, acceptedKassa = 0, weeklyTarget = 10_000_000): OperatorProfile {
  return {
    id: `op_${slotNumber}`,
    name: `Operator ${slotNumber} Familya`,
    slotNumber,
    weeklyTarget,
    acceptedKassa,
    pendingKassa: 0,
    ordersCount: acceptedKassa > 0 ? 1 : 0,
    acceptedCount: acceptedKassa > 0 ? 1 : 0,
    updatedAt: '2026-12-14T10:00:00.000Z',
  };
}

test('getSalesCycleDayIndex maps Saturday 19:00 through next Saturday <19:00 into 8 buckets', () => {
  const bounds = getCurrentSalesWeekBounds(new Date(2026, 11, 14, 12, 0, 0)); // week starting Sat Dec 12 19:00
  assert.equal(getSalesCycleDayIndex(new Date(2026, 11, 12, 20, 0, 0), bounds.start), 0); // Shan 19+
  assert.equal(getSalesCycleDayIndex(new Date(2026, 11, 13, 10, 0, 0), bounds.start), 1); // Yak
  assert.equal(getSalesCycleDayIndex(new Date(2026, 11, 14, 15, 0, 0), bounds.start), 2); // Dush
  assert.equal(getSalesCycleDayIndex(new Date(2026, 11, 18, 18, 0, 0), bounds.start), 6); // Jum
  assert.equal(getSalesCycleDayIndex(new Date(2026, 11, 19, 17, 0, 0), bounds.start), 7); // Shan <19
});

test('buildCycleDailyKassaSeries builds cumulative kassa across elapsed days and keeps future cumulative null', () => {
  const now = new Date(2026, 11, 15, 14, 0, 0); // Tuesday (index 3)
  const ops = [makeOperator(1, 3_000_000, 8_000_000)];
  const orders = [
    makeOrder({
      id: 'o1',
      status: 'uspeshno',
      totalAmount: 1_000_000,
      createdAt: new Date(2026, 11, 13, 12, 0, 0).toISOString(), // Sunday (1)
    }),
    makeOrder({
      id: 'o2',
      status: 'uspeshno',
      totalAmount: 2_000_000,
      createdAt: new Date(2026, 11, 15, 11, 0, 0).toISOString(), // Tuesday (3)
    }),
    makeOrder({
      id: 'o3',
      status: 'yolda',
      totalAmount: 1_500_000,
      createdAt: new Date(2026, 11, 15, 12, 0, 0).toISOString(), // Tuesday (3)
    }),
  ];

  const result = buildCycleDailyKassaSeries(ops, orders, now);
  assert.equal(result.currentDayIndex, 3);
  assert.equal(result.points.length, 8);
  assert.equal(result.points[1].acceptedKassa, 1_000_000);
  assert.equal(result.points[1].cumulativeAcceptedKassa, 1_000_000);
  assert.equal(result.points[3].acceptedKassa, 2_000_000);
  assert.equal(result.points[3].pipelineKassa, 1_500_000);
  assert.equal(result.points[3].cumulativeAcceptedKassa, 3_000_000);
  assert.equal(result.points[4].cumulativeAcceptedKassa, null);
  assert.equal(result.points[7].targetPaceKassa, 8_000_000);
});

test('buildWeeklyKassaSeries sorts weeks chronologically and computes week-over-week growth %', () => {
  const now = new Date(2026, 11, 19, 10, 0, 0); // weekKey = 2026-12-19
  const ops = [makeOperator(1, 3_000_000, 10_000_000)];
  const orders = [
    makeOrder({
      id: 'w1',
      weekKey: '2026-12-12',
      status: 'uspeshno',
      totalAmount: 2_000_000,
    }),
    makeOrder({
      id: 'w2',
      weekKey: '2026-12-19',
      status: 'uspeshno',
      totalAmount: 3_000_000,
    }),
    makeOrder({
      id: 'w3',
      weekKey: '2026-12-19',
      status: 'zakas',
      totalAmount: 1_256_000,
    }),
  ];

  const series = buildWeeklyKassaSeries(ops, orders, now);
  assert.equal(series.length, 2);
  assert.equal(series[0].weekKey, '2026-12-12');
  assert.equal(series[0].growthPct, null);
  assert.equal(series[1].weekKey, '2026-12-19');
  assert.equal(series[1].acceptedKassa, 3_000_000);
  assert.equal(series[1].pipelineKassa, 1_256_000);
  assert.equal(series[1].growthPct, 50); // +50% growth from 2M to 3M

  const opsWithPending = [{ ...ops[0], pendingKassa: 2_500_000 }];
  const reconciledSeries = buildWeeklyKassaSeries(opsWithPending, orders, now);
  assert.equal(reconciledSeries[1].pipelineKassa, 1_256_000); // uses orders for op_1 since op_1 has detailed orders

  const ops2 = [ops[0], { ...makeOperator(2, 1_000_000), pendingKassa: 2_500_000 }];
  const reconciledWithOp2 = buildWeeklyKassaSeries(ops2, orders, now);
  assert.equal(reconciledWithOp2[1].pipelineKassa, 3_756_000); // 1,256,000 + 2,500,000
});

test('buildOperatorSalesGrowthSeries computes pipeline potential and WoW growth per operator', () => {
  const now = new Date(2026, 11, 19, 10, 0, 0);
  const ops = [makeOperator(1, 0, 10_000_000), makeOperator(2, 0, 8_000_000)];
  const orders = [
    makeOrder({ id: 'a1', operatorId: 'op_1', weekKey: '2026-12-12', status: 'uspeshno', totalAmount: 2_000_000 }),
    makeOrder({ id: 'a2', operatorId: 'op_1', weekKey: '2026-12-19', status: 'uspeshno', totalAmount: 4_000_000 }),
    makeOrder({ id: 'a3', operatorId: 'op_1', weekKey: '2026-12-19', status: 'yolda', totalAmount: 2_000_000 }),
    makeOrder({ id: 'b1', operatorId: 'op_2', weekKey: '2026-12-19', status: 'uspeshno', totalAmount: 2_000_000 }),
  ];

  const growth = buildOperatorSalesGrowthSeries(ops, orders, now);
  assert.equal(growth.hasMultiWeekComparison, true);
  assert.equal(growth.entries[0].operatorId, 'op_1');
  assert.equal(growth.entries[0].acceptedKassa, 4_000_000);
  assert.equal(growth.entries[0].pipelineKassa, 2_000_000);
  assert.equal(growth.entries[0].potentialTotalKassa, 6_000_000);
  assert.equal(growth.entries[0].growthWithPipelinePct, 60);
  assert.equal(abbreviateOperatorName('Sardor Sobirov', 1), '1. Sardor S.');
});
