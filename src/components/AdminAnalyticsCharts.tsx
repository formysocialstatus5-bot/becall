import { useId, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, TrendingUp, User } from 'lucide-react';
import type { OperatorProfile, Order } from '../types/becall';
import {
  buildCycleDailyKassaSeries,
  buildOperatorSalesGrowthSeries,
  buildWeeklyKassaSeries,
  type CycleDayKassaPoint,
  type WeeklyKassaPoint,
} from '../utils/analytics';
import { formatUzs } from '../utils/calculations';
import { MiniSparkline } from './BentoVisuals';

interface AdminAnalyticsChartsProps {
  operators: readonly OperatorProfile[];
  orders: readonly Order[];
}

type DynamicsMode = 'cycle' | 'weeks';
type GrowthScope = 'top8' | 'all';

function formatCompactUzsAxis(value: number): string {
  if (!Number.isFinite(value) || value === 0) return '0';
  if (Math.abs(value) >= 1_000_000) {
    const mln = value / 1_000_000;
    const formatted = Number.isInteger(mln) ? mln.toString() : mln.toFixed(1);
    return `${formatted} mln`;
  }
  if (Math.abs(value) >= 1_000) {
    return `${Math.round(value / 1_000)} ming`;
  }
  return value.toString();
}

interface TooltipPayloadEntry<T> {
  payload?: T;
}

interface CycleChartViewPoint extends CycleDayKassaPoint {
  cumulativePipelineKassa: number | null;
}

function CycleTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: TooltipPayloadEntry<CycleChartViewPoint>[];
}) {
  if (!active || !payload || payload.length === 0 || !payload[0].payload) return null;
  const pt = payload[0].payload;
  return (
    <div className="bg-[#1C2120]/95 backdrop-blur-md border border-[#232927] rounded-xl shadow-xl px-3.5 py-2.5 text-xs space-y-1.5">
      <div className="font-bold text-[#F9FAFB]">
        {pt.dayLabel} ({pt.dateLabel})
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="text-[#8E9694]">Jami qabul qilingan:</span>
        <span className="font-mono-num font-bold text-[#22C55E]">
          {formatUzs(pt.cumulativeAcceptedKassa ?? pt.acceptedKassa)} so‘m
        </span>
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="text-[#8E9694]">Shu kungi tushum:</span>
        <span className="font-mono-num text-[#F9FAFB]">
          {formatUzs(pt.acceptedKassa)} so‘m
        </span>
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="text-[#8E9694]">Yo‘lda / Zakas:</span>
        <span className="font-mono-num font-semibold text-[#F59E0B]">
          {formatUzs(pt.cumulativePipelineKassa ?? pt.pipelineKassa)} so‘m
        </span>
      </div>
    </div>
  );
}

function WeeksTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: TooltipPayloadEntry<WeeklyKassaPoint>[];
}) {
  if (!active || !payload || payload.length === 0 || !payload[0].payload) return null;
  const pt = payload[0].payload;
  return (
    <div className="bg-[#1C2120]/95 backdrop-blur-md border border-[#232927] rounded-xl shadow-xl px-3.5 py-2.5 text-xs space-y-1.5">
      <div className="font-bold text-[#F9FAFB]">Hafta: {pt.weekLabel}</div>
      <div className="flex items-center justify-between gap-4">
        <span className="text-[#8E9694]">Qabul qilingan:</span>
        <span className="font-mono-num font-bold text-[#22C55E]">
          {formatUzs(pt.acceptedKassa)} so‘m
        </span>
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="text-[#8E9694]">Yo‘lda / Zakas:</span>
        <span className="font-mono-num font-semibold text-[#F59E0B]">
          {formatUzs(pt.pipelineKassa)} so‘m
        </span>
      </div>
    </div>
  );
}

export function AdminAnalyticsCharts({ operators, orders }: AdminAnalyticsChartsProps) {
  const uid = useId().replace(/:/g, '');
  const [dynamicsMode, setDynamicsMode] = useState<DynamicsMode>('cycle');
  const [growthScope, setGrowthScope] = useState<GrowthScope>('top8');

  const cycleData = useMemo(
    () => buildCycleDailyKassaSeries(operators, orders),
    [operators, orders],
  );
  const cycleChartPoints = useMemo<CycleChartViewPoint[]>(() => {
    let runningPipeline = 0;
    return cycleData.points.map((pt) => {
      runningPipeline += pt.pipelineKassa;
      return {
        ...pt,
        cumulativePipelineKassa: pt.isElapsed ? runningPipeline : null,
      };
    });
  }, [cycleData.points]);
  const weeklyData = useMemo(
    () => buildWeeklyKassaSeries(operators, orders),
    [operators, orders],
  );
  const growthData = useMemo(
    () => buildOperatorSalesGrowthSeries(operators, orders),
    [operators, orders],
  );

  const displayedOperators = useMemo(
    () => (growthScope === 'top8' ? growthData.entries.slice(0, 8) : growthData.entries),
    [growthData.entries, growthScope],
  );

  const hasAnyData = operators.length > 0 || orders.length > 0;
  const totalPipeline = useMemo(
    () =>
      dynamicsMode === 'cycle'
        ? cycleData.totalPipelineKassa
        : weeklyData.reduce((sum, p) => sum + p.pipelineKassa, 0),
    [dynamicsMode, cycleData.totalPipelineKassa, weeklyData],
  );

  return (
    <section
      aria-label="Haftalik kassa dinamikasi va operatorlar savdo o‘sishi"
      className="grid lg:grid-cols-12 gap-4 items-stretch"
    >
      {/* Left Wide Interactive Spline Area Chart */}
      <div className="lg:col-span-7 min-w-0 bento-card-glow rounded-2xl p-5 flex flex-col justify-between gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="space-y-0.5 min-w-0">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[#22C55E] shrink-0" />
              <h2 className="text-base font-bold text-[#F9FAFB]">
                Haftalik kassa dinamikasi
              </h2>
            </div>
            <p className="text-xs text-[#8E9694] font-mono-num">
              Qabul qilingan: <strong className="text-[#22C55E]">{formatUzs(cycleData.totalAcceptedKassa)} so‘m</strong>
            </p>
          </div>

          <div
            className="inline-flex items-center gap-1 p-1 bg-[#0B0E0D] border border-[#232927] rounded-xl shrink-0 self-start"
            role="tablist"
            aria-label="Kassa dinamikasi ko‘rinishi"
          >
            <button
              type="button"
              role="tab"
              aria-selected={dynamicsMode === 'cycle'}
              onClick={() => setDynamicsMode('cycle')}
              className={`px-3 py-1 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                dynamicsMode === 'cycle'
                  ? 'bg-[#1C2120] text-[#F9FAFB] border border-[#22C55E]/35'
                  : 'text-[#8E9694] hover:text-[#F9FAFB]'
              }`}
            >
              Kunlik
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={dynamicsMode === 'weeks'}
              onClick={() => setDynamicsMode('weeks')}
              className={`px-3 py-1 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                dynamicsMode === 'weeks'
                  ? 'bg-[#1C2120] text-[#F9FAFB] border border-[#22C55E]/35'
                  : 'text-[#8E9694] hover:text-[#F9FAFB]'
              }`}
            >
              Haftalik ({weeklyData.length})
            </button>
          </div>
        </div>

        {!hasAnyData ? (
          <div className="h-[280px] flex flex-col items-center justify-center text-center px-4 border border-dashed border-[#232927] rounded-xl bg-[#0B0E0D]/40">
            <p className="text-sm font-semibold text-[#F9FAFB]">
              Grafik uchun ma’lumot yo‘q
            </p>
            <p className="text-xs text-[#8E9694] mt-1 max-w-xs">
              Buyurtmalar kiritilgach haftalik kassa o‘sishi shu yerda ko‘rinadi.
            </p>
          </div>
        ) : (
          <>
            <div className="w-full h-[280px] min-w-0" data-testid="weekly-kassa-chart">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                {dynamicsMode === 'cycle' ? (
                  <AreaChart
                    data={cycleChartPoints}
                    margin={{ top: 12, right: 16, left: 0, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id={`emeraldFill-${uid}`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#22C55E" stopOpacity={0.28} />
                        <stop offset="100%" stopColor="#22C55E" stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id={`amberFill-${uid}`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#F59E0B" stopOpacity={0.25} />
                        <stop offset="100%" stopColor="#F59E0B" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#232927" vertical={false} />
                    <XAxis
                      dataKey="dayLabel"
                      tick={{ fontSize: 11, fill: '#8E9694' }}
                      axisLine={{ stroke: '#232927' }}
                      tickLine={false}
                      interval={0}
                      padding={{ left: 6, right: 10 }}
                    />
                    <YAxis
                      tickFormatter={formatCompactUzsAxis}
                      tick={{ fontSize: 11, fill: '#8E9694' }}
                      axisLine={false}
                      tickLine={false}
                      width={60}
                    />
                    <Tooltip
                      content={<CycleTooltip />}
                      cursor={{ stroke: '#22C55E', strokeWidth: 1, strokeDasharray: '4 4' }}
                    />
                    <Area
                      type="monotone"
                      dataKey="cumulativeAcceptedKassa"
                      name="Qabul qilingan"
                      stroke="#22C55E"
                      strokeWidth={2.5}
                      fill={`url(#emeraldFill-${uid})`}
                      dot={{ r: 3.5, fill: '#22C55E', stroke: '#0B0E0D', strokeWidth: 1.5 }}
                      activeDot={{ r: 5, fill: '#22C55E', stroke: '#0B0E0D', strokeWidth: 2 }}
                      connectNulls={false}
                      isAnimationActive={false}
                    />
                    <Area
                      type="monotone"
                      dataKey="cumulativePipelineKassa"
                      name="Yo‘lda / Zakas"
                      stroke="#F59E0B"
                      strokeWidth={2}
                      fill={`url(#amberFill-${uid})`}
                      dot={{ r: 3, fill: '#F59E0B', stroke: '#0B0E0D', strokeWidth: 1.5 }}
                      activeDot={{ r: 4, fill: '#F59E0B', stroke: '#0B0E0D', strokeWidth: 2 }}
                      connectNulls={false}
                      isAnimationActive={false}
                    />
                  </AreaChart>
                ) : (
                  <AreaChart
                    data={weeklyData}
                    margin={{ top: 12, right: 16, left: 0, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id={`emeraldWeekFill-${uid}`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#22C55E" stopOpacity={0.28} />
                        <stop offset="100%" stopColor="#22C55E" stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id={`amberWeekFill-${uid}`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#F59E0B" stopOpacity={0.25} />
                        <stop offset="100%" stopColor="#F59E0B" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#232927" vertical={false} />
                    <XAxis
                      dataKey="weekLabel"
                      tick={{ fontSize: 11, fill: '#8E9694' }}
                      axisLine={{ stroke: '#232927' }}
                      tickLine={false}
                    />
                    <YAxis
                      tickFormatter={formatCompactUzsAxis}
                      tick={{ fontSize: 11, fill: '#8E9694' }}
                      axisLine={false}
                      tickLine={false}
                      width={60}
                    />
                    <Tooltip
                      content={<WeeksTooltip />}
                      cursor={{ stroke: '#22C55E', strokeWidth: 1, strokeDasharray: '4 4' }}
                    />
                    <Area
                      type="monotone"
                      dataKey="acceptedKassa"
                      name="Qabul qilingan"
                      stroke="#22C55E"
                      strokeWidth={2.5}
                      fill={`url(#emeraldWeekFill-${uid})`}
                      dot={{ r: 4, fill: '#22C55E', stroke: '#0B0E0D', strokeWidth: 1.5 }}
                      activeDot={{ r: 5, fill: '#22C55E', stroke: '#0B0E0D', strokeWidth: 2 }}
                      isAnimationActive={false}
                    />
                    <Area
                      type="monotone"
                      dataKey="pipelineKassa"
                      name="Yo‘lda / Zakas"
                      stroke="#F59E0B"
                      strokeWidth={2}
                      fill={`url(#amberWeekFill-${uid})`}
                      dot={{ r: 3.5, fill: '#F59E0B', stroke: '#0B0E0D', strokeWidth: 1.5 }}
                      activeDot={{ r: 4, fill: '#F59E0B', stroke: '#0B0E0D', strokeWidth: 2 }}
                      isAnimationActive={false}
                    />
                  </AreaChart>
                )}
              </ResponsiveContainer>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 text-xs text-[#8E9694] pt-3 border-t border-[#232927]">
              <div className="flex flex-wrap items-center gap-4">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#22C55E]" aria-hidden="true" />
                  <span>Qabul qilingan (Uspeshno)</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#F59E0B]" aria-hidden="true" />
                  <span>Yo‘lda / Zakas</span>
                </span>
              </div>
              <div className="font-mono-num text-[#F9FAFB]">
                Zaxira: <span className="text-[#F59E0B]">{formatUzs(totalPipeline)} so‘m</span>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Right Operator Sales Growth List Panel with Mini Sparklines */}
      <div className="lg:col-span-5 min-w-0 bento-card rounded-2xl p-5 flex flex-col gap-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="space-y-0.5 min-w-0">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-[#22C55E] shrink-0" />
              <h2 className="text-base font-bold text-[#F9FAFB]">
                Operatorlar savdo o‘sishi
              </h2>
            </div>
            <p className="text-xs text-[#8E9694] font-mono-num">
              O‘rtacha reja: <strong className="text-[#F9FAFB]">{growthData.avgTargetProgressPct}%</strong>
            </p>
          </div>

          <div
            className="inline-flex items-center gap-1 p-1 bg-[#0B0E0D] border border-[#232927] rounded-xl shrink-0 self-start"
            role="tablist"
            aria-label="Operatorlar ro‘yxati ko‘lami"
          >
            <button
              type="button"
              role="tab"
              aria-selected={growthScope === 'top8'}
              onClick={() => setGrowthScope('top8')}
              className={`px-3 py-1 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                growthScope === 'top8'
                  ? 'bg-[#1C2120] text-[#F9FAFB] border border-[#22C55E]/35'
                  : 'text-[#8E9694] hover:text-[#F9FAFB]'
              }`}
            >
              Top 8
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={growthScope === 'all'}
              onClick={() => setGrowthScope('all')}
              className={`px-3 py-1 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                growthScope === 'all'
                  ? 'bg-[#1C2120] text-[#F9FAFB] border border-[#22C55E]/35'
                  : 'text-[#8E9694] hover:text-[#F9FAFB]'
              }`}
            >
              Barchasi ({growthData.entries.length})
            </button>
          </div>
        </div>

        {displayedOperators.length === 0 ? (
          <div className="h-[280px] flex flex-col items-center justify-center text-center px-4 border border-dashed border-[#232927] rounded-xl bg-[#0B0E0D]/40">
            <p className="text-sm font-semibold text-[#F9FAFB]">
              Operatorlar savdosi hali shakllanmagan
            </p>
            <p className="text-xs text-[#8E9694] mt-1 max-w-xs">
              Operatorlar ro‘yxati faollashgach savdo ko‘rsatkichlari bu yerda chiqadi.
            </p>
          </div>
        ) : (
          <div
            className="space-y-2 max-h-[306px] overflow-y-auto pr-1"
            data-testid="operator-growth-chart"
          >
            {displayedOperators.map((op, idx) => {
              const isHigh = op.targetProgressPct >= 30 || op.acceptedKassa > 0;
              const spark = [
                Math.round(op.acceptedKassa * 0.25),
                Math.round(op.acceptedKassa * 0.6),
                op.acceptedKassa,
                op.acceptedKassa + op.pipelineKassa,
              ];
              return (
                <div
                  key={op.operatorId}
                  className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl bg-[#1C2120]/60 border border-[#232927] hover:border-[#22C55E]/30 transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <div
                      className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 text-xs font-bold font-mono-num border ${
                        idx < 3
                          ? 'bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/35'
                          : 'bg-[#0B0E0D] text-[#8E9694] border-[#232927]'
                      }`}
                    >
                      {idx < 3 ? op.slotNumber : <User className="w-3.5 h-3.5" />}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#F9FAFB] truncate">
                        {op.slotNumber}. {op.name}
                      </div>
                      <div className="text-[11px] text-[#8E9694] font-mono-num truncate">
                        {formatUzs(op.acceptedKassa)} so‘m · {op.targetProgressPct}%
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <MiniSparkline
                      values={spark}
                      accent={isHigh ? 'emerald' : 'amber'}
                      width={58}
                      height={24}
                    />
                    <span
                      className={`text-[11px] font-bold font-mono-num px-2 py-0.5 rounded-full border ${
                        isHigh
                          ? 'bg-[#22C55E]/15 text-[#4ADE80] border-[#22C55E]/30'
                          : 'bg-[#F59E0B]/15 text-[#FBBF24] border-[#F59E0B]/30'
                      }`}
                    >
                      {op.targetProgressPct}%
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
