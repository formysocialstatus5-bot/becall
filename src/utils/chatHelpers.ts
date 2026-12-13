import type {
  ChatIssueStatus,
  ChatMessageType,
  Order,
  ProblemChatMessage,
} from '../types/becall';
import { ORDER_STATUS_META, formatDateDDMMYYYY } from './calculations';

export type ChatFilterMode = 'all' | 'open_issues' | 'resolved';

export interface ChatTimelineEntry {
  kind: 'date';
  key: string;
  label: string;
}

export interface ChatMessageEntry {
  kind: 'message';
  key: string;
  message: ProblemChatMessage;
  isContinuation: boolean;
}

export type ChatTimelineItem = ChatTimelineEntry | ChatMessageEntry;

export function formatOrderChatSummary(order: Order): string {
  const statusLabel = ORDER_STATUS_META[order.status]?.shortLabel ?? order.status;
  return `${order.clientName} · ${order.phone} · ${order.region}, ${order.district} · ${statusLabel}`.slice(
    0,
    200,
  );
}

export function sanitizeChatText(rawText: string): string {
  return rawText.trim().slice(0, 2000);
}

export function validateChatText(rawText: string): { valid: boolean; text: string; error?: string } {
  const text = sanitizeChatText(rawText);
  if (!text) {
    return { valid: false, text: '', error: 'Xabar matnini kiriting' };
  }
  return { valid: true, text };
}

export function formatChatTimeHHMM(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '--:--';
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function formatChatDateLabel(isoString: string, now: Date = new Date()): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return 'Bugun';

  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfMsgDay = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const diffDays = Math.round(
    (startOfToday.getTime() - startOfMsgDay.getTime()) / (24 * 60 * 60 * 1000),
  );

  if (diffDays === 0) return 'Bugun';
  if (diffDays === 1) return 'Kecha';
  return formatDateDDMMYYYY(date);
}

export function filterChatMessages(
  messages: ProblemChatMessage[],
  filterMode: ChatFilterMode,
  searchQuery: string,
): ProblemChatMessage[] {
  const q = searchQuery.trim().toLowerCase();

  return messages.filter((msg) => {
    if (filterMode === 'open_issues') {
      if (msg.messageType !== 'issue' || msg.issueStatus === 'resolved') return false;
    } else if (filterMode === 'resolved') {
      if (msg.messageType !== 'issue' || msg.issueStatus !== 'resolved') return false;
    }

    if (!q) return true;
    const haystack = [
      msg.senderName,
      msg.senderRole,
      msg.text,
      msg.orderSummary ?? '',
      msg.replyToText ?? '',
      msg.replyToSender ?? '',
    ]
      .join(' ')
      .toLowerCase();

    return haystack.includes(q);
  });
}

export function buildChatTimeline(
  messages: ProblemChatMessage[],
  now: Date = new Date(),
): ChatTimelineItem[] {
  const sorted = [...messages].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const items: ChatTimelineItem[] = [];

  let lastDateKey = '';
  let prevMsg: ProblemChatMessage | null = null;

  for (const msg of sorted) {
    const d = new Date(msg.createdAt);
    const dateKey = Number.isNaN(d.getTime())
      ? 'invalid'
      : `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

    if (dateKey !== lastDateKey) {
      lastDateKey = dateKey;
      prevMsg = null;
      items.push({
        kind: 'date',
        key: `date_${dateKey}_${items.length}`,
        label: formatChatDateLabel(msg.createdAt, now),
      });
    }

    const timeGapMs =
      prevMsg && !Number.isNaN(d.getTime()) && !Number.isNaN(new Date(prevMsg.createdAt).getTime())
        ? d.getTime() - new Date(prevMsg.createdAt).getTime()
        : Infinity;

    const isContinuation = Boolean(
      prevMsg &&
        prevMsg.senderUid === msg.senderUid &&
        prevMsg.senderRole === msg.senderRole &&
        timeGapMs >= 0 &&
        timeGapMs <= 5 * 60 * 1000 &&
        !msg.replyToId,
    );

    items.push({
      kind: 'message',
      key: msg.id,
      message: msg,
      isContinuation,
    });
    prevMsg = msg;
  }

  return items;
}

export function countOpenIssues(messages: ProblemChatMessage[]): number {
  return messages.filter(
    (m) => m.messageType === 'issue' && m.issueStatus !== 'resolved',
  ).length;
}

export function countUnreadChatMessages(
  messages: ProblemChatMessage[],
  currentUid: string,
  lastSeenIso: string | null | undefined,
): number {
  if (!lastSeenIso) {
    return messages.filter((m) => m.senderUid !== currentUid).length;
  }
  const seenMs = new Date(lastSeenIso).getTime();
  if (Number.isNaN(seenMs)) {
    return messages.filter((m) => m.senderUid !== currentUid).length;
  }
  return messages.filter((m) => {
    if (m.senderUid === currentUid) return false;
    const createdMs = new Date(m.createdAt).getTime();
    return Number.isFinite(createdMs) && createdMs > seenMs;
  }).length;
}

export function buildLastSeenStorageKey(uidOrKey: string): string {
  const clean = (uidOrKey || 'default').trim().replace(/[^a-zA-Z0-9_-]/g, '_');
  return `becall_problem_chat_last_seen_v1_${clean}`;
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'BC';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase();
}

export function resolveIssueStatusOnCreate(
  messageType: ChatMessageType,
): ChatIssueStatus | undefined {
  return messageType === 'issue' ? 'open' : undefined;
}
