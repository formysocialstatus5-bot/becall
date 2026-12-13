import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Truck } from 'lucide-react';
import type { OperatorProfile, Order, OrderStatus } from '../types/becall';
import { ORDER_STATUS_META, formatOrderTemplate, formatUzs } from '../utils/calculations';
import { copyTextToClipboard } from '../utils/clipboard';
import { type OrderFilterCriteria, filterOrders } from '../utils/orderFilters';
import { OrderFilterBar } from './OrderFilterBar';

interface LogistWorkspaceProps {
  orders: Order[];
  operators: OperatorProfile[];
  onUpdateStatus: (order: Order, newStatus: OrderStatus, logistNote?: string) => Promise<void>;
}

const ALL_STATUSES: OrderStatus[] = ['zakas', 'yolda', 'uspeshno', 'ndz', 'atkaz'];

export function LogistWorkspace({
  orders,
  operators,
  onUpdateStatus,
}: LogistWorkspaceProps) {
  const [filterCriteria, setFilterCriteria] = useState<OrderFilterCriteria>({
    status: 'all',
    searchQuery: '',
    region: 'all',
    datePreset: 'all',
    exactDate: '',
    operatorId: 'all',
  });
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [copiedOrderId, setCopiedOrderId] = useState<string | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const counts = useMemo(() => {
    const map: Record<OrderStatus, number> = {
      zakas: 0,
      yolda: 0,
      uspeshno: 0,
      ndz: 0,
      atkaz: 0,
    };
    for (const o of orders) {
      map[o.status] += 1;
    }
    return map;
  }, [orders]);

  const filteredOrders = useMemo(
    () => filterOrders(orders, filterCriteria),
    [orders, filterCriteria],
  );

  const handleStatusClick = async (order: Order, newStatus: OrderStatus) => {
    setBusyOrderId(order.id);
    setActionError(null);
    try {
      const note = noteDrafts[order.id] ?? order.logistNote ?? '';
      await onUpdateStatus(order, newStatus, note);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Statusni yangilashda xatolik');
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleCopyOrder = async (order: Order) => {
    const templateText = formatOrderTemplate(order);
    const copied = await copyTextToClipboard(templateText);
    if (copied) {
      setCopiedOrderId(order.id);
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = setTimeout(() => {
        setCopiedOrderId((prev) => (prev === order.id ? null : prev));
      }, 1800);
    } else {
      setActionError('Shablonni nusxalab bo‘lmadi');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#F9FAFB]">
            Logist boshqaruv bo‘limi
          </h1>
          <p className="text-sm text-[#8E9694] mt-0.5">
            Zakas statusini o‘zgartirganda operatorga avtomatik &ldquo;New status&rdquo; bildirishnomasi boradi
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4 bento-card rounded-2xl px-4 py-2.5 text-xs">
          <div>
            <span className="text-[#8E9694]">Zakas:</span>{' '}
            <span className="font-mono-num font-bold text-violet-300">{counts.zakas}</span>
          </div>
          <div>
            <span className="text-[#8E9694]">Yo‘lda:</span>{' '}
            <span className="font-mono-num font-bold text-sky-300">{counts.yolda}</span>
          </div>
          <div>
            <span className="text-[#8E9694]">Uspeshno:</span>{' '}
            <span className="font-mono-num font-bold text-[#22C55E]">{counts.uspeshno}</span>
          </div>
          <div>
            <span className="text-[#8E9694]">NDZ:</span>{' '}
            <span className="font-mono-num font-bold text-[#F59E0B]">{counts.ndz}</span>
          </div>
          <div>
            <span className="text-[#8E9694]">Atkaz:</span>{' '}
            <span className="font-mono-num font-bold text-rose-300">{counts.atkaz}</span>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="bento-card rounded-2xl p-4">
        <OrderFilterBar
          orders={orders}
          criteria={filterCriteria}
          onChange={setFilterCriteria}
          filteredCount={filteredOrders.length}
          operators={operators}
          searchAriaLabel="Logist buyurtmalarini qidirish"
          statusTabs={[
            { key: 'all', label: `Barchasi (${orders.length})` },
            { key: 'zakas', label: `Zakas (${counts.zakas})` },
            { key: 'yolda', label: `Yo‘lda (${counts.yolda})` },
            { key: 'ndz', label: `NDZ (${counts.ndz})` },
            { key: 'uspeshno', label: `Uspeshno (${counts.uspeshno})` },
            { key: 'atkaz', label: `Atkaz (${counts.atkaz})` },
          ]}
        />
      </div>

      {/* Error Alert */}
      {actionError && (
        <div role="alert" className="p-3.5 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-xs text-rose-300 font-medium">
          {actionError}
        </div>
      )}

      {/* Order Cards Queue */}
      {filteredOrders.length === 0 ? (
        <div className="bento-card rounded-2xl p-12 text-center space-y-2">
          <Truck className="w-8 h-8 text-[#8E9694] mx-auto" />
          <p className="text-sm font-medium text-[#8E9694]">
            Tanlangan filtr bo‘yicha zakaslar topilmadi
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredOrders.map((order) => {
            const currentMeta = ORDER_STATUS_META[order.status] ?? ORDER_STATUS_META.zakas;
            const isBusy = busyOrderId === order.id;

            return (
              <article
                key={order.id}
                data-testid={`logist-order-${order.id}`}
                className="bento-card rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:border-[#22C55E]/30 transition-colors"
              >
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="text-base font-bold text-[#F9FAFB]">
                      {order.clientName}
                    </span>
                    <span className="font-mono-num text-xs font-semibold text-[#F9FAFB]/90">
                      {order.phone}
                    </span>
                    <span
                      className={`px-2 py-0.5 text-xs font-semibold border rounded-md ${currentMeta.badgeClass}`}
                    >
                      {currentMeta.label}
                    </span>
                  </div>

                  <div className="text-xs text-[#8E9694]">
                    <span className="font-semibold text-[#F9FAFB]">{order.region}</span>,{' '}
                    {order.district} · Orentr: {order.landmark}
                  </div>

                  <div className="text-xs text-[#8E9694] flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span>Operator: {order.operatorName}</span>
                    <span>·</span>
                    <span className="font-mono-num text-[#22C55E]">
                      {order.quantity} dona · {formatUzs(order.totalAmount)} so‘m
                    </span>
                    <span>·</span>
                    <span className="font-mono-num">Yetqazish: {order.deliveryDate}</span>
                    {order.condition && (
                      <>
                        <span>·</span>
                        <span>Kasallik: {order.condition}</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
                  <input
                    type="text"
                    placeholder="Logist izohi (ixtiyoriy)"
                    aria-label={`${order.clientName} uchun logist izohi`}
                    value={noteDrafts[order.id] ?? order.logistNote ?? ''}
                    onChange={(e) =>
                      setNoteDrafts((prev) => ({ ...prev, [order.id]: e.target.value }))
                    }
                    className="px-3 py-1.5 text-xs bg-[#1C2120] border border-[#232927] rounded-xl text-[#F9FAFB] placeholder-[#8E9694]/70 sm:w-48 focus:outline-none focus:border-[#22C55E]/60"
                  />

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleCopyOrder(order)}
                      aria-label={`${order.clientName} shablonini nusxalash`}
                      title="To‘liq shablonni nusxalash"
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border transition-colors whitespace-nowrap ${
                        copiedOrderId === order.id
                          ? 'bg-[#22C55E]/15 border-[#22C55E]/40 text-[#4ADE80]'
                          : 'bg-[#1C2120] border-[#232927] text-[#F9FAFB] hover:border-[#22C55E]/40'
                      }`}
                    >
                      {copiedOrderId === order.id ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#22C55E]" />
                          <span>Nusxalandi</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 text-[#8E9694]" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>

                    {ALL_STATUSES.map((st) => {
                      const stMeta = ORDER_STATUS_META[st];
                      const active = order.status === st;
                      return (
                        <button
                          key={st}
                          type="button"
                          disabled={isBusy}
                          aria-label={`${order.clientName} statusini ${stMeta.shortLabel} qilish`}
                          onClick={() => handleStatusClick(order, st)}
                          className={`px-3 py-1.5 text-xs font-semibold rounded-xl border transition-colors whitespace-nowrap ${
                            active
                              ? `${stMeta.badgeClass} ring-1 ring-[#F9FAFB]/30`
                              : 'bg-[#1C2120] border-[#232927] text-[#8E9694] hover:text-[#F9FAFB] hover:border-[#8E9694]/50'
                          }`}
                        >
                          {stMeta.shortLabel}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
