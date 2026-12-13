import assert from 'node:assert/strict';
import test from 'node:test';
import type { Order } from '../types/becall';
import { DEFAULT_COMPANY, DEFAULT_PRODUCT, DEFAULT_UNIT_PRICE } from './calculations.ts';
import {
  filterOrders,
  getAvailableRegions,
  hasActiveOrderFilters,
  parseOrderDateToISO,
} from './orderFilters.ts';

function makeOrder(overrides: Partial<Order> = {}): Order {
  return {
    id: 'ord_1',
    operatorId: 'op_1',
    operatorUid: 'uid_1',
    operatorName: 'Sardor Sobirov',
    company: DEFAULT_COMPANY,
    product: DEFAULT_PRODUCT,
    specialist: 'Sardor Sobirov',
    clientName: 'Aliyev Vali',
    phone: '901234567',
    region: 'Samarqand',
    district: 'Urgut',
    landmark: 'Markaz',
    quantity: 1,
    unitPrice: DEFAULT_UNIT_PRICE,
    totalAmount: DEFAULT_UNIT_PRICE,
    deliveryDate: '13.12.2026',
    condition: 'Bo‘g‘im',
    status: 'zakas',
    weekKey: '2026-12-19',
    createdAt: '2026-12-13T08:00:00.000Z',
    updatedAt: '2026-12-13T08:00:00.000Z',
    ...overrides,
  };
}

test('parseOrderDateToISO parses DD.MM.YYYY, YYYY-MM-DD, and rejects invalid dates', () => {
  assert.equal(parseOrderDateToISO('05.12.2026'), '2026-12-05');
  assert.equal(parseOrderDateToISO('2026-12-13'), '2026-12-13');
  assert.equal(parseOrderDateToISO('31.02.2026'), null);
  assert.equal(parseOrderDateToISO('', '2026-12-10T12:00:00.000Z'), '2026-12-10');
});

test('filterOrders filters by region, date preset, exact date, and quick date/region search', () => {
  const now = new Date(2026, 11, 13, 12, 0, 0); // 13.12.2026
  const orders: Order[] = [
    makeOrder({ id: '1', region: 'Samarqand', deliveryDate: '13.12.2026', weekKey: '2026-12-19' }),
    makeOrder({ id: '2', region: 'Qashqadaryo', deliveryDate: '12.12.2026', weekKey: '2026-12-12' }),
    makeOrder({ id: '3', region: 'Toshkent shahri', deliveryDate: '05.12.2026', weekKey: '2026-12-12' }),
    makeOrder({ id: '4', region: 'Samarqand', deliveryDate: '14.12.2026', weekKey: '2026-12-19' }),
  ];

  const byRegion = filterOrders(
    orders,
    { status: 'all', searchQuery: '', region: 'Samarqand', datePreset: 'all', exactDate: '' },
    now,
  );
  assert.deepEqual(
    byRegion.map((o) => o.id),
    ['1', '4'],
  );

  const byToday = filterOrders(
    orders,
    { status: 'all', searchQuery: '', region: 'all', datePreset: 'today', exactDate: '' },
    now,
  );
  assert.deepEqual(
    byToday.map((o) => o.id),
    ['1'],
  );

  const byYesterday = filterOrders(
    orders,
    { status: 'all', searchQuery: '', region: 'all', datePreset: 'yesterday', exactDate: '' },
    now,
  );
  assert.deepEqual(
    byYesterday.map((o) => o.id),
    ['2'],
  );

  const byTomorrow = filterOrders(
    orders,
    { status: 'all', searchQuery: '', region: 'all', datePreset: 'tomorrow', exactDate: '' },
    now,
  );
  assert.deepEqual(
    byTomorrow.map((o) => o.id),
    ['4'],
  );

  const byExact = filterOrders(
    orders,
    {
      status: 'all',
      searchQuery: '',
      region: 'all',
      datePreset: 'exact',
      exactDate: '2026-12-05',
    },
    now,
  );
  assert.deepEqual(
    byExact.map((o) => o.id),
    ['3'],
  );

  const byQuickDateSearch = filterOrders(
    orders,
    { status: 'all', searchQuery: '05.12', region: 'all', datePreset: 'all', exactDate: '' },
    now,
  );
  assert.deepEqual(
    byQuickDateSearch.map((o) => o.id),
    ['3'],
  );

  const byCombined = filterOrders(
    orders,
    {
      status: 'all',
      searchQuery: '',
      region: 'Samarqand',
      datePreset: 'today',
      exactDate: '',
    },
    now,
  );
  assert.deepEqual(
    byCombined.map((o) => o.id),
    ['1'],
  );
});

test('getAvailableRegions appends custom regions and hasActiveOrderFilters detects active state', () => {
  const regions = getAvailableRegions([makeOrder({ region: 'Yangi hudud' })]);
  assert.ok(regions.includes('Samarqand'));
  assert.ok(regions.includes('Yangi hudud'));

  assert.equal(
    hasActiveOrderFilters({
      status: 'all',
      searchQuery: '',
      region: 'all',
      datePreset: 'all',
      exactDate: '',
    }),
    false,
  );
  assert.equal(
    hasActiveOrderFilters({
      status: 'all',
      searchQuery: '',
      region: 'Buxoro',
      datePreset: 'all',
      exactDate: '',
    }),
    true,
  );
});
