import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import {
  AlertCircle,
  ArrowDown,
  CheckCheck,
  CheckCircle2,
  MessageSquare,
  Paperclip,
  Pin,
  PinOff,
  Reply,
  Search,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import type {
  ChatIssueStatus,
  ChatMessageType,
  Order,
  ProblemChatMessage,
  UserRole,
} from '../types/becall';
import {
  type ChatFilterMode,
  buildChatTimeline,
  countOpenIssues,
  filterChatMessages,
  formatChatTimeHHMM,
  formatOrderChatSummary,
  getInitials,
} from '../utils/chatHelpers';

interface ProblemChatViewProps {
  messages: ProblemChatMessage[];
  orders: Order[];
  currentUid: string;
  currentName: string;
  currentRole: UserRole;
  currentOperatorId?: string;
  memberCount: number;
  onSendMessage: (params: {
    text: string;
    messageType: ChatMessageType;
    replyTo?: ProblemChatMessage | null;
    attachedOrder?: Order | null;
  }) => Promise<void>;
  onUpdateMessageStatus: (params: {
    messageId: string;
    issueStatus?: ChatIssueStatus;
    isPinned?: boolean;
  }) => Promise<void>;
  onDeleteMessage: (messageId: string) => Promise<void>;
}

const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Admin',
  logist: 'Logist',
  operator: 'Operator',
};

const ROLE_ACCENT_TEXT: Record<UserRole, string> = {
  admin: 'text-[#22C55E]',
  logist: 'text-[#F59E0B]',
  operator: 'text-[#38BDF8]',
};

const ROLE_AVATAR_STYLE: Record<UserRole, string> = {
  admin: 'bg-[#22C55E]/15 border-[#22C55E]/35 text-[#4ADE80]',
  logist: 'bg-[#F59E0B]/15 border-[#F59E0B]/35 text-[#FBBF24]',
  operator: 'bg-[#38BDF8]/15 border-[#38BDF8]/35 text-[#7DD3FC]',
};

export function ProblemChatView({
  messages,
  orders,
  currentUid,
  currentName,
  currentRole,
  memberCount,
  onSendMessage,
  onUpdateMessageStatus,
  onDeleteMessage,
}: ProblemChatViewProps) {
  const [filterMode, setFilterMode] = useState<ChatFilterMode>('all');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [draftText, setDraftText] = useState('');
  const [messageType, setMessageType] = useState<ChatMessageType>('issue');
  const [replyTarget, setReplyTarget] = useState<ProblemChatMessage | null>(null);
  const [attachedOrder, setAttachedOrder] = useState<Order | null>(null);
  const [orderPickerOpen, setOrderPickerOpen] = useState(false);
  const [orderSearch, setOrderSearch] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [showScrollBottom, setShowScrollBottom] = useState(false);

  const listRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const prevCountRef = useRef(0);

  const openIssueCount = useMemo(() => countOpenIssues(messages), [messages]);
  const pinnedMessage = useMemo(() => {
    const pinned = messages.filter((m) => m.isPinned);
    return pinned.length > 0 ? pinned[pinned.length - 1] : null;
  }, [messages]);

  const filteredMessages = useMemo(
    () => filterChatMessages(messages, filterMode, searchQuery),
    [messages, filterMode, searchQuery],
  );

  const timeline = useMemo(
    () => buildChatTimeline(filteredMessages),
    [filteredMessages],
  );

  const selectableOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    const sorted = [...orders].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    if (!q) return sorted.slice(0, 30);
    return sorted
      .filter((o) =>
        [o.clientName, o.phone, o.region, o.district, o.operatorName, o.status]
          .join(' ')
          .toLowerCase()
          .includes(q),
      )
      .slice(0, 30);
  }, [orders, orderSearch]);

  const scrollToBottom = (behavior: ScrollBehavior = 'smooth') => {
    const el = listRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior });
  };

  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const isInitial = prevCountRef.current === 0 && messages.length > 0;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 140;
    if (isInitial || (messages.length > prevCountRef.current && nearBottom)) {
      scrollToBottom(isInitial ? 'auto' : 'smooth');
    }
    prevCountRef.current = messages.length;
  }, [messages.length]);

  const handleScroll = () => {
    const el = listRef.current;
    if (!el) return;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    setShowScrollBottom(distance > 180);
  };

  const scrollToMessageId = (id: string) => {
    const target = document.getElementById(`chat-msg-${id}`);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const handleSend = async () => {
    const trimmed = draftText.trim();
    if (!trimmed || sending) return;
    setSending(true);
    setSendError(null);
    try {
      await onSendMessage({
        text: trimmed,
        messageType,
        replyTo: replyTarget,
        attachedOrder,
      });
      setDraftText('');
      setReplyTarget(null);
      setAttachedOrder(null);
      setOrderPickerOpen(false);
      requestAnimationFrame(() => scrollToBottom('smooth'));
    } catch (err) {
      setSendError(err instanceof Error ? err.message : 'Xabar yuborishda xatolik');
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  };

  const canModerate = currentRole === 'admin' || currentRole === 'logist';

  return (
    <section
      aria-label="Problema chat guruhi"
      className="bento-card rounded-2xl flex flex-col overflow-hidden h-[72dvh] min-h-[460px] lg:h-[calc(100vh-146px)] max-h-[840px]"
    >
      {/* Telegram Group Header */}
      <div className="px-4 sm:px-6 py-3.5 border-b border-[#232927] bg-[#131716] flex flex-col gap-3 shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-full bg-[#22C55E]/15 border border-[#22C55E]/35 flex items-center justify-center shrink-0">
              <MessageSquare className="w-5 h-5 text-[#22C55E]" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base font-bold text-[#F9FAFB] truncate">
                Problema Chat · Becall Guruhi
              </h1>
              <div className="flex flex-wrap items-center gap-x-2 text-xs text-[#8E9694]">
                <span>{memberCount} ta jamoa a’zosi</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num text-[#F9FAFB]/85">
                  {messages.length} ta xabar
                </span>
                {openIssueCount > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-[#F59E0B] font-mono-num">
                      {openIssueCount} ta ochiq muammo
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              className="inline-flex items-center gap-1 p-1 bg-[#0B0E0D] border border-[#232927] rounded-xl"
              role="tablist"
              aria-label="Xabarlar filtri"
            >
              {(
                [
                  ['all', 'Hammasi'],
                  ['open_issues', 'Muammolar'],
                  ['resolved', 'Hal qilingan'],
                ] as const
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  role="tab"
                  aria-selected={filterMode === mode}
                  onClick={() => setFilterMode(mode)}
                  className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                    filterMode === mode
                      ? 'bg-[#1C2120] text-[#F9FAFB] border border-[#22C55E]/35'
                      : 'text-[#8E9694] hover:text-[#F9FAFB]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                setSearchOpen((v) => !v);
                if (searchOpen) setSearchQuery('');
              }}
              aria-label="Chat ichidan qidirish"
              aria-pressed={searchOpen}
              className={`w-9 h-9 rounded-xl border flex items-center justify-center transition-colors shrink-0 ${
                searchOpen
                  ? 'bg-[#1C2120] border-[#22C55E]/40 text-[#22C55E]'
                  : 'bg-[#0B0E0D] border-[#232927] text-[#8E9694] hover:text-[#F9FAFB]'
              }`}
            >
              <Search className="w-4 h-4" />
            </button>
          </div>
        </div>

        {searchOpen && (
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#8E9694] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Ism, mijoz, telefon yoki muammo matni bo‘yicha qidirish..."
              aria-label="Chat xabarlarini qidirish"
              className="w-full pl-9 pr-8 py-2 text-xs bg-[#0B0E0D] border border-[#232927] rounded-xl text-[#F9FAFB] placeholder-[#8E9694] focus:outline-none focus:border-[#22C55E]/60"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Qidiruvni tozalash"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8E9694] hover:text-[#F9FAFB]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Telegram-style Pinned Message Strip */}
      {pinnedMessage && (
        <div className="px-4 sm:px-6 py-2 bg-[#161B19] border-b border-[#232927] flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={() => scrollToMessageId(pinnedMessage.id)}
            className="min-w-0 flex-1 text-left pl-2.5 border-l-2 border-[#22C55E] hover:opacity-90 transition-opacity"
          >
            <div className="text-[11px] font-semibold text-[#22C55E] flex items-center gap-1.5">
              <Pin className="w-3 h-3" />
              <span>Qadalgan xabar · {pinnedMessage.senderName}</span>
            </div>
            <div className="text-xs text-[#F9FAFB]/85 truncate">
              {pinnedMessage.text}
            </div>
          </button>
          {canModerate && (
            <button
              type="button"
              onClick={() =>
                void onUpdateMessageStatus({
                  messageId: pinnedMessage.id,
                  isPinned: false,
                })
              }
              aria-label="Qadalgan xabarni yechish"
              className="p-1.5 rounded-lg text-[#8E9694] hover:text-[#F9FAFB] hover:bg-[#1C2120] shrink-0"
            >
              <PinOff className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Message Stream */}
      <div className="relative flex-1 min-h-0 bg-[#0B0E0D]">
        <div
          ref={listRef}
          onScroll={handleScroll}
          className="h-full overflow-y-auto px-3 sm:px-6 py-4 space-y-2"
        >
          {timeline.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12 px-4">
              <div className="w-12 h-12 rounded-2xl bg-[#131716] border border-[#232927] flex items-center justify-center mb-3">
                <MessageSquare className="w-6 h-6 text-[#8E9694]" />
              </div>
              <p className="text-sm font-semibold text-[#F9FAFB]">
                {searchQuery || filterMode !== 'all'
                  ? 'Mos keluvchi xabarlar topilmadi'
                  : 'Hozircha guruhda xabarlar yo‘q'}
              </p>
              <p className="text-xs text-[#8E9694] mt-1 max-w-sm">
                Operator, logist yoki admin sifatida zakaslardagi muammolar haqida yozing — barcha jamoa a’zolari real vaqtda ko‘radi.
              </p>
            </div>
          ) : (
            timeline.map((entry) => {
              if (entry.kind === 'date') {
                return (
                  <div key={entry.key} className="flex justify-center py-2">
                    <span className="px-3 py-1 rounded-full bg-[#131716] border border-[#232927] text-[11px] font-semibold text-[#8E9694]">
                      {entry.label}
                    </span>
                  </div>
                );
              }

              const msg = entry.message;
              const isOwn = msg.senderUid === currentUid;
              const isIssue = msg.messageType === 'issue';
              const isResolved = msg.issueStatus === 'resolved';
              const canResolve = isIssue && (canModerate || isOwn);
              const canDelete = currentRole === 'admin' || isOwn;

              return (
                <div
                  key={entry.key}
                  id={`chat-msg-${msg.id}`}
                  className={`flex items-end gap-2.5 group ${
                    isOwn ? 'justify-end' : 'justify-start'
                  } ${entry.isContinuation ? 'mt-0.5' : 'mt-3'}`}
                >
                  {/* Incoming Avatar (Left side, Telegram style) */}
                  {!isOwn && (
                    <div className="w-8 shrink-0">
                      {!entry.isContinuation && (
                        <div
                          className={`w-8 h-8 rounded-full border flex items-center justify-center text-[11px] font-bold ${ROLE_AVATAR_STYLE[msg.senderRole]}`}
                          title={`${msg.senderName} (${ROLE_LABELS[msg.senderRole]})`}
                        >
                          {getInitials(msg.senderName)}
                        </div>
                      )}
                    </div>
                  )}

                  <div
                    className={`max-w-[85%] sm:max-w-[72%] rounded-2xl px-3.5 py-2.5 border transition-colors ${
                      isOwn
                        ? 'bg-[#142A1E] border-[#22C55E]/30 text-[#F9FAFB] rounded-br-md'
                        : 'bg-[#131716] border-[#232927] text-[#F9FAFB] rounded-bl-md'
                    }`}
                  >
                    {/* Author Header */}
                    {!entry.isContinuation && !isOwn && (
                      <div className="flex items-center gap-2 mb-1 text-xs">
                        <span className={`font-bold ${ROLE_ACCENT_TEXT[msg.senderRole]}`}>
                          {msg.senderName}
                        </span>
                        <span className="text-[11px] text-[#8E9694]">
                          {ROLE_LABELS[msg.senderRole]}
                        </span>
                      </div>
                    )}

                    {/* Reply Quote Block */}
                    {msg.replyToId && msg.replyToSender && msg.replyToText && (
                      <button
                        type="button"
                        onClick={() => scrollToMessageId(msg.replyToId!)}
                        className="w-full text-left mb-2 pl-2.5 pr-2 py-1 rounded-r-lg border-l-2 border-[#22C55E] bg-black/25 hover:bg-black/35 transition-colors"
                      >
                        <div className="text-[11px] font-semibold text-[#4ADE80] truncate">
                          {msg.replyToSender}
                        </div>
                        <div className="text-[11px] text-[#8E9694] truncate">
                          {msg.replyToText}
                        </div>
                      </button>
                    )}

                    {/* Attached Order Summary */}
                    {msg.orderSummary && (
                      <div className="mb-2 px-2.5 py-1.5 rounded-xl bg-[#0B0E0D]/80 border border-[#232927] text-[11px] text-[#F9FAFB]/90 flex items-center gap-2">
                        <Paperclip className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" />
                        <span className="truncate font-medium">{msg.orderSummary}</span>
                      </div>
                    )}

                    {/* Message Text */}
                    <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">
                      {msg.text}
                    </p>

                    {/* Meta Footer & Actions */}
                    <div className="mt-1.5 flex flex-wrap items-center justify-between gap-3 text-[11px]">
                      <div className="flex items-center gap-2">
                        {isIssue && (
                          <span
                            className={`inline-flex items-center gap-1 font-semibold ${
                              isResolved ? 'text-[#22C55E]' : 'text-[#F59E0B]'
                            }`}
                          >
                            {isResolved ? (
                              <>
                                <CheckCircle2 className="w-3 h-3" />
                                <span>Hal qilindi</span>
                              </>
                            ) : (
                              <>
                                <AlertCircle className="w-3 h-3" />
                                <span>Ochiq muammo</span>
                              </>
                            )}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 ml-auto">
                        {/* Quick actions */}
                        <div className="flex items-center gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100 transition-opacity">
                          <button
                            type="button"
                            onClick={() => {
                              setReplyTarget(msg);
                              setMessageType('text');
                              inputRef.current?.focus();
                            }}
                            aria-label={`${msg.senderName} xabariga javob berish`}
                            title="Javob berish"
                            className="p-1 rounded-md text-[#8E9694] hover:text-[#F9FAFB] hover:bg-[#1C2120]"
                          >
                            <Reply className="w-3.5 h-3.5" />
                          </button>

                          {canResolve && (
                            <button
                              type="button"
                              onClick={() =>
                                void onUpdateMessageStatus({
                                  messageId: msg.id,
                                  issueStatus: isResolved ? 'open' : 'resolved',
                                })
                              }
                              aria-label={isResolved ? 'Muammoni qayta ochish' : 'Hal qilindi deb belgilash'}
                              title={isResolved ? 'Qayta ochish' : 'Hal qilindi'}
                              className={`p-1 rounded-md transition-colors ${
                                isResolved
                                  ? 'text-[#22C55E] hover:bg-[#1C2120]'
                                  : 'text-[#8E9694] hover:text-[#22C55E] hover:bg-[#1C2120]'
                              }`}
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {canModerate && (
                            <button
                              type="button"
                              onClick={() =>
                                void onUpdateMessageStatus({
                                  messageId: msg.id,
                                  isPinned: !msg.isPinned,
                                })
                              }
                              aria-label={msg.isPinned ? 'Qadalgan xabarni yechish' : 'Xabarni qadash'}
                              title={msg.isPinned ? 'Yechish' : 'Qadash'}
                              className={`p-1 rounded-md transition-colors ${
                                msg.isPinned
                                  ? 'text-[#22C55E] hover:bg-[#1C2120]'
                                  : 'text-[#8E9694] hover:text-[#F9FAFB] hover:bg-[#1C2120]'
                              }`}
                            >
                              <Pin className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => void onDeleteMessage(msg.id)}
                              aria-label="Xabarni o‘chirish"
                              title="O‘chirish"
                              className="p-1 rounded-md text-[#8E9694] hover:text-rose-400 hover:bg-[#1C2120]"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        <span className="font-mono-num text-[#8E9694]">
                          {formatChatTimeHHMM(msg.createdAt)}
                        </span>
                        {isOwn && <CheckCheck className="w-3.5 h-3.5 text-[#22C55E]" />}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {showScrollBottom && (
          <button
            type="button"
            onClick={() => scrollToBottom('smooth')}
            aria-label="Eng pastga tushish"
            className="absolute bottom-3 right-4 w-9 h-9 rounded-full bg-[#1C2120] border border-[#232927] text-[#F9FAFB] hover:border-[#22C55E]/50 shadow-lg flex items-center justify-center transition-colors"
          >
            <ArrowDown className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Composer Dock */}
      <div className="border-t border-[#232927] bg-[#131716] px-3 sm:px-5 py-3 space-y-2.5 shrink-0 relative">
        {/* Searchable Order Picker Popover */}
        {orderPickerOpen && (
          <div className="bg-[#0B0E0D] border border-[#232927] rounded-xl p-3 space-y-2 max-h-52 flex flex-col">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#F9FAFB]">
                Zakas biriktirish (ixtiyoriy)
              </span>
              <button
                type="button"
                onClick={() => setOrderPickerOpen(false)}
                aria-label="Zakas ro‘yxatini yopish"
                className="text-[#8E9694] hover:text-[#F9FAFB]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              value={orderSearch}
              onChange={(e) => setOrderSearch(e.target.value)}
              placeholder="Klient, telefon yoki tuman..."
              className="w-full px-3 py-1.5 text-xs bg-[#1C2120] border border-[#232927] rounded-lg text-[#F9FAFB] placeholder-[#8E9694] focus:outline-none focus:border-[#22C55E]/60"
            />
            <div className="overflow-y-auto space-y-1 flex-1">
              {selectableOrders.length === 0 ? (
                <div className="text-xs text-[#8E9694] py-2 text-center">
                  Zakas topilmadi
                </div>
              ) : (
                selectableOrders.map((order) => (
                  <button
                    key={order.id}
                    type="button"
                    onClick={() => {
                      setAttachedOrder(order);
                      setOrderPickerOpen(false);
                      inputRef.current?.focus();
                    }}
                    className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-[#F9FAFB] hover:bg-[#1C2120] flex items-center justify-between gap-2 transition-colors"
                  >
                    <span className="truncate font-medium">
                      {order.clientName} · {order.phone}
                    </span>
                    <span className="text-[11px] text-[#8E9694] shrink-0">
                      {order.region}, {order.district}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        )}

        {/* Active Reply Banner */}
        {replyTarget && (
          <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-[#0B0E0D] border-l-2 border-[#22C55E]">
            <div className="min-w-0">
              <div className="text-[11px] font-semibold text-[#22C55E] truncate">
                Javob: {replyTarget.senderName}
              </div>
              <div className="text-xs text-[#8E9694] truncate">{replyTarget.text}</div>
            </div>
            <button
              type="button"
              onClick={() => setReplyTarget(null)}
              aria-label="Javobni bekor qilish"
              className="text-[#8E9694] hover:text-[#F9FAFB] shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Active Attached Order Banner */}
        {attachedOrder && (
          <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-[#0B0E0D] border-l-2 border-[#F59E0B]">
            <div className="min-w-0 flex items-center gap-2">
              <Paperclip className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" />
              <span className="text-xs text-[#F9FAFB] truncate">
                {formatOrderChatSummary(attachedOrder)}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setAttachedOrder(null)}
              aria-label="Biriktirilgan zakasni olib tashlash"
              className="text-[#8E9694] hover:text-[#F9FAFB] shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {sendError && (
          <div role="alert" className="text-xs text-rose-400">
            {sendError}
          </div>
        )}

        <div className="flex items-end gap-2">
          <div className="flex items-center gap-1.5 shrink-0 pb-0.5">
            <button
              type="button"
              onClick={() =>
                setMessageType((prev) => (prev === 'issue' ? 'text' : 'issue'))
              }
              aria-pressed={messageType === 'issue'}
              title="Xabar turini almashtirish: Muammo yoki Oddiy xabar"
              className={`h-10 px-2.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                messageType === 'issue'
                  ? 'bg-[#F59E0B]/15 border-[#F59E0B]/40 text-[#FBBF24]'
                  : 'bg-[#1C2120] border-[#232927] text-[#8E9694] hover:text-[#F9FAFB]'
              }`}
            >
              <AlertCircle className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">
                {messageType === 'issue' ? 'Muammo' : 'Xabar'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setOrderPickerOpen((v) => !v)}
              aria-label="Zakas biriktirish"
              aria-pressed={orderPickerOpen}
              title="Zakas biriktirish"
              className={`w-10 h-10 rounded-xl border flex items-center justify-center transition-colors ${
                orderPickerOpen || attachedOrder
                  ? 'bg-[#1C2120] border-[#22C55E]/40 text-[#22C55E]'
                  : 'bg-[#1C2120] border-[#232927] text-[#8E9694] hover:text-[#F9FAFB]'
              }`}
            >
              <Paperclip className="w-4 h-4" />
            </button>
          </div>

          <textarea
            ref={inputRef}
            rows={1}
            value={draftText}
            onChange={(e) => setDraftText(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={`${currentName} sifatida muammo yoki xabar yozing...`}
            aria-label="Problema chat xabari"
            className="flex-1 min-h-[40px] max-h-28 resize-none px-3.5 py-2.5 text-sm bg-[#1C2120] border border-[#232927] rounded-xl text-[#F9FAFB] placeholder-[#8E9694]/70 focus:outline-none focus:border-[#22C55E]/60"
          />

          <button
            type="button"
            onClick={() => void handleSend()}
            disabled={sending || !draftText.trim()}
            aria-label="Xabar yuborish"
            className="h-10 px-4 rounded-xl bg-[#22C55E] hover:bg-[#16A34A] disabled:opacity-45 text-[#06130B] font-bold text-xs inline-flex items-center gap-1.5 transition-colors shrink-0"
          >
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">Yuborish</span>
          </button>
        </div>
      </div>
    </section>
  );
}
