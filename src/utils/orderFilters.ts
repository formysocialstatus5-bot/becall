import type { Order, OrderStatus } from '../types/becall';
import {
  UZBEKISTAN_REGIONS,
  formatISOWeekKey,
  getCurrentSalesWeekBounds,
} from './calculations';

export type OrderDatePreset =
  | 'all'
  | 'today'
  | 'yesterday'
  | 'tomorrow'
  | 'last7'
  | 'currentWeek'
  | 'exact';

export interface OrderFilterCriteria {
  status: 'all' | OrderStatus;
  searchQuery: string;
  region: string;
  datePreset: OrderDatePreset;
  exactDate: string;
  operatorId?: string;
}

export function getRelativeISODate(base: Date, offsetDays: number): string {
  const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + offsetDays);
  return formatISOWeekKey(d);
}

/**
 * Parses Becall DD.MM.YYYY (or YYYY-MM-DD / DD/MM/YYYY) into ISO YYYY-MM-DD.
 */
export function parseOrderDateToISO(rawDate: string, fallbackIso?: string): string | null {
  const trimmed = (rawDate || '').trim();
  if (trimmed) {
    const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
    if (isoMatch) {
      const y = Number(isoMatch[1]);
      const m = Number(isoMatch[2]);
      const d = Number(isoMatch[3]);
      const check = new Date(y, m - 1, d);
      if (check.getFullYear() === y && check.getMonth() === m - 1 && check.getDate() === d) {
        return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
      }
    }

    const dmyMatch = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/.exec(trimmed);
    if (dmyMatch) {
      const d = Number(dmyMatch[1]);
      const m = Number(dmyMatch[2]);
      const y = Number(dmyMatch[3]);
      const check = new Date(y, m - 1, d);
      if (check.getFullYear() === y && check.getMonth() === m - 1 && check.getDate() === d) {
        return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      }
    }
  }

  if (fallbackIso) {
    const parsed = new Date(fallbackIso);
    if (!Number.isNaN(parsed.getTime())) {
      return formatISOWeekKey(parsed);
    }
  }

  return null;
}

export function getAvailableRegions(
  orders: readonly Order[],
  baseRegions: readonly string[] = UZBEKISTAN_REGIONS,
): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const r of baseRegions) {
    const clean = r.trim();
    const key = clean.toLowerCase();
    if (clean && !seen.has(key)) {
      seen.add(key);
      result.push(clean);
    }
  }

  for (const order of orders) {
    const clean = (order.region || '').trim();
    const key = clean.toLowerCase();
    if (clean && !seen.has(key)) {
      seen.add(key);
      result.push(clean);
    }
  }

  return result;
}

export function hasActiveOrderFilters(criteria: OrderFilterCriteria): boolean {
  return (
    criteria.status !== 'all' ||
    criteria.region !== 'all' ||
    criteria.datePreset !== 'all' ||
    Boolean(criteria.exactDate) ||
    Boolean(criteria.searchQuery.trim()) ||
    Boolean(criteria.operatorId && criteria.operatorId !== 'all')
  );
}

export function filterOrders(
  orders: readonly Order[],
  criteria: OrderFilterCriteria,
  now: Date = new Date(),
): Order[] {
  const q = criteria.searchQuery.trim().toLowerCase();
  const normalizedRegion = criteria.region.trim().toLowerCase();
  const todayIso = getRelativeISODate(now, 0);
  const yesterdayIso = getRelativeISODate(now, -1);
  const tomorrowIso = getRelativeISODate(now, 1);
  const last7StartIso = getRelativeISODate(now, -6);
  const currentWeekKey = getCurrentSalesWeekBounds(now).weekKey;

  return orders.filter((order) => {
    if (criteria.status !== 'all' && order.status !== criteria.status) {
      return false;
    }

    if (
      criteria.operatorId &&
      criteria.operatorId !== 'all' &&
      order.operatorId !== criteria.operatorId
    ) {
      return false;
    }

    if (normalizedRegion !== 'all') {
      if ((order.region || '').trim().toLowerCase() !== normalizedRegion) {
        return false;
      }
    }

    const orderIsoDate = parseOrderDateToISO(order.deliveryDate, order.createdAt);

    if (criteria.datePreset === 'exact') {
      if (criteria.exactDate && orderIsoDate !== criteria.exactDate) {
        return false;
      }
    } else if (criteria.datePreset === 'today') {
      if (orderIsoDate !== todayIso) return false;
    } else if (criteria.datePreset === 'yesterday') {
      if (orderIsoDate !== yesterdayIso) return false;
    } else if (criteria.datePreset === 'tomorrow') {
      if (orderIsoDate !== tomorrowIso) return false;
    } else if (criteria.datePreset === 'last7') {
      if (!orderIsoDate || orderIsoDate < last7StartIso || orderIsoDate > todayIso) {
        return false;
      }
    } else if (criteria.datePreset === 'currentWeek') {
      if (order.weekKey !== currentWeekKey) return false;
    }

    if (!q) return true;

    return (
      order.clientName.toLowerCase().includes(q) ||
      order.phone.toLowerCase().includes(q) ||
      order.region.toLowerCase().includes(q) ||
      order.district.toLowerCase().includes(q) ||
      order.landmark.toLowerCase().includes(q) ||
      order.deliveryDate.toLowerCase().includes(q) ||
      (orderIsoDate ? orderIsoDate.includes(q) : false) ||
      order.operatorName.toLowerCase().includes(q) ||
      order.specialist.toLowerCase().includes(q) ||
      order.condition.toLowerCase().includes(q)
    );
  });
}
