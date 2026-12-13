import test from 'node:test';
import assert from 'node:assert/strict';
import type { Order, ProblemChatMessage } from '../types/becall';
import {
  buildChatTimeline,
  countOpenIssues,
  countUnreadChatMessages,
  filterChatMessages,
  formatChatDateLabel,
  formatOrderChatSummary,
  getInitials,
  validateChatText,
} from './chatHelpers';

const baseMsg = (overrides: Partial<ProblemChatMessage>): ProblemChatMessage => ({
  id: 'm1',
  senderUid: 'u1',
  senderName: 'Sardor Sobirov',
  senderRole: 'operator',
  text: 'Salom jamoa',
  messageType: 'text',
  createdAt: '2026-12-13T10:00:00.000Z',
  updatedAt: '2026-12-13T10:00:00.000Z',
  ...overrides,
});

test('validateChatText trims whitespace and rejects empty messages', () => {
  const bad = validateChatText('   \n  ');
  assert.equal(bad.valid, false);
  assert.ok(bad.error);

  const ok = validateChatText('  Mijoz telefon ko‘tarmayapti  ');
  assert.equal(ok.valid, true);
  assert.equal(ok.text, 'Mijoz telefon ko‘tarmayapti');
});

test('formatChatDateLabel returns Bugun, Kecha, and DD.MM.YYYY accurately', () => {
  const now = new Date(2026, 11, 13, 14, 0, 0);
  const todayIso = new Date(2026, 11, 13, 9, 30, 0).toISOString();
  const yesterdayIso = new Date(2026, 11, 12, 18, 0, 0).toISOString();
  const olderIso = new Date(2026, 11, 9, 12, 0, 0).toISOString();

  assert.equal(formatChatDateLabel(todayIso, now), 'Bugun');
  assert.equal(formatChatDateLabel(yesterdayIso, now), 'Kecha');
  assert.equal(formatChatDateLabel(olderIso, now), '09.12.2026');
});

test('buildChatTimeline groups consecutive messages from same sender within 5 minutes', () => {
  const now = new Date(2026, 11, 13, 15, 0, 0);
  const t1 = new Date(2026, 11, 13, 10, 0, 0).toISOString();
  const t2 = new Date(2026, 11, 13, 10, 2, 0).toISOString();
  const t3 = new Date(2026, 11, 13, 10, 3, 0).toISOString();

  const timeline = buildChatTimeline(
    [
      baseMsg({ id: 'm1', senderUid: 'op1', createdAt: t1 }),
      baseMsg({ id: 'm2', senderUid: 'op1', createdAt: t2 }),
      baseMsg({ id: 'm3', senderUid: 'op1', replyToId: 'm1', createdAt: t3 }),
    ],
    now,
  );

  assert.equal(timeline[0].kind, 'date');
  assert.equal(timeline[1].kind, 'message');
  if (timeline[1].kind === 'message') assert.equal(timeline[1].isContinuation, false);
  if (timeline[2].kind === 'message') assert.equal(timeline[2].isContinuation, true);
  // Replies start a fresh header bubble
  if (timeline[3].kind === 'message') assert.equal(timeline[3].isContinuation, false);
});

test('filterChatMessages and countOpenIssues filter by issue status and query', () => {
  const msgs: ProblemChatMessage[] = [
    baseMsg({ id: 'm1', messageType: 'text', text: 'Hammaga xayrli kun' }),
    baseMsg({
      id: 'm2',
      messageType: 'issue',
      issueStatus: 'open',
      text: 'Kitob tumanida mijoz manzilini topolmayapman',
      orderSummary: 'Достов Елбек · 914673441',
    }),
    baseMsg({
      id: 'm3',
      messageType: 'issue',
      issueStatus: 'resolved',
      text: 'Urgut zakasi hal qilindi',
    }),
  ];

  assert.equal(countOpenIssues(msgs), 1);
  assert.equal(filterChatMessages(msgs, 'all', '').length, 3);
  assert.equal(filterChatMessages(msgs, 'open_issues', '').length, 1);
  assert.equal(filterChatMessages(msgs, 'resolved', '').length, 1);
  assert.equal(filterChatMessages(msgs, 'all', '914673441').length, 1);
});

test('countUnreadChatMessages excludes own messages and counts only messages after lastSeenIso', () => {
  const msgs: ProblemChatMessage[] = [
    baseMsg({ id: 'm1', senderUid: 'other', createdAt: '2026-12-13T08:00:00.000Z' }),
    baseMsg({ id: 'm2', senderUid: 'me', createdAt: '2026-12-13T10:00:00.000Z' }),
    baseMsg({ id: 'm3', senderUid: 'other', createdAt: '2026-12-13T11:00:00.000Z' }),
  ];

  assert.equal(countUnreadChatMessages(msgs, 'me', null), 2);
  assert.equal(countUnreadChatMessages(msgs, 'me', '2026-12-13T09:00:00.000Z'), 1);
  assert.equal(countUnreadChatMessages(msgs, 'me', '2026-12-13T12:00:00.000Z'), 0);
});

test('formatOrderChatSummary and getInitials build clean labels', () => {
  const order = {
    clientName: 'Достов Елбек',
    phone: '914673441',
    region: 'Qashqadaryo',
    district: 'Kitob',
    status: 'ndz',
  } as Order;
  assert.equal(
    formatOrderChatSummary(order),
    'Достов Елбек · 914673441 · Qashqadaryo, Kitob · NDZ',
  );
  assert.equal(getInitials('Sardor Sobirov'), 'SS');
  assert.equal(getInitials('Logist'), 'LO');
});
