import { type ReactNode, useMemo } from 'react';
import { Calendar, MapPin, RotateCcw, Search, X } from 'lucide-react';
import type { OperatorProfile, Order, OrderStatus } from '../types/becall';
import {
  type OrderDatePreset,
  type OrderFilterCriteria,
  getAvailableRegions,
  hasActiveOrderFilters,
} from '../utils/orderFilters';

interface StatusTabOption {
  key: 'all' | OrderStatus;
  label: string;
}

interface OrderFilterBarProps {
  orders: readonly Order[];
  criteria: OrderFilterCriteria;
  onChange: (next: OrderFilterCriteria) => void;
  statusTabs: readonly StatusTabOption[];
  filteredCount: number;
  operators?: readonly OperatorProfile[];
  rightSlot?: ReactNode;
  searchAriaLabel?: string;
  searchPlaceholder?: string;
}

const DATE_PRESET_OPTIONS: readonly { value: OrderDatePreset; label: string }[] = [
  { value: 'all', label: 'Barcha sanalar' },
  { value: 'today', label: 'Bugun' },
  { value: 'yesterday', label: 'Kecha' },
  { value: 'tomorrow', label: 'Ertaga' },
  { value: 'last7', label: 'Oxirgi 7 kun' },
  { value: 'currentWeek', label: 'Joriy hafta' },
  { value: 'exact', label: 'Aniq sana' },
];

export function OrderFilterBar({
  orders,
  criteria,
  onChange,
  statusTabs,
  filteredCount,
  operators,
  rightSlot,
  searchAriaLabel = 'Zakaslarni qidirish',
  searchPlaceholder = 'Klient, nomer, viloyat, sana...',
}: OrderFilterBarProps) {
  const availableRegions = useMemo(() => getAvailableRegions(orders), [orders]);
  const isFiltered = hasActiveOrderFilters(criteria);

  const handleReset = () => {
    onChange({
      status: 'all',
      searchQuery: '',
      region: 'all',
      datePreset: 'all',
      exactDate: '',
      ...(operators ? { operatorId: 'all' } : {}),
    });
  };

  return (
    <div className="space-y-3">
      {/* Row 1: Status Tabs + Optional Right Slot */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#0B0E0D] border border-[#232927] rounded-xl w-fit max-w-full">
          {statusTabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => onChange({ ...criteria, status: tab.key })}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                criteria.status === tab.key
                  ? 'bg-[#1C2120] text-[#F9FAFB] border border-[#22C55E]/35'
                  : 'text-[#8E9694] hover:text-[#F9FAFB] border border-transparent'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {rightSlot && <div className="shrink-0">{rightSlot}</div>}
      </div>

      {/* Row 2: Quick Search + Region + Date Preset + Exact Date */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:flex lg:flex-wrap lg:items-center gap-2.5">
        <div className="relative sm:col-span-2 lg:flex-1 lg:min-w-56">
          <Search className="w-4 h-4 text-[#8E9694] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={criteria.searchQuery}
            onChange={(e) => onChange({ ...criteria, searchQuery: e.target.value })}
            placeholder={searchPlaceholder}
            aria-label={searchAriaLabel}
            className="w-full pl-9 pr-8 py-2 text-xs border border-[#232927] rounded-xl bg-[#1C2120] text-[#F9FAFB] placeholder-[#8E9694]/70 focus:outline-none focus:border-[#22C55E]/60"
          />
          {criteria.searchQuery && (
            <button
              type="button"
              onClick={() => onChange({ ...criteria, searchQuery: '' })}
              aria-label="Qidiruv matnini tozalash"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8E9694] hover:text-[#F9FAFB]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {operators && (
          <select
            aria-label="Operator bo‘yicha filtrlash"
            value={criteria.operatorId ?? 'all'}
            onChange={(e) => onChange({ ...criteria, operatorId: e.target.value })}
            className="px-3 py-2 text-xs border border-[#232927] rounded-xl bg-[#1C2120] text-[#F9FAFB] focus:outline-none focus:border-[#22C55E]/60 lg:w-44"
          >
            <option value="all">Barcha operatorlar</option>
            {operators.map((op) => (
              <option key={op.id} value={op.id}>
                {op.slotNumber}. {op.name}
              </option>
            ))}
          </select>
        )}

        <div className="relative lg:w-44">
          <MapPin className="w-3.5 h-3.5 text-[#8E9694] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <select
            aria-label="Viloyat bo‘yicha filtrlash"
            value={criteria.region}
            onChange={(e) => onChange({ ...criteria, region: e.target.value })}
            className="w-full pl-8 pr-3 py-2 text-xs border border-[#232927] rounded-xl bg-[#1C2120] text-[#F9FAFB] focus:outline-none focus:border-[#22C55E]/60"
          >
            <option value="all">Barcha viloyatlar</option>
            {availableRegions.map((reg) => (
              <option key={reg} value={reg}>
                {reg}
              </option>
            ))}
          </select>
        </div>

        <div className="relative lg:w-44">
          <Calendar className="w-3.5 h-3.5 text-[#8E9694] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <select
            aria-label="Sana bo‘yicha tezkor filtr"
            value={criteria.datePreset}
            onChange={(e) => {
              const nextPreset = e.target.value as OrderDatePreset;
              onChange({
                ...criteria,
                datePreset: nextPreset,
                exactDate: nextPreset === 'exact' ? criteria.exactDate : '',
              });
            }}
            className="w-full pl-8 pr-3 py-2 text-xs border border-[#232927] rounded-xl bg-[#1C2120] text-[#F9FAFB] focus:outline-none focus:border-[#22C55E]/60"
          >
            {DATE_PRESET_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <input
          type="date"
          aria-label="Aniq sana bo‘yicha filtrlash"
          value={criteria.exactDate}
          onChange={(e) => {
            const val = e.target.value;
            onChange({
              ...criteria,
              datePreset: val ? 'exact' : 'all',
              exactDate: val,
            });
          }}
          className="px-3 py-2 text-xs font-mono-num border border-[#232927] rounded-xl bg-[#1C2120] text-[#F9FAFB] focus:outline-none focus:border-[#22C55E]/60 lg:w-40"
        />
      </div>

      {/* Active filter summary & clear action */}
      {isFiltered && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-xs text-[#8E9694]">
          <span>
            Topildi: <strong className="font-mono-num text-[#22C55E]">{filteredCount}</strong> ta zakas
          </span>
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-[#F9FAFB] bg-[#1C2120] hover:bg-[#232927] border border-[#232927] rounded-lg transition-colors"
          >
            <RotateCcw className="w-3 h-3 text-[#F59E0B]" />
            <span>Filtrlarni tozalash</span>
          </button>
        </div>
      )}
    </div>
  );
}
