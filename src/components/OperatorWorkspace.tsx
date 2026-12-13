import { useMemo, useState } from 'react';
import { Bell, CheckCheck, Clock, Lock, Pencil, Plus, SlidersHorizontal, Trash2, X } from 'lucide-react';
import type {
  OperatorProfile,
  Order,
  StatusNotification,
} from '../types/becall';
import { buildCycleDailyKassaSeries } from '../utils/analytics';
import {
  ORDER_STATUS_META,
  calculateWeeklyStats,
  canOperatorDeleteOrder,
  canOperatorEditOrder,
  formatUzs,
  getCountdownToSaturday1900,
  getCurrentSalesWeekBounds,
} from '../utils/calculations';
import { type OrderFilterCriteria, filterOrders } from '../utils/orderFilters';
import { MetricBentoCard } from './BentoVisuals';
import { OrderFilterBar } from './OrderFilterBar';
import { OrderTemplateCard } from './OrderTemplateCard';

interface OperatorWorkspaceProps {
  operator: OperatorProfile;
  orders: Order[];
  notifications: StatusNotification[];
  canCreateOrder?: boolean;
  hasCustomTemplate?: boolean;
  onOpenAddOrder: () => void;
  onOpenCustomizeTemplate?: () => void;
  onEditOrder: (order: Order) => void;
  onDeleteOrder: (order: Order) => Promise<void>;
  onMarkNotificationRead: (id: string) => Promise<void>;
  onMarkAllRead: () => Promise<void>;
}

export function OperatorWorkspace({
  operator,
  orders,
  notifications,
  canCreateOrder = true,
  hasCustomTemplate = false,
  onOpenAddOrder,
  onOpenCustomizeTemplate,
  onEditOrder,
  onDeleteOrder,
  onMarkNotificationRead,
  onMarkAllRead,
}: OperatorWorkspaceProps) {
  const [filterCriteria, setFilterCriteria] = useState<OrderFilterCriteria>({
    status: 'all',
    searchQuery: '',
    region: 'all',
    datePreset: 'all',
    exactDate: '',
  });
  const [viewMode, setViewMode] = useState<'table' | 'templates'>('table');
  const [confirmDeleteOrder, setConfirmDeleteOrder] = useState<Order | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const stats = useMemo(
    () => calculateWeeklyStats(orders, operator.weeklyTarget),
    [orders, operator.weeklyTarget],
  );
  const weekBounds = useMemo(() => getCurrentSalesWeekBounds(), []);
  const countdown = useMemo(() => getCountdownToSaturday1900(), []);

  const cycleSeries = useMemo(
    () => buildCycleDailyKassaSeries([operator], orders),
    [operator, orders],
  );

  const acceptedSpark = useMemo(() => {
    const elapsedCum = cycleSeries.points
      .filter((p) => p.isElapsed && p.cumulativeAcceptedKassa !== null)
      .map((p) => p.cumulativeAcceptedKassa as number);
    const orderedAccepted = orders
      .filter((o) => o.status === 'uspeshno')
      .slice()
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    if (orderedAccepted.length >= 2) {
      let running = 0;
      const steps = orderedAccepted.map((o) => {
        running += o.totalAmount;
        return running;
      });
      return [0, ...steps];
    }
    if (elapsedCum.length >= 2 && elapsedCum.some((v) => v > 0)) {
      return [0, ...elapsedCum];
    }
    return stats.acceptedKassa > 0
      ? [0, Math.round(stats.acceptedKassa * 0.35), Math.round(stats.acceptedKassa * 0.72), stats.acceptedKassa]
      : [0, 0, 0];
  }, [cycleSeries.points, orders, stats.acceptedKassa]);

  const payoutSpark = useMemo(
    () => acceptedSpark.map((v) => Math.round(v * 0.12)),
    [acceptedSpark],
  );

  const pipelineSpark = useMemo(() => {
    const potential = stats.acceptedKassa + stats.inTransitKassa + stats.zakasKassa;
    if (potential <= 0 && stats.weeklyTarget <= 0) return [0, 0, 0];
    const base = Math.max(potential, Math.round(stats.weeklyTarget * 0.15));
    return [
      Math.round(base * 0.2),
      Math.round(base * 0.45),
      Math.round(base * 0.72),
      potential,
    ];
  }, [stats.acceptedKassa, stats.inTransitKassa, stats.zakasKassa, stats.weeklyTarget]);

  const unreadNotifications = useMemo(
    () => notifications.filter((n) => !n.isRead),
    [notifications],
  );

  const filteredOrders = useMemo(
    () => filterOrders(orders, filterCriteria),
    [orders, filterCriteria],
  );

  const handleConfirmDelete = async () => {
    if (!confirmDeleteOrder) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await onDeleteOrder(confirmDeleteOrder);
      setConfirmDeleteOrder(null);
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Buyurtmani o‘chirishda xatolik');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Primary Action */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#F9FAFB]">
            Salom, {operator.name}
          </h1>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-sm text-[#8E9694] mt-1">
            <span>
              Haftalik sikl: {weekBounds.label} · {operator.slotNumber}-operator
            </span>
            <span className="inline-flex items-center gap-1.5 text-xs font-mono-num text-[#F59E0B]">
              <Clock className="w-3.5 h-3.5" />
              Shanba 19:00 gacha: {countdown.days}k {countdown.hours}s {countdown.minutes}daq
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {onOpenCustomizeTemplate && (
            <button
              type="button"
              onClick={onOpenCustomizeTemplate}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#1C2120] hover:bg-[#232927] border border-[#232927] hover:border-[#22C55E]/40 text-[#F9FAFB] text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              <SlidersHorizontal className="w-4 h-4 text-[#22C55E]" />
              <span>Shablonni sozlash</span>
              {hasCustomTemplate && (
                <span
                  className="w-2 h-2 rounded-full bg-[#22C55E]"
                  title="Shaxsiy shablon faol"
                  aria-label="Shaxsiy shablon faol"
                />
              )}
            </button>
          )}

          <button
            type="button"
            onClick={onOpenAddOrder}
            disabled={!canCreateOrder}
            title={!canCreateOrder ? 'Admin operator bazasini yaratgach faollashadi' : undefined}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#22C55E] hover:bg-[#16A34A] disabled:opacity-50 disabled:cursor-not-allowed text-[#06130B] text-sm font-bold transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Zakas qo‘shish</span>
          </button>
        </div>
      </div>

      {/* 3-Column Metric Summary Row */}
      <section aria-label="Haftalik kassa tahlili" className="grid md:grid-cols-3 gap-4">
        <MetricBentoCard
          title="Mening 12% haftalik pulim"
          subtitle="Shanba 19:00 da beriladigan ulush"
          value={`${formatUzs(stats.operatorPayout12)} so‘m`}
          trendLabel={`12% · ${stats.acceptedCount} ta qabul`}
          trendPositive
          accent="emerald"
          sparkValues={payoutSpark}
        />

        <MetricBentoCard
          title="Qabul qilingan kassa (Uspeshno)"
          subtitle={`Zakas: ${stats.zakasCount} · Yo‘lda: ${stats.inTransitCount} · NDZ: ${stats.ndzCount}`}
          value={`${formatUzs(stats.acceptedKassa)} so‘m`}
          trendLabel={`${stats.conversionPct}% konversiya`}
          trendPositive={stats.conversionPct > 0}
          accent="emerald"
          sparkValues={acceptedSpark}
        />

        <MetricBentoCard
          title="Haftalik reja"
          subtitle={`Atkaz: ${stats.atkazCount} · Kutilmoqda: ${formatUzs(stats.inTransitKassa + stats.zakasKassa)}`}
          value={`${formatUzs(stats.weeklyTarget)} so‘m`}
          trendLabel={`${stats.targetProgressPct}% bajarildi`}
          trendPositive={stats.targetProgressPct >= 50}
          accent="amber"
          sparkValues={pipelineSpark}
        />
      </section>

      {/* New Status Notifications from Logist */}
      <section aria-label="Status bildirishnomalari" className="bento-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Bell className="w-4 h-4 text-[#22C55E]" />
            <h2 className="text-base font-bold text-[#F9FAFB]">
              Logistdan kelgan status bildirishnomalari
            </h2>
            {unreadNotifications.length > 0 && (
              <span className="px-2 py-0.5 text-xs font-bold bg-[#22C55E] text-[#06130B] rounded-full font-mono-num">
                New status: {unreadNotifications.length}
              </span>
            )}
          </div>
          {unreadNotifications.length > 0 && (
            <button
              type="button"
              onClick={onMarkAllRead}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#F9FAFB] bg-[#1C2120] hover:bg-[#232927] border border-[#232927] rounded-xl transition-colors whitespace-nowrap"
            >
              <CheckCheck className="w-3.5 h-3.5 text-[#22C55E]" />
              <span>Barchasini o‘qilgan deb belgilash</span>
            </button>
          )}
        </div>

        {notifications.length === 0 ? (
          <p className="text-sm text-[#8E9694] py-2">
            Hozircha yangi status bildirishnomalari yo‘q. Logist buyurtma statusini yangilasa shu yerda ko‘rinadi.
          </p>
        ) : (
          <div className="divide-y divide-[#232927]">
            {notifications.slice(0, 8).map((notif) => {
              const newMeta = ORDER_STATUS_META[notif.newStatus] ?? ORDER_STATUS_META.zakas;
              return (
                <div
                  key={notif.id}
                  className={`py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    notif.isRead ? 'opacity-60' : ''
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {!notif.isRead && (
                        <span className="px-2 py-0.5 text-[11px] font-bold bg-[#22C55E] text-[#06130B] rounded-full">
                          New status
                        </span>
                      )}
                      <span
                        className={`px-2 py-0.5 text-xs font-semibold border rounded-md ${newMeta.badgeClass}`}
                      >
                        {newMeta.shortLabel}
                      </span>
                      <span className="text-sm font-semibold text-[#F9FAFB]">
                        {notif.clientName}
                      </span>
                    </div>
                    <p className="text-xs text-[#8E9694]">{notif.message}</p>
                  </div>

                  {!notif.isRead && (
                    <button
                      type="button"
                      onClick={() => onMarkNotificationRead(notif.id)}
                      className="px-3 py-1.5 text-xs font-semibold text-[#4ADE80] bg-[#22C55E]/10 hover:bg-[#22C55E]/20 border border-[#22C55E]/30 rounded-xl transition-colors whitespace-nowrap shrink-0"
                    >
                      O‘qildi
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Operator Orders List */}
      <section aria-label="Mening zakaslarim" className="bento-card rounded-2xl p-5 space-y-4">
        <OrderFilterBar
          orders={orders}
          criteria={filterCriteria}
          onChange={setFilterCriteria}
          filteredCount={filteredOrders.length}
          searchAriaLabel="Zakaslarni qidirish"
          statusTabs={[
            { key: 'all', label: `Barchasi (${orders.length})` },
            { key: 'zakas', label: `Zakas (${stats.zakasCount})` },
            { key: 'yolda', label: `Yo‘lda (${stats.inTransitCount})` },
            { key: 'uspeshno', label: `Uspeshno (${stats.acceptedCount})` },
            { key: 'ndz', label: `NDZ (${stats.ndzCount})` },
            { key: 'atkaz', label: `Atkaz (${stats.atkazCount})` },
          ]}
          rightSlot={
            <div className="flex items-center gap-1 p-1 bg-[#0B0E0D] border border-[#232927] rounded-xl w-fit">
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`px-3 py-1 text-xs font-semibold rounded-lg whitespace-nowrap transition-colors ${
                  viewMode === 'table'
                    ? 'bg-[#1C2120] text-[#F9FAFB] border border-[#22C55E]/35'
                    : 'text-[#8E9694] hover:text-[#F9FAFB]'
                }`}
              >
                Jadval
              </button>
              <button
                type="button"
                onClick={() => setViewMode('templates')}
                className={`px-3 py-1 text-xs font-semibold rounded-lg whitespace-nowrap transition-colors ${
                  viewMode === 'templates'
                    ? 'bg-[#1C2120] text-[#F9FAFB] border border-[#22C55E]/35'
                    : 'text-[#8E9694] hover:text-[#F9FAFB]'
                }`}
              >
                Shablonlar
              </button>
            </div>
          }
        />

        {filteredOrders.length === 0 ? (
          <div className="py-12 text-center space-y-3 border border-dashed border-[#232927] rounded-xl">
            <p className="text-sm font-medium text-[#8E9694]">
              Tanlangan filtr bo‘yicha zakaslar topilmadi
            </p>
            <button
              type="button"
              onClick={onOpenAddOrder}
              disabled={!canCreateOrder}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold text-[#06130B] bg-[#22C55E] hover:bg-[#16A34A] disabled:opacity-50 disabled:cursor-not-allowed rounded-xl transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Yangi zakas qo‘shish</span>
            </button>
          </div>
        ) : viewMode === 'templates' ? (
          <div className="grid md:grid-cols-2 gap-4">
            {filteredOrders.map((order) => (
              <OrderTemplateCard
                key={order.id}
                order={order}
                showOperatorHeader={false}
                onEdit={canOperatorEditOrder(order) ? onEditOrder : undefined}
                onDelete={
                  canOperatorDeleteOrder(order)
                    ? (ord) => {
                        setDeleteError(null);
                        setConfirmDeleteOrder(ord);
                      }
                    : undefined
                }
              />
            ))}
          </div>
        ) : (
          <>
            {/* Mobile Cards */}
            <div className="sm:hidden divide-y divide-[#232927]">
              {filteredOrders.map((order) => {
                const meta = ORDER_STATUS_META[order.status] ?? ORDER_STATUS_META.zakas;
                const canModify = canOperatorEditOrder(order) && canOperatorDeleteOrder(order);
                return (
                  <div key={order.id} className="py-3.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sm text-[#F9FAFB]">{order.clientName}</span>
                      <span
                        className={`inline-flex items-center px-2 py-0.5 text-xs font-semibold border rounded-md ${meta.badgeClass}`}
                      >
                        {meta.shortLabel}
                      </span>
                    </div>
                    <div className="text-xs text-[#8E9694]">
                      <span className="font-mono-num text-[#F9FAFB]">{order.phone}</span> · {order.region}, {order.district}
                    </div>
                    <div className="flex items-center justify-between text-xs pt-0.5">
                      <span className="text-[#8E9694] font-mono-num">{order.deliveryDate}</span>
                      <span className="font-mono-num font-bold text-[#22C55E]">
                        {order.quantity} dona · {formatUzs(order.totalAmount)} so‘m
                      </span>
                    </div>
                    {canModify ? (
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => onEditOrder(order)}
                          aria-label={`${order.clientName} zakasini tahrirlash (mobil)`}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#F9FAFB] bg-[#1C2120] border border-[#232927] hover:border-[#22C55E]/40 rounded-lg transition-colors"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Tahrirlash</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDeleteError(null);
                            setConfirmDeleteOrder(order);
                          }}
                          aria-label={`${order.clientName} zakasini o‘chirish (mobil)`}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-rose-300 bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 rounded-lg transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>O‘chirish</span>
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1 text-[11px] text-[#8E9694] pt-0.5">
                        <Lock className="w-3 h-3" />
                        <span>Faqat &ldquo;Zakas&rdquo; holatida o‘zgartiriladi</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#232927] text-xs font-semibold text-[#8E9694]">
                    <th className="py-2.5 pr-4">Klient</th>
                    <th className="py-2.5 pr-4">Nomer</th>
                    <th className="py-2.5 pr-4">Manzil</th>
                    <th className="py-2.5 pr-4">Kasallik</th>
                    <th className="py-2.5 pr-4 text-right">Son</th>
                    <th className="py-2.5 pr-4 text-right">Narx</th>
                    <th className="py-2.5 pr-4">Yetqazish</th>
                    <th className="py-2.5 pr-4 text-right">Status</th>
                    <th className="py-2.5 text-right">Amallar</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#232927] text-sm">
                  {filteredOrders.map((order) => {
                    const meta = ORDER_STATUS_META[order.status] ?? ORDER_STATUS_META.zakas;
                    const canModify = canOperatorEditOrder(order) && canOperatorDeleteOrder(order);
                    return (
                      <tr key={order.id} className="hover:bg-[#1C2120]/60 transition-colors">
                        <td className="py-3 pr-4 font-semibold text-[#F9FAFB]">
                          {order.clientName}
                        </td>
                        <td className="py-3 pr-4 font-mono-num text-xs text-[#F9FAFB]">
                          {order.phone}
                        </td>
                        <td className="py-3 pr-4 text-xs text-[#8E9694]">
                          {order.region}, {order.district} · {order.landmark}
                        </td>
                        <td className="py-3 pr-4 text-xs text-[#8E9694] max-w-44 truncate">
                          {order.condition || '—'}
                        </td>
                        <td className="py-3 pr-4 text-right font-mono-num text-[#F9FAFB]">
                          {order.quantity}
                        </td>
                        <td className="py-3 pr-4 text-right font-mono-num font-bold text-[#22C55E] whitespace-nowrap">
                          {formatUzs(order.totalAmount)}
                        </td>
                        <td className="py-3 pr-4 font-mono-num text-xs text-[#8E9694] whitespace-nowrap">
                          {order.deliveryDate}
                        </td>
                        <td className="py-3 pr-4 text-right whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2.5 py-1 text-xs font-semibold border rounded-md ${meta.badgeClass}`}
                          >
                            {meta.shortLabel}
                          </span>
                        </td>
                        <td className="py-3 text-right whitespace-nowrap">
                          {canModify ? (
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => onEditOrder(order)}
                                aria-label={`${order.clientName} zakasini tahrirlash`}
                                title="Zakasni tahrirlash"
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#F9FAFB] bg-[#1C2120] hover:bg-[#232927] border border-[#232927] rounded-lg transition-colors"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                                <span>Tahrirlash</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setDeleteError(null);
                                  setConfirmDeleteOrder(order);
                                }}
                                aria-label={`${order.clientName} zakasini o‘chirish`}
                                title="Zakasni o‘chirish"
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-rose-300 bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 rounded-lg transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>O‘chirish</span>
                              </button>
                            </div>
                          ) : (
                            <span
                              title="Logist yo‘lga chiqargan yoki yakunlangan zakasni o‘zgartirib bo‘lmaydi"
                              className="inline-flex items-center gap-1 text-xs text-[#8E9694]"
                            >
                              <Lock className="w-3.5 h-3.5" />
                              <span>Qulflangan</span>
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {/* Delete Confirmation Modal */}
      {confirmDeleteOrder && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-order-title"
        >
          <div className="bento-card rounded-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 id="delete-order-title" className="text-base font-bold text-[#F9FAFB]">
                  Zakasni o‘chirishni tasdiqlang
                </h3>
                <p className="text-xs text-[#8E9694] mt-1">
                  <strong className="text-[#F9FAFB]">{confirmDeleteOrder.clientName}</strong> ({confirmDeleteOrder.phone}) buyurtmasi o‘chiriladi. Bu amalni ortga qaytarib bo‘lmaydi.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setConfirmDeleteOrder(null)}
                aria-label="O‘chirish oynasini yopish"
                className="w-8 h-8 rounded-lg text-[#8E9694] hover:text-[#F9FAFB] hover:bg-[#1C2120] flex items-center justify-center shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {deleteError && (
              <div role="alert" className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-xs text-rose-300">
                {deleteError}
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setConfirmDeleteOrder(null)}
                disabled={deleting}
                className="px-4 py-2 text-xs font-semibold text-[#8E9694] hover:text-[#F9FAFB] hover:bg-[#1C2120] rounded-xl transition-colors"
              >
                Bekor qilish
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={deleting}
                className="px-4 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-60 rounded-xl transition-colors"
              >
                {deleting ? 'O‘chirilmoqda...' : 'Ha, o‘chirish'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
