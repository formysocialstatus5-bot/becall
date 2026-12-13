import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildOperatorLeaderboard,
  calculateCommission12,
  calculateWeeklyStats,
  canOperatorDeleteOrder,
  canOperatorEditOrder,
  DEFAULT_COMPANY,
  DEFAULT_PRODUCT,
  DEFAULT_QUANTITY,
  DEFAULT_SPECIALIST,
  DEFAULT_UNIT_PRICE,
  formatOrderTemplate,
  formatUzs,
  getCountdownToSaturday1900,
  getCurrentSalesWeekBounds,
  parseUzsInput,
  resolveTeamWeeklyTarget,
  validateOrderInput,
} from './calculations';
import type { OperatorProfile, Order } from '../types/becall';

test('formatUzs and parseUzsInput handle Becall UZS format 1.256.000', () => {
  assert.equal(formatUzs(1256000), '1.256.000');
  assert.equal(formatUzs(0), '0');
  assert.equal(parseUzsInput('1.256.000'), 1256000);
  assert.equal(parseUzsInput('2 512 000 so‘m'), 2512000);
  assert.equal(parseUzsInput(''), 0);
});

test('Saturday 19:00 sales week boundary splits before and after 19:00 on Saturday', () => {
  // Saturday Dec 12, 2026 at 18:30 -> belongs to week ending Dec 12, 2026 19:00
  const beforeCutoff = new Date(2026, 11, 12, 18, 30, 0);
  const boundsBefore = getCurrentSalesWeekBounds(beforeCutoff);
  assert.equal(boundsBefore.weekKey, '2026-12-12');
  assert.equal(boundsBefore.start.getDate(), 5);
  assert.equal(boundsBefore.end.getDate(), 12);

  // Saturday Dec 12, 2026 at 19:05 -> starts new week ending Dec 19, 2026 19:00
  const afterCutoff = new Date(2026, 11, 12, 19, 5, 0);
  const boundsAfter = getCurrentSalesWeekBounds(afterCutoff);
  assert.equal(boundsAfter.weekKey, '2026-12-19');
  assert.equal(boundsAfter.start.getDate(), 12);
  assert.equal(boundsAfter.end.getDate(), 19);

  const countdown = getCountdownToSaturday1900(beforeCutoff);
  assert.equal(countdown.days, 0);
  assert.equal(countdown.hours, 0);
  assert.equal(countdown.minutes, 30);
});

test('12% commission calculates strictly from uspeshno (accepted) orders', () => {
  assert.equal(calculateCommission12(1256000), 150720);
  assert.equal(calculateCommission12(0), 0);

  const baseOrder = {
    operatorId: 'op_1',
    operatorUid: 'uid_1',
    operatorName: 'Sardor Sobirov',
    company: DEFAULT_COMPANY,
    product: DEFAULT_PRODUCT,
    specialist: DEFAULT_SPECIALIST,
    clientName: 'Достов Елбек',
    phone: '914673441',
    region: 'Qashqadaryo',
    district: 'Kitob',
    landmark: '56 maktab',
    quantity: DEFAULT_QUANTITY,
    unitPrice: DEFAULT_UNIT_PRICE,
    totalAmount: DEFAULT_UNIT_PRICE,
    deliveryDate: '05.12.2026',
    condition: 'Davleniya, bogim ogriqlari',
    weekKey: '2026-12-19',
    createdAt: '2026-12-12T10:00:00.000Z',
    updatedAt: '2026-12-12T10:00:00.000Z',
  };

  const orders: Order[] = [
    { ...baseOrder, id: 'o1', status: 'uspeshno' },
    { ...baseOrder, id: 'o2', status: 'uspeshno', totalAmount: 2512000, quantity: 2 },
    { ...baseOrder, id: 'o3', status: 'yolda' },
    { ...baseOrder, id: 'o4', status: 'ndz' },
    { ...baseOrder, id: 'o5', status: 'atkaz' },
    { ...baseOrder, id: 'o6', status: 'zakas' },
  ];

  const stats = calculateWeeklyStats(orders, 10_000_000);
  assert.equal(stats.zakasCount, 1);
  assert.equal(stats.zakasKassa, 1_256_000);
  assert.equal(stats.acceptedCount, 2);
  assert.equal(stats.acceptedKassa, 3_768_000);
  assert.equal(stats.operatorPayout12, Math.round(3_768_000 * 0.12));
  assert.equal(stats.inTransitKassa, 1_256_000);
  assert.equal(stats.ndzKassa, 1_256_000);
  assert.equal(stats.atkazKassa, 1_256_000);
  assert.equal(stats.conversionPct, 33);
  assert.equal(stats.targetProgressPct, 38);
});

test('formatOrderTemplate produces the exact Becall template lines', () => {
  const text = formatOrderTemplate({
    company: 'Becall',
    product: 'Nova line & Universal Max',
    specialist: 'Sardor Sobirov',
    clientName: 'Достов Елбек',
    phone: '914673441',
    region: 'Qashqadaryo',
    district: 'Kitob',
    landmark: '56 maktab',
    quantity: 1,
    totalAmount: 1256000,
    deliveryDate: '05.12.2026',
    condition: 'Davleniya, bogim ogriqlari',
  });

  assert.equal(
    text,
    [
      'Kompaniya : Becall',
      'Maxsulot : Nova line & Universal Max',
      'Mutaxasis : Sardor Sobirov',
      'Klient : Достов Елбек',
      'Nomer : 914673441',
      'Viloyat : Qashqadaryo',
      'Tuman : Kitob',
      'Orentr : 56 maktab',
      'Son : 1',
      'Narx : 1.256.000',
      'Yetqazish kuni : 05.12.2026',
      'Kasallik : Davleniya, bogim ogriqlari',
    ].join('\n'),
  );
});

test('formatOrderTemplate falls back to unitPrice * quantity and dash for empty condition', () => {
  const text = formatOrderTemplate({
    company: 'Becall',
    product: 'Nova line & Universal Max',
    specialist: 'Sardor Sobirov',
    clientName: 'Ali Valiyev',
    phone: '901234567',
    region: 'Toshkent',
    district: 'Chilonzor',
    landmark: 'Metro',
    quantity: 2,
    unitPrice: 1256000,
    deliveryDate: '12.12.2026',
    condition: '',
  });

  assert.ok(text.includes('Narx : 2.512.000'));
  assert.ok(text.endsWith('Kasallik : -'));
});

test('buildOperatorLeaderboard ranks operators by accepted kassa and identifies top 3', () => {
  const ops: OperatorProfile[] = [1, 2, 3, 4].map((n) => ({
    id: `op_${n}`,
    name: `Ishchi ${n}`,
    slotNumber: n,
    weeklyTarget: 10_000_000,
    acceptedKassa: n * 1_000_000,
    pendingKassa: 0,
    ordersCount: n,
    acceptedCount: n,
    updatedAt: '2026-12-12T00:00:00Z',
  }));

  const board = buildOperatorLeaderboard(ops, []);
  assert.equal(board.topThree.length, 3);
  assert.equal(board.entries[0].operator.id, 'op_4');
  assert.equal(board.entries[0].rank, 1);
  assert.equal(board.entries[0].isTopThree, true);
  assert.equal(board.entries[3].isTopThree, false);
  assert.equal(board.teamTotalAcceptedKassa, 10_000_000);
  assert.equal(board.teamTotalPayout12, 1_200_000);
});

test('validateOrderInput rejects empty required client fields', () => {
  const bad = validateOrderInput({
    company: DEFAULT_COMPANY,
    product: DEFAULT_PRODUCT,
    specialist: DEFAULT_SPECIALIST,
    clientName: '',
    phone: '123',
    region: '',
    district: '',
    landmark: '',
    quantity: 0,
    unitPrice: 0,
    deliveryDate: '',
    condition: '',
  });
  assert.equal(bad.valid, false);
  assert.ok(bad.errors.clientName);
  assert.ok(bad.errors.phone);
  assert.ok(bad.errors.region);
  assert.ok(bad.errors.district);
  assert.ok(bad.errors.landmark);
  assert.ok(bad.errors.quantity);
  assert.ok(bad.errors.unitPrice);
});

test('operator can edit or delete ONLY orders with zakas status', () => {
  assert.equal(canOperatorEditOrder({ status: 'zakas' }), true);
  assert.equal(canOperatorDeleteOrder({ status: 'zakas' }), true);

  for (const lockedStatus of ['yolda', 'uspeshno', 'ndz', 'atkaz'] as const) {
    assert.equal(canOperatorEditOrder({ status: lockedStatus }), false);
    assert.equal(canOperatorDeleteOrder({ status: lockedStatus }), false);
  }
});

test('resolveTeamWeeklyTarget uses admin override when positive and falls back to operator sum', () => {
  const ops = [
    { weeklyTarget: 10_000_000 },
    { weeklyTarget: 8_000_000 },
    { weeklyTarget: 0 },
  ];

  assert.equal(resolveTeamWeeklyTarget(ops, null), 18_000_000);
  assert.equal(resolveTeamWeeklyTarget(ops, 0), 18_000_000);
  assert.equal(resolveTeamWeeklyTarget(ops, 250_000_000), 250_000_000);
  assert.equal(resolveTeamWeeklyTarget([], 120_000_000), 120_000_000);
});
