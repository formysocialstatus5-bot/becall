import { useState } from 'react';
import { Check, Copy, Pencil, Trash2 } from 'lucide-react';
import type { Order } from '../types/becall';
import { ORDER_STATUS_META, formatOrderTemplate, formatUzs } from '../utils/calculations';
import { copyTextToClipboard } from '../utils/clipboard';

interface OrderTemplateCardProps {
  order: Order;
  showOperatorHeader?: boolean;
  onEdit?: (order: Order) => void;
  onDelete?: (order: Order) => void;
}

export function OrderTemplateCard({
  order,
  showOperatorHeader = true,
  onEdit,
  onDelete,
}: OrderTemplateCardProps) {
  const [copied, setCopied] = useState(false);
  const statusMeta = ORDER_STATUS_META[order.status] ?? ORDER_STATUS_META.zakas;
  const templateText = formatOrderTemplate(order);

  const handleCopy = async () => {
    const ok = await copyTextToClipboard(templateText);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } else {
      setCopied(false);
    }
  };

  return (
    <article className="bg-[#1C2120]/55 border border-[#232927] rounded-2xl p-4 sm:p-5 flex flex-col gap-3.5 hover:border-[#22C55E]/30 transition-colors">
      <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-[#232927]">
        <div>
          <div className="text-sm font-bold text-[#F9FAFB]">{order.clientName}</div>
          {showOperatorHeader && (
            <div className="text-xs text-[#8E9694] mt-0.5">
              Operator: {order.operatorName} · {order.deliveryDate}
            </div>
          )}
        </div>
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold border rounded-md whitespace-nowrap ${statusMeta.badgeClass}`}
          >
            {statusMeta.shortLabel}
          </span>
          <button
            type="button"
            onClick={handleCopy}
            aria-label={`${order.clientName} shablonini nusxalash`}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
              copied
                ? 'bg-[#22C55E]/15 border-[#22C55E]/40 text-[#4ADE80]'
                : 'bg-[#131716] border-[#232927] text-[#F9FAFB] hover:border-[#22C55E]/40'
            }`}
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#22C55E]" />
                <span>Nusxalandi</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-[#8E9694]" />
                <span>Nusxalash</span>
              </>
            )}
          </button>
        </div>
      </div>

      <dl className="grid grid-cols-1 gap-1.5 text-xs">
        <div className="flex justify-between gap-3">
          <dt className="text-[#8E9694] shrink-0">Kompaniya :</dt>
          <dd className="font-medium text-[#F9FAFB] text-right">{order.company}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-[#8E9694] shrink-0">Maxsulot :</dt>
          <dd className="font-medium text-[#F9FAFB] text-right">{order.product}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-[#8E9694] shrink-0">Mutaxasis :</dt>
          <dd className="font-medium text-[#F9FAFB] text-right">{order.specialist}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-[#8E9694] shrink-0">Klient :</dt>
          <dd className="font-semibold text-[#F9FAFB] text-right">{order.clientName}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-[#8E9694] shrink-0">Nomer :</dt>
          <dd className="font-mono-num font-semibold text-[#F9FAFB] text-right">{order.phone}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-[#8E9694] shrink-0">Viloyat :</dt>
          <dd className="font-medium text-[#F9FAFB] text-right">{order.region}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-[#8E9694] shrink-0">Tuman :</dt>
          <dd className="font-medium text-[#F9FAFB] text-right">{order.district}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-[#8E9694] shrink-0">Orentr :</dt>
          <dd className="font-medium text-[#F9FAFB] text-right">{order.landmark}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-[#8E9694] shrink-0">Son :</dt>
          <dd className="font-mono-num font-semibold text-[#F9FAFB] text-right">{order.quantity}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-[#8E9694] shrink-0">Narx :</dt>
          <dd className="font-mono-num font-bold text-[#22C55E] text-right">
            {formatUzs(order.totalAmount)}
          </dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-[#8E9694] shrink-0">Yetqazish kuni :</dt>
          <dd className="font-mono-num font-medium text-[#F9FAFB] text-right">
            {order.deliveryDate}
          </dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-[#8E9694] shrink-0">Kasallik :</dt>
          <dd className="font-medium text-[#F9FAFB]/90 text-right">{order.condition || '—'}</dd>
        </div>
      </dl>

      {order.logistNote && (
        <div className="pt-2.5 border-t border-[#232927] text-xs text-[#8E9694]">
          <span className="font-semibold text-[#F9FAFB]">Logist izohi:</span> {order.logistNote}
        </div>
      )}

      {(onEdit || onDelete) && (
        <div className="pt-2.5 border-t border-[#232927] flex items-center justify-end gap-2">
          {onEdit && (
            <button
              type="button"
              onClick={() => onEdit(order)}
              aria-label={`${order.clientName} zakasini tahrirlash`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#F9FAFB] bg-[#131716] hover:bg-[#232927] border border-[#232927] rounded-lg transition-colors whitespace-nowrap"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>Tahrirlash</span>
            </button>
          )}
          {onDelete && (
            <button
              type="button"
              onClick={() => onDelete(order)}
              aria-label={`${order.clientName} zakasini o‘chirish`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-rose-300 bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 rounded-lg transition-colors whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>O‘chirish</span>
            </button>
          )}
        </div>
      )}
    </article>
  );
}
