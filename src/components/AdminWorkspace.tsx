import { useEffect, useMemo, useState } from 'react';
import { Check, Database, Pencil, RotateCcw, Save, Target, X } from 'lucide-react';
import type { OperatorProfile, Order } from '../types/becall';
import { buildCycleDailyKassaSeries } from '../utils/analytics';
import { validateDisplayName } from '../utils/authHelpers';
import {
  buildOperatorLeaderboard,
  calculateWeeklyStats,
  formatUzs,
  parseUzsInput,
} from '../utils/calculations';
import { type OrderFilterCriteria, filterOrders } from '../utils/orderFilters';
import { AdminAnalyticsCharts } from './AdminAnalyticsCharts';
import { MetricBentoCard } from './BentoVisuals';
import { OrderFilterBar } from './OrderFilterBar';
import { OrderTemplateCard } from './OrderTemplateCard';

interface AdminWorkspaceProps {
  operators: OperatorProfile[];
  orders: Order[];
  isFirebaseMode: boolean;
  teamWeeklyTarget: number;
  isCustomTeamTarget?: boolean;
  onUpdateTeamTarget?: (nextTarget: number | null) => Promise<void>;
  onUpdateTarget: (operatorId: string, weeklyTarget: number) => Promise<void>;
  onBulkUpdateTarget: (weeklyTarget: number) => Promise<void>;
  onUpdateOperatorName?: (operatorId: string, name: string) => Promise<void>;
  onSeedFirestore?: () => Promise<void>;
}

export function AdminWorkspace({
  operators,
  orders,
  isFirebaseMode,
  teamWeeklyTarget,
  isCustomTeamTarget = false,
  onUpdateTeamTarget,
  onUpdateTarget,
  onBulkUpdateTarget,
  onUpdateOperatorName,
  onSeedFirestore,
}: AdminWorkspaceProps) {
  const [targetDrafts, setTargetDrafts] = useState<Record<string, string>>({});
  const [teamTargetInput, setTeamTargetInput] = useState(() => formatUzs(teamWeeklyTarget));
  const [teamTargetSaving, setTeamTargetSaving] = useState(false);
  const [bulkTargetInput, setBulkTargetInput] = useState('10.000.000');
  const [savingId, setSavingId] = useState<string | null>(null);
  const [editingOpId, setEditingOpId] = useState<string | null>(null);
  const [editingOpName, setEditingOpName] = useState('');
  const [savingNameId, setSavingNameId] = useState<string | null>(null);
  const [bulkSaving, setBulkSaving] = useState(false);
  const [filterCriteria, setFilterCriteria] = useState<OrderFilterCriteria>({
    status: 'all',
    searchQuery: '',
    region: 'all',
    datePreset: 'all',
    exactDate: '',
  });
  const [seeding, setSeeding] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    setTeamTargetInput(formatUzs(teamWeeklyTarget));
  }, [teamWeeklyTarget]);

  const companyStats = useMemo(() => calculateWeeklyStats(orders, 0), [orders]);
  const board = useMemo(
    () => buildOperatorLeaderboard(operators, orders),
    [operators, orders],
  );
  const cycleSeries = useMemo(
    () => buildCycleDailyKassaSeries(operators, orders),
    [operators, orders],
  );

  const totalCompanyAcceptedKassa = Math.max(
    companyStats.acceptedKassa,
    board.teamTotalAcceptedKassa,
  );
  const totalPayout12 = Math.round(totalCompanyAcceptedKassa * 0.12);
  const companyNet88 = totalCompanyAcceptedKassa - totalPayout12;

  const acceptedSpark = useMemo(() => {
    const elapsedCum = cycleSeries.points
      .filter((p) => p.isElapsed && p.cumulativeAcceptedKassa !== null)
      .map((p) => p.cumulativeAcceptedKassa as number);
    if (elapsedCum.length >= 2 && elapsedCum.some((v) => v > 0)) {
      return [Math.round(elapsedCum[0] * 0.35), ...elapsedCum];
    }
    return totalCompanyAcceptedKassa > 0
      ? [
          Math.round(totalCompanyAcceptedKassa * 0.25),
          Math.round(totalCompanyAcceptedKassa * 0.55),
          Math.round(totalCompanyAcceptedKassa * 0.8),
          totalCompanyAcceptedKassa,
        ]
      : [0, 0, 0];
  }, [cycleSeries.points, totalCompanyAcceptedKassa]);

  const payoutSpark = useMemo(
    () => acceptedSpark.map((v) => Math.round(v * 0.12)),
    [acceptedSpark],
  );

  const netSpark = useMemo(
    () => acceptedSpark.map((v) => Math.round(v * 0.88)),
    [acceptedSpark],
  );

  const filteredOrders = useMemo(
    () => filterOrders(orders, filterCriteria),
    [orders, filterCriteria],
  );

  const handleSaveTarget = async (op: OperatorProfile) => {
    const raw = targetDrafts[op.id];
    const nextVal = raw !== undefined ? parseUzsInput(raw) : op.weeklyTarget;
    setSavingId(op.id);
    setActionError(null);
    try {
      await onUpdateTarget(op.id, nextVal);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Rejani saqlashda xatolik');
    } finally {
      setSavingId(null);
    }
  };

  const handleStartRenameOp = (op: OperatorProfile) => {
    setActionError(null);
    setEditingOpId(op.id);
    setEditingOpName(op.name);
  };

  const handleCancelRenameOp = () => {
    setEditingOpId(null);
    setEditingOpName('');
  };

  const handleSaveRenameOp = async (operatorId: string) => {
    if (!onUpdateOperatorName) return;
    const check = validateDisplayName(editingOpName);
    if (!check.valid) {
      setActionError(check.error);
      return;
    }
    setSavingNameId(operatorId);
    setActionError(null);
    try {
      await onUpdateOperatorName(operatorId, check.name);
      setEditingOpId(null);
      setEditingOpName('');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Operator nomini saqlashda xatolik');
    } finally {
      setSavingNameId(null);
    }
  };

  const handleSaveTeamTarget = async () => {
    if (!onUpdateTeamTarget) return;
    const val = parseUzsInput(teamTargetInput);
    if (val <= 0) {
      setActionError('Jamoa haftalik maqsadi 0 dan katta bo‘lishi kerak');
      return;
    }
    setTeamTargetSaving(true);
    setActionError(null);
    try {
      await onUpdateTeamTarget(val);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Jamoa maqsadini saqlashda xatolik');
    } finally {
      setTeamTargetSaving(false);
    }
  };

  const handleResetTeamTarget = async () => {
    if (!onUpdateTeamTarget) return;
    setTeamTargetSaving(true);
    setActionError(null);
    try {
      await onUpdateTeamTarget(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Jamoa maqsadini qaytarishda xatolik');
    } finally {
      setTeamTargetSaving(false);
    }
  };

  const handleBulkSave = async () => {
    const val = parseUzsInput(bulkTargetInput);
    if (val <= 0) return;
    setBulkSaving(true);
    setActionError(null);
    try {
      await onBulkUpdateTarget(val);
      setTargetDrafts({});
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Barchaga reja qo‘llashda xatolik');
    } finally {
      setBulkSaving(false);
    }
  };

  const handleSeed = async () => {
    if (!onSeedFirestore) return;
    setSeeding(true);
    setActionError(null);
    try {
      await onSeedFirestore();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Bazani yuklashda xatolik');
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#F9FAFB]">
            Admin nazorat paneli
          </h1>
          <p className="text-sm text-[#8E9694] mt-0.5">
            Kompaniyaning to‘liq kassasi, barcha zakaslar shabloni va 20 ta ishchi haftalik rejalari
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="bento-card rounded-2xl px-4 py-2 text-xs font-mono-num text-[#8E9694]">
            Zakas: <strong className="text-violet-300">{companyStats.zakasCount}</strong> · Yo‘lda:{' '}
            <strong className="text-sky-300">{companyStats.inTransitCount}</strong> · NDZ:{' '}
            <strong className="text-[#F59E0B]">{companyStats.ndzCount}</strong> · Atkaz:{' '}
            <strong className="text-rose-300">{companyStats.atkazCount}</strong>
          </div>

          {isFirebaseMode && operators.length === 0 && onSeedFirestore && (
            <button
              type="button"
              onClick={handleSeed}
              disabled={seeding}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold text-[#06130B] bg-[#22C55E] hover:bg-[#16A34A] rounded-xl transition-colors whitespace-nowrap"
            >
              <Database className="w-4 h-4" />
              <span>{seeding ? 'Yuklanmoqda...' : '20 ta operator bazasini yaratish'}</span>
            </button>
          )}
        </div>
      </div>

      {actionError && (
        <div role="alert" className="p-3.5 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-xs text-rose-300 font-medium">
          {actionError}
        </div>
      )}

      {/* 3-Column Metric Summary Row */}
      <section aria-label="Kompaniya umumiy kassasi" className="grid md:grid-cols-3 gap-4">
        <MetricBentoCard
          title="Kompaniya to‘liq kassasi"
          subtitle="Uspeshno (qabul qilingan zakaslar)"
          value={`${formatUzs(totalCompanyAcceptedKassa)} so‘m`}
          trendLabel={`${board.teamTotalOrders} ta jami zakas`}
          trendPositive
          accent="emerald"
          sparkValues={acceptedSpark}
        />

        <MetricBentoCard
          title="Operatorlar 12% ulushi"
          subtitle="Shanba 19:00 to‘lov fondi"
          value={`${formatUzs(totalPayout12)} so‘m`}
          trendLabel={`Yo‘lda: ${formatUzs(companyStats.zakasKassa + companyStats.inTransitKassa)}`}
          trendPositive
          accent="amber"
          sparkValues={payoutSpark}
        />

        <MetricBentoCard
          title="Kompaniya sof qoldig‘i (88%)"
          subtitle="12% ulush chegirilgandan keyin"
          value={`${formatUzs(companyNet88)} so‘m`}
          trendLabel={`${companyStats.conversionPct}% konversiya`}
          trendPositive={companyStats.conversionPct >= 30}
          accent="emerald"
          sparkValues={netSpark}
        />
      </section>

      <AdminAnalyticsCharts operators={operators} orders={orders} />

      {/* 20 Workers Kassa & Weekly Target Management */}
      <section aria-label="Ishchilar kassasi va haftalik rejalar" className="bento-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Target className="w-4 h-4 text-[#22C55E]" />
            <h2 className="text-base font-bold text-[#F9FAFB]">
              Har bir ishchining kassasi va haftalik rejasi ({board.entries.length} nafar)
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {onUpdateTeamTarget && (
              <div className="flex flex-wrap items-center gap-2">
                <label htmlFor="team-target-input" className="text-xs text-[#8E9694] font-medium">
                  Jamoa maqsadi:
                </label>
                <input
                  id="team-target-input"
                  type="text"
                  value={teamTargetInput}
                  onChange={(e) => setTeamTargetInput(formatUzs(parseUzsInput(e.target.value)))}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleSaveTeamTarget();
                    }
                  }}
                  className="w-32 px-2.5 py-1.5 text-xs font-mono-num bg-[#1C2120] border border-[#232927] rounded-xl text-[#F9FAFB] focus:outline-none focus:border-[#22C55E]/60"
                />
                <button
                  type="button"
                  onClick={handleSaveTeamTarget}
                  disabled={teamTargetSaving}
                  className="px-3.5 py-1.5 text-xs font-semibold text-[#4ADE80] bg-[#22C55E]/15 hover:bg-[#22C55E]/25 border border-[#22C55E]/30 rounded-xl transition-colors whitespace-nowrap"
                >
                  {teamTargetSaving ? 'Saqlanmoqda...' : 'Maqsadni saqlash'}
                </button>
                {isCustomTeamTarget && (
                  <button
                    type="button"
                    onClick={handleResetTeamTarget}
                    disabled={teamTargetSaving}
                    title="Operatorlar rejasi yig‘indisiga qaytarish"
                    aria-label="Jamoa maqsadini avto holatga qaytarish"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#8E9694] hover:text-[#F9FAFB] bg-[#1C2120] border border-[#232927] rounded-xl transition-colors whitespace-nowrap"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Avto</span>
                  </button>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="bulk-target-input" className="text-xs text-[#8E9694] font-medium">
                Barchaga reja:
              </label>
              <input
                id="bulk-target-input"
                type="text"
                value={bulkTargetInput}
                onChange={(e) => setBulkTargetInput(formatUzs(parseUzsInput(e.target.value)))}
                className="w-32 px-2.5 py-1.5 text-xs font-mono-num bg-[#1C2120] border border-[#232927] rounded-xl text-[#F9FAFB] focus:outline-none focus:border-[#22C55E]/60"
              />
              <button
                type="button"
                onClick={handleBulkSave}
                disabled={bulkSaving}
                className="px-3.5 py-1.5 text-xs font-bold text-[#06130B] bg-[#22C55E] hover:bg-[#16A34A] rounded-xl transition-colors whitespace-nowrap"
              >
                {bulkSaving ? 'Saqlanmoqda...' : 'Hammaga qo‘llash'}
              </button>
            </div>
          </div>
        </div>

        {/* Mobile Worker Cards */}
        <div className="sm:hidden divide-y divide-[#232927]">
          {board.entries.map((entry) => {
            const op = entry.operator;
            const draftValue =
              targetDrafts[op.id] !== undefined
                ? targetDrafts[op.id]
                : formatUzs(op.weeklyTarget);
            const isSaving = savingId === op.id;

            return (
              <div key={op.id} className="py-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  {editingOpId === op.id ? (
                    <div className="flex-1 flex items-center gap-1.5 min-w-0">
                      <span className="font-mono-num text-xs text-[#8E9694]">{op.slotNumber}.</span>
                      <input
                        type="text"
                        value={editingOpName}
                        onChange={(e) => setEditingOpName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            void handleSaveRenameOp(op.id);
                          } else if (e.key === 'Escape') {
                            handleCancelRenameOp();
                          }
                        }}
                        aria-label={`${op.name} yangi ismi (mobil)`}
                        className="flex-1 min-w-0 px-2 py-1 text-xs font-medium bg-[#1C2120] border border-[#22C55E] rounded-lg text-[#F9FAFB] focus:outline-none"
                        autoFocus
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveRenameOp(op.id)}
                        disabled={savingNameId === op.id}
                        aria-label="Operator nomini saqlash"
                        className="p-1 text-[#06130B] bg-[#22C55E] hover:bg-[#16A34A] rounded-lg disabled:opacity-60"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={handleCancelRenameOp}
                        aria-label="Bekor qilish"
                        className="p-1 text-[#8E9694] bg-[#1C2120] border border-[#232927] rounded-lg"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="font-semibold text-sm text-[#F9FAFB] truncate">
                        {op.slotNumber}. {op.name}
                      </span>
                      {onUpdateOperatorName && (
                        <button
                          type="button"
                          onClick={() => handleStartRenameOp(op)}
                          aria-label={`${op.name} nomini o‘zgartirish (mobil)`}
                          className="p-1 text-[#8E9694] hover:text-[#22C55E] hover:bg-[#1C2120] rounded"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                  <span className="font-mono-num text-xs font-bold text-[#22C55E] shrink-0">
                    {entry.targetProgressPct}%
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#8E9694]">
                    Kassa: <strong className="font-mono-num text-[#F9FAFB]">{formatUzs(entry.acceptedKassa)}</strong>
                  </span>
                  <span className="font-mono-num text-[#22C55E]">
                    12%: {formatUzs(entry.operatorPayout12)}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    aria-label={`${op.name} haftalik rejasi (mobil)`}
                    value={draftValue}
                    onChange={(e) =>
                      setTargetDrafts((prev) => ({
                        ...prev,
                        [op.id]: formatUzs(parseUzsInput(e.target.value)),
                      }))
                    }
                    className="flex-1 px-2.5 py-1.5 text-xs font-mono-num bg-[#1C2120] border border-[#232927] rounded-lg text-[#F9FAFB]"
                  />
                  <button
                    type="button"
                    onClick={() => handleSaveTarget(op)}
                    disabled={isSaving}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#4ADE80] bg-[#22C55E]/15 border border-[#22C55E]/30 rounded-lg whitespace-nowrap"
                  >
                    <Save className="w-3 h-3" />
                    <span>{isSaving ? '...' : 'Saqlash'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Desktop Table */}
        <div className="hidden sm:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#232927] text-xs font-semibold text-[#8E9694]">
                <th className="py-2.5 pr-4">#</th>
                <th className="py-2.5 pr-4">Ishchi</th>
                <th className="py-2.5 pr-4 text-right">Zakas</th>
                <th className="py-2.5 pr-4 text-right">Qabul qilingan kassa</th>
                <th className="py-2.5 pr-4 text-right">12% Ulush</th>
                <th className="py-2.5 pr-4">Haftalik reja (so‘m)</th>
                <th className="py-2.5 text-right">Bajarildi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#232927] text-sm">
              {board.entries.map((entry) => {
                const op = entry.operator;
                const draftValue =
                  targetDrafts[op.id] !== undefined
                    ? targetDrafts[op.id]
                    : formatUzs(op.weeklyTarget);
                const isSaving = savingId === op.id;

                return (
                  <tr key={op.id} className="hover:bg-[#1C2120]/60 transition-colors">
                    <td className="py-2.5 pr-4 font-mono-num text-xs text-[#8E9694]">
                      {op.slotNumber}
                    </td>
                    <td className="py-2.5 pr-4 font-semibold text-[#F9FAFB]">
                      {editingOpId === op.id ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={editingOpName}
                            onChange={(e) => setEditingOpName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                void handleSaveRenameOp(op.id);
                              } else if (e.key === 'Escape') {
                                handleCancelRenameOp();
                              }
                            }}
                            aria-label={`${op.name} yangi ismi`}
                            className="w-40 px-2.5 py-1 text-xs font-medium bg-[#1C2120] border border-[#22C55E] rounded-lg text-[#F9FAFB] focus:outline-none"
                            autoFocus
                          />
                          <button
                            type="button"
                            onClick={() => handleSaveRenameOp(op.id)}
                            disabled={savingNameId === op.id}
                            aria-label="Operator nomini saqlash"
                            className="p-1 text-[#06130B] bg-[#22C55E] hover:bg-[#16A34A] rounded-lg disabled:opacity-60"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={handleCancelRenameOp}
                            aria-label="Bekor qilish"
                            className="p-1 text-[#8E9694] hover:text-[#F9FAFB] hover:bg-[#1C2120] rounded-lg"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5">
                          <span>{op.name}</span>
                          {onUpdateOperatorName && (
                            <button
                              type="button"
                              onClick={() => handleStartRenameOp(op)}
                              aria-label={`${op.name} nomini o‘zgartirish`}
                              title="Nomini o‘zgartirish"
                              className="p-1 text-[#8E9694] hover:text-[#22C55E] hover:bg-[#1C2120] rounded transition-colors"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono-num text-xs text-[#8E9694]">
                      {entry.acceptedCount} / {entry.ordersCount}
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono-num font-bold text-[#F9FAFB] whitespace-nowrap">
                      {formatUzs(entry.acceptedKassa)}
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono-num text-[#22C55E] whitespace-nowrap">
                      {formatUzs(entry.operatorPayout12)}
                    </td>
                    <td className="py-2.5 pr-4">
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          aria-label={`${op.name} haftalik rejasi`}
                          value={draftValue}
                          onChange={(e) =>
                            setTargetDrafts((prev) => ({
                              ...prev,
                              [op.id]: formatUzs(parseUzsInput(e.target.value)),
                            }))
                          }
                          className="w-28 px-2.5 py-1 text-xs font-mono-num bg-[#1C2120] border border-[#232927] rounded-lg text-[#F9FAFB] focus:outline-none focus:border-[#22C55E]/60"
                        />
                        <button
                          type="button"
                          onClick={() => handleSaveTarget(op)}
                          disabled={isSaving}
                          aria-label={`${op.name} rejasini saqlash`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#4ADE80] bg-[#22C55E]/15 hover:bg-[#22C55E]/25 border border-[#22C55E]/30 rounded-lg transition-colors whitespace-nowrap"
                        >
                          <Save className="w-3 h-3" />
                          <span>{isSaving ? '...' : 'Saqlash'}</span>
                        </button>
                      </div>
                    </td>
                    <td className="py-2.5 text-right font-mono-num text-xs font-bold text-[#F9FAFB]">
                      {entry.targetProgressPct}%
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* All Orders in Exact Template Format */}
      <section aria-label="Zakaslar shablon ko‘rinishida" className="bento-card rounded-2xl p-5 space-y-4">
        <div>
          <h2 className="text-base font-bold text-[#F9FAFB]">
            Barcha zakaslar (shablon ko‘rinishida)
          </h2>
          <p className="text-xs text-[#8E9694]">
            Har bir buyurtma Becall shablonida ko‘rsatiladi va bir bosishda nusxalanadi
          </p>
        </div>

        <OrderFilterBar
          orders={orders}
          criteria={filterCriteria}
          onChange={setFilterCriteria}
          filteredCount={filteredOrders.length}
          searchAriaLabel="Shablon zakaslarni qidirish"
          searchPlaceholder="Klient, operator, viloyat, sana..."
          statusTabs={[
            { key: 'all', label: `Barchasi (${orders.length})` },
            { key: 'zakas', label: `Zakas (${companyStats.zakasCount})` },
            { key: 'yolda', label: `Yo‘lda (${companyStats.inTransitCount})` },
            { key: 'uspeshno', label: `Uspeshno (${companyStats.acceptedCount})` },
            { key: 'ndz', label: `NDZ (${companyStats.ndzCount})` },
            { key: 'atkaz', label: `Atkaz (${companyStats.atkazCount})` },
          ]}
        />

        {filteredOrders.length === 0 ? (
          <p className="text-sm text-[#8E9694] py-6 text-center">
            Buyurtmalar topilmadi
          </p>
        ) : (
          <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredOrders.map((order) => (
              <OrderTemplateCard key={order.id} order={order} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
