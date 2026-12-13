import { useId, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, Check, Pencil, RotateCcw, X } from 'lucide-react';
import { formatUzs, parseUzsInput } from '../utils/calculations';

interface MiniSparklineProps {
  values: readonly number[];
  accent?: 'emerald' | 'amber';
  width?: number;
  height?: number;
  className?: string;
}

function buildSmoothPath(points: { x: number; y: number }[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const cx = ((p0.x + p1.x) / 2).toFixed(1);
    d += ` C ${cx} ${p0.y.toFixed(1)}, ${cx} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
  }
  return d;
}

export function MiniSparkline({
  values,
  accent = 'emerald',
  width = 96,
  height = 40,
  className = '',
}: MiniSparklineProps) {
  const uid = useId().replace(/:/g, '');
  const strokeColor = accent === 'amber' ? '#F59E0B' : '#22C55E';
  const safeValues = values.length >= 2 ? values : [0, values[0] ?? 0, values[0] ?? 0];
  const min = Math.min(...safeValues);
  const max = Math.max(...safeValues);
  const span = max - min || 1;
  const padY = 5;
  const padX = 2;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  const coords = safeValues.map((v, idx) => {
    const x = padX + (idx / Math.max(1, safeValues.length - 1)) * innerW;
    const norm = max === min ? 0.55 : (v - min) / span;
    const y = padY + (1 - norm) * innerH;
    return { x, y };
  });

  const linePath = buildSmoothPath(coords);
  const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${height} L ${coords[0].x.toFixed(1)} ${height} Z`;

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      fill="none"
      aria-hidden="true"
      className={`overflow-visible shrink-0 ${className}`}
    >
      <defs>
        <linearGradient id={`spark-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={strokeColor} stopOpacity="0.28" />
          <stop offset="100%" stopColor={strokeColor} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#spark-${uid})`} />
      <path
        d={linePath}
        stroke={strokeColor}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

interface MetricBentoCardProps {
  title: string;
  subtitle: string;
  value: string;
  trendLabel: string;
  trendPositive?: boolean;
  accent?: 'emerald' | 'amber';
  sparkValues: readonly number[];
}

export function MetricBentoCard({
  title,
  subtitle,
  value,
  trendLabel,
  trendPositive = true,
  accent = 'emerald',
  sparkValues,
}: MetricBentoCardProps) {
  const badgeClasses =
    accent === 'amber' || !trendPositive
      ? 'bg-[#F59E0B]/15 text-[#FBBF24] border-[#F59E0B]/30'
      : 'bg-[#22C55E]/15 text-[#4ADE80] border-[#22C55E]/30';

  return (
    <div className="bento-card-glow rounded-2xl p-5 flex items-center justify-between gap-4 transition-colors hover:border-[#22C55E]/35">
      <div className="min-w-0 space-y-2">
        <div>
          <div className="text-xs font-semibold text-[#F9FAFB] truncate">{title}</div>
          <div className="text-[11px] text-[#8E9694] truncate mt-0.5">{subtitle}</div>
        </div>

        <div className="text-xl sm:text-2xl font-extrabold font-mono-num text-[#F9FAFB] tracking-tight whitespace-nowrap">
          {value}
        </div>

        <div className="inline-flex items-center gap-1.5">
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold border rounded-full font-mono-num whitespace-nowrap ${badgeClasses}`}
          >
            {trendPositive ? (
              <ArrowUpRight className="w-3 h-3" />
            ) : (
              <ArrowDownRight className="w-3 h-3" />
            )}
            <span>{trendLabel}</span>
          </span>
        </div>
      </div>

      <MiniSparkline values={sparkValues} accent={accent} width={92} height={44} />
    </div>
  );
}

interface SemiCircularGaugeProps {
  percentage: number;
  label: string;
  valueText: string;
  subText: string;
  editableTarget?: number;
  isCustomTarget?: boolean;
  onSaveTarget?: (nextTarget: number | null) => Promise<void>;
}

export function SemiCircularGauge({
  percentage,
  label,
  valueText,
  subText,
  editableTarget,
  isCustomTarget = false,
  onSaveTarget,
}: SemiCircularGaugeProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const clamped = Math.max(0, Math.min(100, Math.round(percentage)));
  const radius = 58;
  const cx = 80;
  const cy = 70;
  const circumference = Math.PI * radius;
  const dashOffset = circumference - (clamped / 100) * circumference;

  const openEditor = () => {
    setDraft(formatUzs(editableTarget ?? 0));
    setError(null);
    setEditing(true);
  };

  const handleSave = async () => {
    if (!onSaveTarget) return;
    const numeric = parseUzsInput(draft);
    if (numeric <= 0) {
      setError('Summa 0 dan katta bo‘lsin');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSaveTarget(numeric);
      setEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Saqlashda xatolik');
    } finally {
      setSaving(false);
    }
  };

  const handleResetAuto = async () => {
    if (!onSaveTarget) return;
    setSaving(true);
    setError(null);
    try {
      await onSaveTarget(null);
      setEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Qaytarishda xatolik');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-xl bg-[#0B0E0D]/80 border border-[#232927] p-3.5 space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-[#8E9694]">
        <span className="truncate">{label}</span>
        {onSaveTarget && !editing ? (
          <button
            type="button"
            onClick={openEditor}
            aria-label="Jamoa maqsadini o‘zgartirish"
            title="Jamoa maqsadini o‘zgartirish"
            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-semibold text-[#22C55E] bg-[#22C55E]/10 hover:bg-[#22C55E]/20 border border-[#22C55E]/30 transition-colors shrink-0"
          >
            <Pencil className="w-2.5 h-2.5" />
            <span>Tahrirlash</span>
          </button>
        ) : (
          <span className="w-2 h-2 rounded-full bg-[#22C55E] shrink-0" aria-hidden="true" />
        )}
      </div>

      <div className="flex flex-col items-center pt-0.5">
        <svg width="160" height="78" viewBox="0 0 160 78" className="overflow-visible">
          <defs>
            <linearGradient id="gauge-emerald" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#F59E0B" />
              <stop offset="45%" stopColor="#22C55E" />
              <stop offset="100%" stopColor="#4ADE80" />
            </linearGradient>
          </defs>
          {/* Track arc */}
          <path
            d={`M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${cx + radius} ${cy}`}
            fill="none"
            stroke="#1C2120"
            strokeWidth="9"
            strokeLinecap="round"
          />
          {/* Progress arc */}
          <path
            d={`M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${cx + radius} ${cy}`}
            fill="none"
            stroke="url(#gauge-emerald)"
            strokeWidth="9"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
          />
          <text
            x={cx}
            y={cy - 12}
            textAnchor="middle"
            className="fill-[#F9FAFB] text-[15px] font-extrabold font-mono-num"
          >
            {clamped}%
          </text>
        </svg>

        <div className="mt-1.5 text-center space-y-1 w-full">
          <div className="text-sm font-extrabold font-mono-num text-[#F9FAFB] leading-tight">
            {valueText}
          </div>

          {editing && onSaveTarget ? (
            <div className="pt-1 space-y-1.5 text-left">
              <div className="flex items-center gap-1">
                <input
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(formatUzs(parseUzsInput(e.target.value)))}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleSave();
                    } else if (e.key === 'Escape') {
                      setEditing(false);
                    }
                  }}
                  aria-label="Jamoa haftalik maqsadi (so‘m)"
                  className="flex-1 min-w-0 px-2 py-1 text-xs font-mono-num bg-[#1C2120] border border-[#22C55E] rounded-lg text-[#F9FAFB] focus:outline-none"
                  autoFocus
                />
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={saving}
                  aria-label="Jamoa maqsadini saqlash"
                  className="p-1.5 rounded-lg bg-[#22C55E] hover:bg-[#16A34A] text-[#06130B] disabled:opacity-60 shrink-0"
                >
                  <Check className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  disabled={saving}
                  aria-label="Bekor qilish"
                  className="p-1.5 rounded-lg bg-[#1C2120] hover:bg-[#232927] text-[#8E9694] border border-[#232927] shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              {isCustomTarget && (
                <button
                  type="button"
                  onClick={handleResetAuto}
                  disabled={saving}
                  aria-label="Avto rejaga qaytarish"
                  className="w-full inline-flex items-center justify-center gap-1 px-2 py-1 text-[10px] font-semibold text-[#8E9694] hover:text-[#F9FAFB] bg-[#1C2120] border border-[#232927] rounded-lg transition-colors"
                >
                  <RotateCcw className="w-2.5 h-2.5" />
                  <span>Operatorlar yig‘indisiga qaytarish</span>
                </button>
              )}
              {error && (
                <p role="alert" className="text-[10px] text-rose-300 font-medium">
                  {error}
                </p>
              )}
            </div>
          ) : (
            <div className="flex items-center justify-center gap-1.5">
              <span className="text-[11px] text-[#8E9694] truncate max-w-[180px]">{subText}</span>
              {onSaveTarget && (
                <button
                  type="button"
                  onClick={openEditor}
                  aria-label="Maqsadni tahrirlash"
                  className="text-[#8E9694] hover:text-[#22C55E] transition-colors shrink-0"
                >
                  <Pencil className="w-3 h-3" />
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
