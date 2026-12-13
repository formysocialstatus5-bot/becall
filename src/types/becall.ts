export type UserRole = 'admin' | 'logist' | 'operator';

export type OrderStatus = 'zakas' | 'yolda' | 'uspeshno' | 'atkaz' | 'ndz';

export interface UserAccount {
  uid: string;
  email: string;
  loginName?: string;
  authMethod?: 'google' | 'password';
  displayName: string;
  role: UserRole;
  operatorId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DemoCredentialAccount {
  uid: string;
  loginName: string;
  displayName: string;
  role: UserRole;
  operatorId?: string;
  passwordHash: string;
  createdAt: string;
}

export interface OperatorProfile {
  id: string;
  name: string;
  slotNumber: number;
  weeklyTarget: number;
  acceptedKassa: number;
  pendingKassa: number;
  ordersCount: number;
  acceptedCount: number;
  ownerUid?: string;
  updatedAt: string;
}

export interface Order {
  id: string;
  operatorId: string;
  operatorUid: string;
  operatorName: string;
  company: string;
  product: string;
  specialist: string;
  clientName: string;
  phone: string;
  region: string;
  district: string;
  landmark: string;
  quantity: number;
  unitPrice: number;
  totalAmount: number;
  deliveryDate: string;
  condition: string;
  status: OrderStatus;
  logistNote?: string;
  weekKey: string;
  createdAt: string;
  updatedAt: string;
}

export interface OrderFormInput {
  company: string;
  product: string;
  specialist: string;
  clientName: string;
  phone: string;
  region: string;
  district: string;
  landmark: string;
  quantity: number;
  unitPrice: number;
  deliveryDate: string;
  condition: string;
}

export interface StatusNotification {
  id: string;
  orderId: string;
  operatorId: string;
  operatorUid: string;
  clientName: string;
  previousStatus: OrderStatus;
  newStatus: OrderStatus;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export interface WeeklyStats {
  totalOrders: number;
  zakasCount: number;
  acceptedCount: number;
  inTransitCount: number;
  ndzCount: number;
  atkazCount: number;
  zakasKassa: number;
  acceptedKassa: number;
  inTransitKassa: number;
  ndzKassa: number;
  atkazKassa: number;
  operatorPayout12: number;
  companyNetAfter12: number;
  weeklyTarget: number;
  targetProgressPct: number;
  conversionPct: number;
}

export interface LeaderboardEntry {
  rank: number;
  isTopThree: boolean;
  operator: OperatorProfile;
  acceptedKassa: number;
  inTransitKassa: number;
  operatorPayout12: number;
  ordersCount: number;
  acceptedCount: number;
  weeklyTarget: number;
  targetProgressPct: number;
  conversionPct: number;
}

export interface SalesWeekBounds {
  weekKey: string;
  start: Date;
  end: Date;
  label: string;
}

export type ChatMessageType = 'text' | 'issue';

export type ChatIssueStatus = 'open' | 'resolved';

export interface ProblemChatMessage {
  id: string;
  senderUid: string;
  senderName: string;
  senderRole: UserRole;
  senderOperatorId?: string;
  text: string;
  messageType: ChatMessageType;
  issueStatus?: ChatIssueStatus;
  isPinned?: boolean;
  replyToId?: string;
  replyToSender?: string;
  replyToText?: string;
  orderId?: string;
  orderSummary?: string;
  createdAt: string;
  updatedAt: string;
}

