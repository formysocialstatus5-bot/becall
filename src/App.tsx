import { useEffect, useMemo, useState } from 'react';
import { type User, onAuthStateChanged } from 'firebase/auth';
import {
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Folder,
  FolderOpen,
  LayoutDashboard,
  LogOut,
  MessageSquare,
  RotateCcw,
  Search,
  Trophy,
  Truck,
  Users,
} from 'lucide-react';
import { AdminWorkspace } from './components/AdminWorkspace';
import { AuthView } from './components/AuthView';
import { SemiCircularGauge } from './components/BentoVisuals';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LeaderboardView } from './components/LeaderboardView';
import { LogistWorkspace } from './components/LogistWorkspace';
import { OperatorWorkspace } from './components/OperatorWorkspace';
import { OrderFormModal } from './components/OrderFormModal';
import { ProblemChatView } from './components/ProblemChatView';
import { TeamManagementPanel } from './components/TeamManagementPanel';
import { createSeedData } from './data/seedData';
import {
  auth,
  loginWithGoogle,
  loginWithLoginPassword,
  logoutFirebase,
} from './firebase';
import {
  createOrderInFirestore,
  createTeamUserByAdmin,
  deleteChatMessageInFirestore,
  deleteOrderByOperatorInFirestore,
  deleteTeamUserDoc,
  ensureUserAccount,
  listUsersForAdmin,
  markNotificationReadInFirestore,
  saveTeamWeeklyTargetInFirestore,
  seedFirestoreDemoData,
  sendChatMessageInFirestore,
  subscribeChatMessages,
  subscribeNotifications,
  subscribeOperators,
  subscribeOrders,
  subscribeTeamTargetSettings,
  updateChatMessageStatusInFirestore,
  updateOperatorNameInFirestore,
  updateOperatorTargetInFirestore,
  updateOrderByOperatorInFirestore,
  updateOrderStatusInFirestore,
  updateUserDisplayNameInFirestore,
  updateUserRoleInFirestore,
} from './services/firestoreService';
import type {
  ChatIssueStatus,
  ChatMessageType,
  DemoCredentialAccount,
  OperatorProfile,
  Order,
  OrderFormInput,
  OrderStatus,
  ProblemChatMessage,
  StatusNotification,
  UserAccount,
  UserRole,
} from './types/becall';
import {
  extractLoginDisplay,
  formatAppErrorMessage,
  hashDemoPassword,
  mapFirebaseAuthError,
  validateCredentialInput,
  validateDisplayName,
  verifyDemoPassword,
} from './utils/authHelpers';
import {
  ORDER_STATUS_META,
  buildOperatorLeaderboard,
  calculateWeeklyStats,
  formatUzs,
  getCurrentSalesWeekBounds,
  resolveTeamWeeklyTarget,
} from './utils/calculations';
import {
  hasCustomOperatorTemplate,
  loadOperatorOrderTemplate,
} from './utils/operatorTemplate';
import {
  buildLastSeenStorageKey,
  countOpenIssues,
  countUnreadChatMessages,
  formatOrderChatSummary,
  resolveIssueStatusOnCreate,
  validateChatText,
} from './utils/chatHelpers';

type ActiveTab = 'workspace' | 'leaderboard' | 'chat' | 'team';

interface DemoWorkspaceState {
  activeRole: UserRole;
  activeOperatorId: string;
  operators: OperatorProfile[];
  orders: Order[];
  notifications: StatusNotification[];
  chatMessages: ProblemChatMessage[];
  demoCredentials: DemoCredentialAccount[];
  demoSessionName?: string;
  teamWeeklyTarget?: number | null;
}

const DEMO_STORAGE_KEY = 'becall_demo_workspace_v1';

function loadInitialDemoState(): DemoWorkspaceState {
  try {
    const raw = window.localStorage.getItem(DEMO_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DemoWorkspaceState;
      if (Array.isArray(parsed.operators) && Array.isArray(parsed.orders)) {
        const seedFallback = createSeedData();
        return {
          ...parsed,
          chatMessages: Array.isArray(parsed.chatMessages)
            ? parsed.chatMessages
            : seedFallback.chatMessages,
          demoCredentials: Array.isArray(parsed.demoCredentials) ? parsed.demoCredentials : [],
        };
      }
    }
  } catch {
    // Fallback to clean seed
  }
  const seed = createSeedData();
  return {
    activeRole: 'operator',
    activeOperatorId: 'op_1',
    operators: seed.operators,
    orders: seed.orders,
    notifications: seed.notifications,
    chatMessages: seed.chatMessages,
    demoCredentials: [],
  };
}

function recalculateOperatorAggregate(
  op: OperatorProfile,
  opOrders: Order[],
  resetIfEmpty = false,
): OperatorProfile {
  if (opOrders.length === 0) {
    if (!resetIfEmpty) return op;
    return {
      ...op,
      acceptedKassa: 0,
      pendingKassa: 0,
      ordersCount: 0,
      acceptedCount: 0,
      updatedAt: new Date().toISOString(),
    };
  }
  const acceptedKassa = opOrders
    .filter((o) => o.status === 'uspeshno')
    .reduce((sum, o) => sum + o.totalAmount, 0);
  const pendingKassa = opOrders
    .filter((o) => o.status === 'zakas' || o.status === 'yolda')
    .reduce((sum, o) => sum + o.totalAmount, 0);
  const acceptedCount = opOrders.filter((o) => o.status === 'uspeshno').length;
  return {
    ...op,
    acceptedKassa,
    pendingKassa,
    ordersCount: opOrders.length,
    acceptedCount,
    updatedAt: new Date().toISOString(),
  };
}

function BecallAppContent() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userAccount, setUserAccount] = useState<UserAccount | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [isDemoMode, setIsDemoMode] = useState<boolean>(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') return true;
    return window.localStorage.getItem('becall_mode') === 'demo';
  });

  const [demoState, setDemoState] = useState<DemoWorkspaceState>(() =>
    loadInitialDemoState(),
  );

  // Firebase live collections
  const [fbOperators, setFbOperators] = useState<OperatorProfile[]>([]);
  const [fbOrders, setFbOrders] = useState<Order[]>([]);
  const [fbNotifications, setFbNotifications] = useState<StatusNotification[]>([]);
  const [fbChatMessages, setFbChatMessages] = useState<ProblemChatMessage[]>([]);
  const [fbTeamUsers, setFbTeamUsers] = useState<UserAccount[]>([]);
  const [fbTeamWeeklyTarget, setFbTeamWeeklyTarget] = useState<number | null>(null);
  const [fbError, setFbError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<ActiveTab>('workspace');
  const [chatLastSeenVersion, setChatLastSeenVersion] = useState(0);
  const [orderModalOpen, setOrderModalOpen] = useState(false);
  const [orderModalMode, setOrderModalMode] = useState<'order' | 'template'>('order');
  const [templateVersion, setTemplateVersion] = useState(0);
  const [editingOrder, setEditingOrder] = useState<Order | null>(null);
  const [sidebarSearch, setSidebarSearch] = useState('');
  const [treeExpanded, setTreeExpanded] = useState(true);

  // Persist demo state
  useEffect(() => {
    if (isDemoMode) {
      window.localStorage.setItem('becall_mode', 'demo');
      window.localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(demoState));
    } else {
      window.localStorage.removeItem('becall_mode');
    }
  }, [isDemoMode, demoState]);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (user) {
        try {
          const account = await ensureUserAccount(user);
          setFirebaseUser(user);
          setUserAccount(account);
          setIsDemoMode(false);
          setAuthError(null);
          setFbError(null);
        } catch (err) {
          await logoutFirebase().catch(() => {});
          setFirebaseUser(null);
          setUserAccount(null);
          setFbOperators([]);
          setFbOrders([]);
          setFbNotifications([]);
          setFbChatMessages([]);
          setFbTeamUsers([]);
          setFbTeamWeeklyTarget(null);
          setAuthError(formatAppErrorMessage(err));
        }
      } else {
        setFirebaseUser(null);
        setUserAccount(null);
        setFbOperators([]);
        setFbOrders([]);
        setFbNotifications([]);
        setFbChatMessages([]);
        setFbTeamUsers([]);
        setFbTeamWeeklyTarget(null);
        setFbError(null);
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Firestore subscriptions when signed in with Firebase
  useEffect(() => {
    if (!authReady || !firebaseUser || !userAccount || isDemoMode) return;

    const unsubOps = subscribeOperators(
      (ops) => setFbOperators(ops),
      (err) => setFbError(formatAppErrorMessage(err)),
    );
    const unsubOrders = subscribeOrders(
      userAccount.role,
      firebaseUser.uid,
      (orders) => setFbOrders(orders),
      (err) => setFbError(formatAppErrorMessage(err)),
    );
    const unsubNotifs = subscribeNotifications(
      userAccount.role,
      firebaseUser.uid,
      (notifs) => setFbNotifications(notifs),
      (err) => setFbError(formatAppErrorMessage(err)),
    );
    const unsubTeamTarget = subscribeTeamTargetSettings(
      (target) => setFbTeamWeeklyTarget(target),
      (err) => setFbError(formatAppErrorMessage(err)),
    );
    const unsubChat = subscribeChatMessages(
      (msgs) => setFbChatMessages(msgs),
      (err) => setFbError(formatAppErrorMessage(err)),
    );

    if (userAccount.role === 'admin') {
      listUsersForAdmin()
        .then(setFbTeamUsers)
        .catch((err) => setFbError(formatAppErrorMessage(err)));
    }

    return () => {
      unsubOps();
      unsubOrders();
      unsubNotifs();
      unsubTeamTarget();
      unsubChat();
    };
  }, [authReady, firebaseUser, userAccount, isDemoMode]);

  const handleGoogleLogin = async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await loginWithGoogle();
      setIsDemoMode(false);
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err));
    } finally {
      setAuthLoading(false);
    }
  };

  const handlePasswordLogin = async (login: string, password: string) => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await loginWithLoginPassword(login, password);
      setIsDemoMode(false);
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleEnterDemo = (role: UserRole, operatorId?: string) => {
    setAuthError(null);
    setFbError(null);
    setDemoState((prev) => ({
      ...prev,
      activeRole: role,
      activeOperatorId: operatorId ?? prev.activeOperatorId,
      demoSessionName: undefined,
    }));
    setActiveTab('workspace');
    setIsDemoMode(true);
  };

  const handleDemoPasswordLogin = async (login: string, password: string) => {
    const normalized = login.trim().toLowerCase();
    const matched = demoState.demoCredentials.find(
      (c) => c.loginName.toLowerCase() === normalized,
    );
    if (!matched) {
      throw new Error('Demo login topilmadi');
    }
    const ok = await verifyDemoPassword(password, matched.passwordHash);
    if (!ok) {
      throw new Error('Demo parol noto‘g‘ri');
    }
    setAuthError(null);
    setFbError(null);
    setDemoState((prev) => ({
      ...prev,
      activeRole: matched.role,
      activeOperatorId: matched.operatorId ?? prev.activeOperatorId,
      demoSessionName: matched.displayName,
    }));
    setActiveTab('workspace');
    setIsDemoMode(true);
  };

  const handleLogout = async () => {
    if (isDemoMode) {
      setIsDemoMode(false);
      setDemoState((prev) => ({ ...prev, demoSessionName: undefined }));
      window.localStorage.removeItem('becall_mode');
      return;
    }
    await logoutFirebase();
  };

  const handleResetDemo = () => {
    const seed = createSeedData();
    setDemoState((prev) => ({
      ...prev,
      operators: seed.operators,
      orders: seed.orders,
      notifications: seed.notifications,
      chatMessages: seed.chatMessages,
      teamWeeklyTarget: null,
    }));
  };

  const activeRole: UserRole = isDemoMode
    ? demoState.activeRole
    : userAccount?.role ?? 'operator';

  const activeOperatorId = isDemoMode
    ? demoState.activeOperatorId
    : userAccount?.operatorId ?? 'op_1';

  const operators = isDemoMode ? demoState.operators : fbOperators;
  const orders = isDemoMode ? demoState.orders : fbOrders;
  const notifications = isDemoMode ? demoState.notifications : fbNotifications;

  const activeOperator = useMemo<OperatorProfile>(() => {
    const found = operators.find((op) => op.id === activeOperatorId);
    if (found) return found;
    return (
      operators[0] ?? {
        id: 'op_1',
        name: userAccount?.displayName || 'Sardor Sobirov',
        slotNumber: 1,
        weeklyTarget: 10_000_000,
        acceptedKassa: 0,
        pendingKassa: 0,
        ordersCount: 0,
        acceptedCount: 0,
        updatedAt: new Date().toISOString(),
      }
    );
  }, [operators, activeOperatorId, userAccount]);

  const operatorOrders = useMemo(
    () =>
      orders.filter(
        (o) =>
          o.operatorId === activeOperator.id ||
          (!isDemoMode && firebaseUser && o.operatorUid === firebaseUser.uid),
      ),
    [orders, activeOperator.id, isDemoMode, firebaseUser],
  );

  const operatorNotifications = useMemo(
    () =>
      notifications.filter(
        (n) =>
          n.operatorId === activeOperator.id ||
          (!isDemoMode && firebaseUser && n.operatorUid === firebaseUser.uid),
      ),
    [notifications, activeOperator.id, isDemoMode, firebaseUser],
  );

  const unreadCount = useMemo(
    () => operatorNotifications.filter((n) => !n.isRead).length,
    [operatorNotifications],
  );

  // Actions
  const handleCreateOrder = async (input: OrderFormInput) => {
    if (isDemoMode) {
      const now = new Date();
      const { weekKey } = getCurrentSalesWeekBounds(now);
      const totalAmount = Math.round(input.quantity * input.unitPrice);
      const newOrder: Order = {
        id: `ord_${Date.now()}`,
        operatorId: activeOperator.id,
        operatorUid: `demo_${activeOperator.id}`,
        operatorName: activeOperator.name,
        company: input.company,
        product: input.product,
        specialist: input.specialist,
        clientName: input.clientName,
        phone: input.phone,
        region: input.region,
        district: input.district,
        landmark: input.landmark,
        quantity: input.quantity,
        unitPrice: input.unitPrice,
        totalAmount,
        deliveryDate: input.deliveryDate,
        condition: input.condition,
        status: 'zakas',
        weekKey,
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
      };

      setDemoState((prev) => {
        const nextOrders = [newOrder, ...prev.orders];
        const nextOperators = prev.operators.map((op) => {
          if (op.id !== activeOperator.id) return op;
          const myOrders = nextOrders.filter((o) => o.operatorId === op.id);
          return recalculateOperatorAggregate(op, myOrders);
        });
        return {
          ...prev,
          orders: nextOrders,
          operators: nextOperators,
        };
      });
      return;
    }

    if (!firebaseUser) return;
    try {
      await createOrderInFirestore({
        input,
        operatorId: activeOperator.id,
        operatorUid: firebaseUser.uid,
        operatorName: activeOperator.name,
      });
    } catch (err) {
      throw new Error(formatAppErrorMessage(err));
    }
  };

  const handleUpdateOrderByOperator = async (order: Order, input: OrderFormInput) => {
    if (order.status !== 'zakas') {
      throw new Error('Faqat "Zakas" statusidagi buyurtmani o‘zgartirish mumkin');
    }

    if (isDemoMode) {
      const nowIso = new Date().toISOString();
      const totalAmount = Math.round(input.quantity * input.unitPrice);
      setDemoState((prev) => {
        const nextOrders = prev.orders.map((o) =>
          o.id === order.id
            ? {
                ...o,
                company: input.company,
                product: input.product,
                specialist: input.specialist,
                clientName: input.clientName,
                phone: input.phone,
                region: input.region,
                district: input.district,
                landmark: input.landmark,
                quantity: input.quantity,
                unitPrice: input.unitPrice,
                totalAmount,
                deliveryDate: input.deliveryDate,
                condition: input.condition,
                status: 'zakas' as OrderStatus,
                updatedAt: nowIso,
              }
            : o,
        );
        const nextOperators = prev.operators.map((op) => {
          if (op.id !== order.operatorId) return op;
          const myOrders = nextOrders.filter((o) => o.operatorId === op.id);
          return recalculateOperatorAggregate(op, myOrders);
        });
        return {
          ...prev,
          orders: nextOrders,
          operators: nextOperators,
        };
      });
      return;
    }

    try {
      await updateOrderByOperatorInFirestore({ order, input });
    } catch (err) {
      throw new Error(formatAppErrorMessage(err));
    }
  };

  const handleDeleteOrderByOperator = async (order: Order) => {
    if (order.status !== 'zakas') {
      throw new Error('Faqat "Zakas" statusidagi buyurtmani o‘chirish mumkin');
    }

    if (isDemoMode) {
      setDemoState((prev) => {
        const nextOrders = prev.orders.filter((o) => o.id !== order.id);
        const nextOperators = prev.operators.map((op) => {
          if (op.id !== order.operatorId) return op;
          const myOrders = nextOrders.filter((o) => o.operatorId === op.id);
          return recalculateOperatorAggregate(op, myOrders, true);
        });
        return {
          ...prev,
          orders: nextOrders,
          operators: nextOperators,
        };
      });
      return;
    }

    try {
      await deleteOrderByOperatorInFirestore(order);
    } catch (err) {
      throw new Error(formatAppErrorMessage(err));
    }
  };

  const handleUpdateOrderStatus = async (
    order: Order,
    newStatus: OrderStatus,
    logistNote?: string,
  ) => {
    if (isDemoMode) {
      const nowIso = new Date().toISOString();
      setDemoState((prev) => {
        const nextOrders = prev.orders.map((o) =>
          o.id === order.id
            ? {
                ...o,
                status: newStatus,
                logistNote: (logistNote ?? o.logistNote ?? '').trim(),
                updatedAt: nowIso,
              }
            : o,
        );

        const nextOperators = prev.operators.map((op) => {
          if (op.id !== order.operatorId) return op;
          const opOrders = nextOrders.filter((o) => o.operatorId === op.id);
          return recalculateOperatorAggregate(op, opOrders);
        });

        let nextNotifs = prev.notifications;
        if (order.status !== newStatus) {
          const statusLabel = ORDER_STATUS_META[newStatus].label;
          const notif: StatusNotification = {
            id: `notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            orderId: order.id,
            operatorId: order.operatorId,
            operatorUid: order.operatorUid,
            clientName: order.clientName,
            previousStatus: order.status,
            newStatus,
            message: `${order.clientName} buyurtmasi "${statusLabel}" statusiga o‘tkazildi`,
            isRead: false,
            createdAt: nowIso,
          };
          nextNotifs = [notif, ...prev.notifications];
        }

        return {
          ...prev,
          orders: nextOrders,
          operators: nextOperators,
          notifications: nextNotifs,
        };
      });
      return;
    }

    try {
      await updateOrderStatusInFirestore({ order, newStatus, logistNote });
    } catch (err) {
      throw new Error(formatAppErrorMessage(err));
    }
  };

  const handleMarkNotificationRead = async (notificationId: string) => {
    if (isDemoMode) {
      setDemoState((prev) => ({
        ...prev,
        notifications: prev.notifications.map((n) =>
          n.id === notificationId ? { ...n, isRead: true } : n,
        ),
      }));
      return;
    }
    try {
      await markNotificationReadInFirestore(notificationId);
    } catch (err) {
      setFbError(formatAppErrorMessage(err));
    }
  };

  const handleMarkAllRead = async () => {
    if (isDemoMode) {
      setDemoState((prev) => ({
        ...prev,
        notifications: prev.notifications.map((n) =>
          n.operatorId === activeOperator.id ? { ...n, isRead: true } : n,
        ),
      }));
      return;
    }
    try {
      await Promise.all(
        operatorNotifications
          .filter((n) => !n.isRead)
          .map((n) => markNotificationReadInFirestore(n.id)),
      );
    } catch (err) {
      setFbError(formatAppErrorMessage(err));
    }
  };

  const handleUpdateTarget = async (operatorId: string, weeklyTarget: number) => {
    if (isDemoMode) {
      setDemoState((prev) => ({
        ...prev,
        operators: prev.operators.map((op) =>
          op.id === operatorId
            ? { ...op, weeklyTarget, updatedAt: new Date().toISOString() }
            : op,
        ),
      }));
      return;
    }
    try {
      await updateOperatorTargetInFirestore(operatorId, weeklyTarget);
    } catch (err) {
      throw new Error(formatAppErrorMessage(err));
    }
  };

  const handleBulkUpdateTarget = async (weeklyTarget: number) => {
    if (isDemoMode) {
      const nowIso = new Date().toISOString();
      setDemoState((prev) => ({
        ...prev,
        operators: prev.operators.map((op) => ({
          ...op,
          weeklyTarget,
          updatedAt: nowIso,
        })),
      }));
      return;
    }
    try {
      await Promise.all(
        operators.map((op) => updateOperatorTargetInFirestore(op.id, weeklyTarget)),
      );
    } catch (err) {
      throw new Error(formatAppErrorMessage(err));
    }
  };

  const handleSaveTeamTarget = async (nextTarget: number | null) => {
    const sanitized =
      typeof nextTarget === 'number' && Number.isFinite(nextTarget) && nextTarget > 0
        ? Math.round(nextTarget)
        : null;
    if (isDemoMode) {
      setDemoState((prev) => ({
        ...prev,
        teamWeeklyTarget: sanitized,
      }));
      return;
    }
    if (!firebaseUser) return;
    try {
      await saveTeamWeeklyTargetInFirestore(sanitized, firebaseUser.uid);
    } catch (err) {
      throw new Error(formatAppErrorMessage(err));
    }
  };

  const handleSeedFirestore = async () => {
    if (!firebaseUser) return;
    setFbError(null);
    try {
      await seedFirestoreDemoData(firebaseUser.uid);
    } catch (err) {
      const msg = formatAppErrorMessage(err);
      setFbError(msg);
      throw new Error(msg);
    }
  };

  const handleCreateCredentialUser = async (params: {
    displayName: string;
    login: string;
    password: string;
    role: UserRole;
    operatorId?: string;
  }): Promise<{ account: UserAccount; loginName: string }> => {
    if (isDemoMode) {
      const check = validateCredentialInput(params);
      if (!check.valid) {
        throw new Error(check.error);
      }
      if (
        demoState.demoCredentials.some(
          (c) => c.loginName.toLowerCase() === check.loginName.toLowerCase(),
        )
      ) {
        throw new Error('Bu login allaqachon band. Boshqa login kiriting.');
      }
      const passwordHash = await hashDemoPassword(params.password);
      const nowIso = new Date().toISOString();
      const uid = `demo_user_${Date.now()}`;
      const newCred: DemoCredentialAccount = {
        uid,
        loginName: check.loginName,
        displayName: params.displayName.trim(),
        role: params.role,
        operatorId: params.role === 'operator' ? params.operatorId || 'op_1' : undefined,
        passwordHash,
        createdAt: nowIso,
      };
      setDemoState((prev) => ({
        ...prev,
        demoCredentials: [newCred, ...prev.demoCredentials],
        operators:
          newCred.role === 'operator' && newCred.operatorId
            ? prev.operators.map((op) =>
                op.id === newCred.operatorId
                  ? { ...op, name: newCred.displayName, ownerUid: uid, updatedAt: nowIso }
                  : op,
              )
            : prev.operators,
      }));
      return {
        loginName: check.loginName,
        account: {
          uid,
          email: check.normalizedEmail,
          loginName: check.loginName,
          authMethod: 'password',
          displayName: newCred.displayName,
          role: newCred.role,
          operatorId: newCred.operatorId,
          createdAt: nowIso,
          updatedAt: nowIso,
        },
      };
    }

    const created = await createTeamUserByAdmin(params);
    setFbTeamUsers((prev) => [created.account, ...prev]);
    return created;
  };

  const handleUpdateTeamUserName = async (uid: string, nextName: string) => {
    const check = validateDisplayName(nextName);
    if (!check.valid) {
      throw new Error(check.error);
    }
    const nowIso = new Date().toISOString();

    if (isDemoMode) {
      const target = demoState.demoCredentials.find((c) => c.uid === uid);
      setDemoState((prev) => ({
        ...prev,
        demoCredentials: prev.demoCredentials.map((c) =>
          c.uid === uid ? { ...c, displayName: check.name } : c,
        ),
        operators:
          target?.role === 'operator' && target.operatorId
            ? prev.operators.map((op) =>
                op.id === target.operatorId
                  ? { ...op, name: check.name, updatedAt: nowIso }
                  : op,
              )
            : prev.operators,
        demoSessionName:
          prev.demoSessionName && target && prev.demoSessionName === target.displayName
            ? check.name
            : prev.demoSessionName,
      }));
      return;
    }

    const target = fbTeamUsers.find((x) => x.uid === uid);
    try {
      await updateUserDisplayNameInFirestore({
        uid,
        displayName: check.name,
        role: target?.role,
        operatorId: target?.operatorId,
      });
      setFbTeamUsers((prev) =>
        prev.map((x) =>
          x.uid === uid ? { ...x, displayName: check.name, updatedAt: nowIso } : x,
        ),
      );
      setUserAccount((prev) =>
        prev && prev.uid === uid ? { ...prev, displayName: check.name, updatedAt: nowIso } : prev,
      );
    } catch (err) {
      throw new Error(formatAppErrorMessage(err));
    }
  };

  const handleUpdateOperatorName = async (operatorId: string, nextName: string) => {
    const check = validateDisplayName(nextName);
    if (!check.valid) {
      throw new Error(check.error);
    }
    const nowIso = new Date().toISOString();

    if (isDemoMode) {
      setDemoState((prev) => ({
        ...prev,
        operators: prev.operators.map((op) =>
          op.id === operatorId ? { ...op, name: check.name, updatedAt: nowIso } : op,
        ),
        demoCredentials: prev.demoCredentials.map((c) =>
          c.role === 'operator' && c.operatorId === operatorId
            ? { ...c, displayName: check.name }
            : c,
        ),
      }));
      return;
    }

    try {
      await updateOperatorNameInFirestore(operatorId, check.name);
      const linkedUsers = fbTeamUsers.filter(
        (u) => u.role === 'operator' && u.operatorId === operatorId,
      );
      if (linkedUsers.length > 0) {
        await Promise.all(
          linkedUsers.map((u) =>
            updateUserDisplayNameInFirestore({
              uid: u.uid,
              displayName: check.name,
            }),
          ),
        );
        setFbTeamUsers((prev) =>
          prev.map((u) =>
            u.role === 'operator' && u.operatorId === operatorId
              ? { ...u, displayName: check.name, updatedAt: nowIso }
              : u,
          ),
        );
      }
    } catch (err) {
      throw new Error(formatAppErrorMessage(err));
    }
  };

  const handleUpdateTeamUserRole = async (
    uid: string,
    role: UserRole,
    operatorId?: string,
  ) => {
    if (isDemoMode) {
      setDemoState((prev) => ({
        ...prev,
        demoCredentials: prev.demoCredentials.map((c) =>
          c.uid === uid
            ? {
                ...c,
                role,
                operatorId: role === 'operator' ? operatorId || 'op_1' : undefined,
              }
            : c,
        ),
      }));
      return;
    }
    try {
      await updateUserRoleInFirestore(uid, role, role === 'operator' ? operatorId : undefined);
      setFbTeamUsers((prev) =>
        prev.map((x) =>
          x.uid === uid
            ? { ...x, role, operatorId: role === 'operator' ? operatorId : undefined }
            : x,
        ),
      );
    } catch (err) {
      throw new Error(formatAppErrorMessage(err));
    }
  };

  const handleDeleteTeamUser = async (uid: string) => {
    if (isDemoMode) {
      setDemoState((prev) => ({
        ...prev,
        demoCredentials: prev.demoCredentials.filter((c) => c.uid !== uid),
        operators: prev.operators.map((op) =>
          op.ownerUid === uid ? { ...op, ownerUid: '' } : op,
        ),
      }));
      return;
    }
    try {
      await deleteTeamUserDoc(uid);
      setFbTeamUsers((prev) => prev.filter((x) => x.uid !== uid));
    } catch (err) {
      throw new Error(formatAppErrorMessage(err));
    }
  };

  const teamUsersForPanel: UserAccount[] = useMemo(() => {
    if (isDemoMode) {
      return demoState.demoCredentials.map((c) => ({
        uid: c.uid,
        email: `${c.loginName}@login.becall.uz`,
        loginName: c.loginName,
        authMethod: 'password',
        displayName: c.displayName,
        role: c.role,
        operatorId: c.operatorId,
        createdAt: c.createdAt,
        updatedAt: c.createdAt,
      }));
    }
    return fbTeamUsers;
  }, [isDemoMode, demoState.demoCredentials, fbTeamUsers]);

  const adminLeaderboard = useMemo(
    () => buildOperatorLeaderboard(operators, orders),
    [operators, orders],
  );

  const chatMessages = isDemoMode ? demoState.chatMessages : fbChatMessages;

  const chatIdentity = useMemo(() => {
    if (isDemoMode) {
      const uid =
        activeRole === 'admin'
          ? 'demo_admin'
          : activeRole === 'logist'
            ? 'demo_logist'
            : `demo_${activeOperator.id}`;
      const name =
        demoState.demoSessionName ||
        (activeRole === 'admin'
          ? 'Becall Admin'
          : activeRole === 'logist'
            ? 'Becall Logist'
            : activeOperator.name);
      return {
        uid,
        name,
        operatorId: activeRole === 'operator' ? activeOperator.id : undefined,
      };
    }
    return {
      uid: firebaseUser?.uid ?? '',
      name: userAccount?.displayName || firebaseUser?.displayName || 'Foydalanuvchi',
      operatorId: activeRole === 'operator' ? activeOperator.id : undefined,
    };
  }, [
    isDemoMode,
    activeRole,
    activeOperator.id,
    activeOperator.name,
    demoState.demoSessionName,
    firebaseUser?.uid,
    firebaseUser?.displayName,
    userAccount?.displayName,
  ]);

  useEffect(() => {
    if (activeTab !== 'chat' || !chatIdentity.uid) return;
    try {
      window.localStorage.setItem(
        buildLastSeenStorageKey(chatIdentity.uid),
        new Date().toISOString(),
      );
      setChatLastSeenVersion((v) => v + 1);
    } catch {
      // Ignore storage quota errors
    }
  }, [activeTab, chatIdentity.uid, chatMessages.length]);

  const unreadChatCount = useMemo(() => {
    void chatLastSeenVersion;
    if (activeTab === 'chat' || !chatIdentity.uid) return 0;
    try {
      const lastSeen = window.localStorage.getItem(
        buildLastSeenStorageKey(chatIdentity.uid),
      );
      return countUnreadChatMessages(chatMessages, chatIdentity.uid, lastSeen);
    } catch {
      return 0;
    }
  }, [activeTab, chatIdentity.uid, chatMessages, chatLastSeenVersion]);

  const openChatIssueCount = useMemo(
    () => countOpenIssues(chatMessages),
    [chatMessages],
  );

  const handleSendChatMessage = async (params: {
    text: string;
    messageType: ChatMessageType;
    replyTo?: ProblemChatMessage | null;
    attachedOrder?: Order | null;
  }) => {
    const check = validateChatText(params.text);
    if (!check.valid) {
      throw new Error(check.error || 'Xabar matnini kiriting');
    }

    const replyToId = params.replyTo?.id;
    const replyToSender = params.replyTo?.senderName;
    const replyToText = params.replyTo?.text.slice(0, 200);
    const orderId = params.attachedOrder?.id;
    const orderSummary = params.attachedOrder
      ? formatOrderChatSummary(params.attachedOrder)
      : undefined;

    if (isDemoMode) {
      const nowIso = new Date().toISOString();
      const newMsg: ProblemChatMessage = {
        id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        senderUid: chatIdentity.uid,
        senderName: chatIdentity.name,
        senderRole: activeRole,
        ...(chatIdentity.operatorId ? { senderOperatorId: chatIdentity.operatorId } : {}),
        text: check.text,
        messageType: params.messageType,
        ...(resolveIssueStatusOnCreate(params.messageType)
          ? { issueStatus: resolveIssueStatusOnCreate(params.messageType) }
          : {}),
        ...(replyToId && replyToSender && replyToText
          ? { replyToId, replyToSender, replyToText }
          : {}),
        ...(orderId && orderSummary ? { orderId, orderSummary } : {}),
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      setDemoState((prev) => ({
        ...prev,
        chatMessages: [...prev.chatMessages, newMsg],
      }));
      return;
    }

    if (!firebaseUser) return;
    try {
      await sendChatMessageInFirestore({
        senderUid: firebaseUser.uid,
        senderName: chatIdentity.name,
        senderRole: activeRole,
        senderOperatorId: chatIdentity.operatorId,
        text: check.text,
        messageType: params.messageType,
        replyToId,
        replyToSender,
        replyToText,
        orderId,
        orderSummary,
      });
    } catch (err) {
      throw new Error(formatAppErrorMessage(err));
    }
  };

  const handleUpdateChatMessageStatus = async (params: {
    messageId: string;
    issueStatus?: ChatIssueStatus;
    isPinned?: boolean;
  }) => {
    if (isDemoMode) {
      const nowIso = new Date().toISOString();
      setDemoState((prev) => ({
        ...prev,
        chatMessages: prev.chatMessages.map((msg) =>
          msg.id === params.messageId
            ? {
                ...msg,
                ...(params.issueStatus ? { issueStatus: params.issueStatus } : {}),
                ...(typeof params.isPinned === 'boolean'
                  ? { isPinned: params.isPinned }
                  : {}),
                updatedAt: nowIso,
              }
            : msg,
        ),
      }));
      return;
    }
    try {
      await updateChatMessageStatusInFirestore(params);
    } catch (err) {
      setFbError(formatAppErrorMessage(err));
    }
  };

  const handleDeleteChatMessage = async (messageId: string) => {
    if (isDemoMode) {
      setDemoState((prev) => ({
        ...prev,
        chatMessages: prev.chatMessages.filter((msg) => msg.id !== messageId),
      }));
      return;
    }
    try {
      await deleteChatMessageInFirestore(messageId);
    } catch (err) {
      setFbError(formatAppErrorMessage(err));
    }
  };

  if (!authReady && !isDemoMode) {
    return (
      <div className="min-h-screen bg-[#0B0E0D] flex items-center justify-center">
        <div className="text-sm font-medium text-[#8E9694]">Yuklanmoqda...</div>
      </div>
    );
  }

  if (!isDemoMode && !firebaseUser) {
    return (
      <AuthView
        onGoogleLogin={handleGoogleLogin}
        onPasswordLogin={handlePasswordLogin}
        onEnterDemo={handleEnterDemo}
        onDemoPasswordLogin={handleDemoPasswordLogin}
        demoCredentials={demoState.demoCredentials}
        authLoading={authLoading}
        authError={authError}
      />
    );
  }

  const roleLabels: Record<UserRole, string> = {
    operator: 'Sotuv Operatori',
    logist: 'Logist',
    admin: 'Admin',
  };

  const sidebarQuery = sidebarSearch.trim().toLowerCase();
  const pendingZakasCount = orders.filter((o) => o.status === 'zakas').length;
  const operatorGaugeStats = calculateWeeklyStats(operatorOrders, activeOperator.weeklyTarget);
  const customTeamTarget = isDemoMode ? (demoState.teamWeeklyTarget ?? null) : fbTeamWeeklyTarget;
  const isCustomTeamTarget = typeof customTeamTarget === 'number' && customTeamTarget > 0;
  const adminTotalTarget = resolveTeamWeeklyTarget(operators, customTeamTarget);
  const adminAccepted = Math.max(
    orders.filter((o) => o.status === 'uspeshno').reduce((sum, o) => sum + o.totalAmount, 0),
    adminLeaderboard.teamTotalAcceptedKassa,
  );

  const gaugeData =
    activeRole === 'admin'
      ? {
          percentage:
            adminTotalTarget > 0
              ? Math.min(100, Math.round((adminAccepted / adminTotalTarget) * 100))
              : 0,
          label: 'Jamoa haftalik rejasi',
          valueText: `${formatUzs(adminAccepted)} so‘m`,
          subText: `Maqsad: ${formatUzs(adminTotalTarget)}`,
        }
      : activeRole === 'logist'
        ? {
            percentage:
              orders.length > 0
                ? Math.round(((orders.length - pendingZakasCount) / orders.length) * 100)
                : 0,
            label: 'Logistika qayta ishlash',
            valueText: `${orders.length - pendingZakasCount} / ${orders.length}`,
            subText: `${pendingZakasCount} ta yangi zakas kutmoqda`,
          }
        : {
            percentage: operatorGaugeStats.targetProgressPct,
            label: 'Haftalik reja bajarilishi',
            valueText: `${formatUzs(operatorGaugeStats.acceptedKassa)} so‘m`,
            subText: `Reja: ${formatUzs(activeOperator.weeklyTarget)}`,
          };

  const treeNodes = [
    {
      id: 'workspace' as const,
      label:
        activeRole === 'admin'
          ? 'Kassa & Shablonlar'
          : activeRole === 'logist'
            ? 'Yetkazish navbati'
            : 'Buyurtmalar jadvali',
      meta: `${activeRole === 'operator' ? operatorOrders.length : orders.length}`,
      action: () => setActiveTab('workspace'),
    },
    {
      id: 'leaderboard' as const,
      label: 'Top-3 & 20 ishchi',
      meta: `${operators.length}`,
      action: () => setActiveTab('leaderboard'),
    },
    {
      id: 'chat' as const,
      label: 'Problema chat',
      meta: `${openChatIssueCount > 0 ? `${openChatIssueCount} muammo` : chatMessages.length}`,
      action: () => setActiveTab('chat'),
    },
    ...(activeRole === 'admin'
      ? [
          {
            id: 'team' as const,
            label: 'Login & Parol bazasi',
            meta: `${teamUsersForPanel.length}`,
            action: () => setActiveTab('team'),
          },
        ]
      : []),
  ].filter(
    (item) =>
      !sidebarQuery ||
      item.label.toLowerCase().includes(sidebarQuery) ||
      item.meta.toLowerCase().includes(sidebarQuery),
  );

  const filteredDemoOperators = sidebarQuery
    ? operators.filter(
        (op) =>
          op.name.toLowerCase().includes(sidebarQuery) ||
          String(op.slotNumber).includes(sidebarQuery),
      )
    : operators;

  return (
    <div className="min-h-screen bg-[#0B0E0D] text-[#F9FAFB] flex flex-col lg:flex-row">
      {/* Left Navigation Sidebar */}
      <aside className="lg:w-[272px] lg:h-screen lg:sticky lg:top-0 lg:overflow-y-auto bg-[#131716] border-b lg:border-b-0 lg:border-r border-[#232927] flex flex-col justify-between shrink-0">
        <div className="p-4 lg:p-5 space-y-4">
          {/* Brand Logo */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#22C55E]/15 border border-[#22C55E]/35 flex items-center justify-center shrink-0">
                <span className="text-sm font-extrabold text-[#22C55E]">B</span>
              </div>
              <div className="min-w-0">
                <div className="text-base font-extrabold tracking-tight text-[#F9FAFB] truncate">
                  Becall CRM
                </div>
                <div className="text-[11px] text-[#8E9694] truncate">
                  {roleLabels[activeRole]} {isDemoMode ? '· Demo' : ''}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              aria-label="Tizimdan chiqish"
              className="lg:hidden inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#F9FAFB] bg-[#1C2120] border border-[#232927] rounded-lg"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Chiqish</span>
            </button>
          </div>

          {/* Rounded Search Input */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#8E9694] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={sidebarSearch}
              onChange={(e) => setSidebarSearch(e.target.value)}
              placeholder="Bo‘lim yoki operator..."
              aria-label="Menyu bo‘ylab qidiruv"
              className="w-full pl-9 pr-3 py-2 text-xs bg-[#1C2120] border border-[#232927] rounded-full text-[#F9FAFB] placeholder-[#8E9694] focus:outline-none focus:border-[#22C55E]/60 focus:ring-1 focus:ring-[#22C55E]/40"
            />
          </div>

          {/* Categorized Navigation Links */}
          <div className="space-y-1.5">
            <div className="px-1 text-[11px] font-semibold text-[#8E9694] tracking-wide">
              Asosiy bo‘limlar
            </div>
            <nav aria-label="Asosiy menyu" className="flex lg:flex-col gap-1.5 overflow-x-auto pb-1 lg:pb-0">
              <button
                type="button"
                onClick={() => setActiveTab('workspace')}
                className={`flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'workspace'
                    ? 'bg-[#1C2120] text-[#F9FAFB] border border-[#22C55E]/40 shadow-[0_0_20px_-10px_rgba(34,197,94,0.5)]'
                    : 'text-[#8E9694] hover:text-[#F9FAFB] hover:bg-[#1C2120]/70 border border-transparent'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  {activeRole === 'admin' ? (
                    <LayoutDashboard className={`w-4 h-4 ${activeTab === 'workspace' ? 'text-[#22C55E]' : ''}`} />
                  ) : activeRole === 'logist' ? (
                    <Truck className={`w-4 h-4 ${activeTab === 'workspace' ? 'text-[#22C55E]' : ''}`} />
                  ) : (
                    <ClipboardList className={`w-4 h-4 ${activeTab === 'workspace' ? 'text-[#22C55E]' : ''}`} />
                  )}
                  <span>
                    {activeRole === 'admin'
                      ? 'Admin paneli'
                      : activeRole === 'logist'
                        ? 'Logist navbati'
                        : 'Mening zakaslarim'}
                  </span>
                </span>
                {activeRole === 'operator' && unreadCount > 0 ? (
                  <span className="px-2 py-0.5 text-[11px] font-bold bg-[#22C55E] text-[#06130B] rounded-full font-mono-num">
                    {unreadCount}
                  </span>
                ) : activeRole === 'logist' && pendingZakasCount > 0 ? (
                  <span className="px-2 py-0.5 text-[11px] font-bold bg-[#F59E0B]/20 text-[#FBBF24] border border-[#F59E0B]/35 rounded-full font-mono-num">
                    {pendingZakasCount}
                  </span>
                ) : (
                  <span className="px-2 py-0.5 text-[11px] font-semibold bg-[#0B0E0D] text-[#8E9694] border border-[#232927] rounded-full font-mono-num">
                    {activeRole === 'operator' ? operatorOrders.length : orders.length}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('leaderboard')}
                className={`flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'leaderboard'
                    ? 'bg-[#1C2120] text-[#F9FAFB] border border-[#22C55E]/40 shadow-[0_0_20px_-10px_rgba(34,197,94,0.5)]'
                    : 'text-[#8E9694] hover:text-[#F9FAFB] hover:bg-[#1C2120]/70 border border-transparent'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Trophy className={`w-4 h-4 ${activeTab === 'leaderboard' ? 'text-[#F59E0B]' : ''}`} />
                  <span>Reyting (Top-3)</span>
                </span>
                <span className="px-2 py-0.5 text-[11px] font-semibold bg-[#0B0E0D] text-[#8E9694] border border-[#232927] rounded-full font-mono-num">
                  {operators.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('chat')}
                className={`flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'chat'
                    ? 'bg-[#1C2120] text-[#F9FAFB] border border-[#22C55E]/40 shadow-[0_0_20px_-10px_rgba(34,197,94,0.5)]'
                    : 'text-[#8E9694] hover:text-[#F9FAFB] hover:bg-[#1C2120]/70 border border-transparent'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <MessageSquare className={`w-4 h-4 ${activeTab === 'chat' ? 'text-[#22C55E]' : ''}`} />
                  <span>Problema chat</span>
                </span>
                {unreadChatCount > 0 ? (
                  <span className="px-2 py-0.5 text-[11px] font-bold bg-[#22C55E] text-[#06130B] rounded-full font-mono-num">
                    {unreadChatCount}
                  </span>
                ) : openChatIssueCount > 0 ? (
                  <span className="px-2 py-0.5 text-[11px] font-bold bg-[#F59E0B]/20 text-[#FBBF24] border border-[#F59E0B]/35 rounded-full font-mono-num">
                    {openChatIssueCount}
                  </span>
                ) : (
                  <span className="px-2 py-0.5 text-[11px] font-semibold bg-[#0B0E0D] text-[#8E9694] border border-[#232927] rounded-full font-mono-num">
                    {chatMessages.length}
                  </span>
                )}
              </button>

              {activeRole === 'admin' && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('team');
                    if (!isDemoMode) {
                      listUsersForAdmin()
                        .then(setFbTeamUsers)
                        .catch((err) => setFbError(formatAppErrorMessage(err)));
                    }
                  }}
                  className={`flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    activeTab === 'team'
                      ? 'bg-[#1C2120] text-[#F9FAFB] border border-[#22C55E]/40 shadow-[0_0_20px_-10px_rgba(34,197,94,0.5)]'
                      : 'text-[#8E9694] hover:text-[#F9FAFB] hover:bg-[#1C2120]/70 border border-transparent'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Users className={`w-4 h-4 ${activeTab === 'team' ? 'text-[#22C55E]' : ''}`} />
                    <span>Login va rollar</span>
                  </span>
                  <span className="px-2 py-0.5 text-[11px] font-semibold bg-[#0B0E0D] text-[#8E9694] border border-[#232927] rounded-full font-mono-num">
                    {teamUsersForPanel.length}
                  </span>
                </button>
              )}
            </nav>
          </div>

          {/* Collapsible Folder / Quick Tree */}
          <div className="hidden lg:block pt-2 border-t border-[#232927] space-y-1.5">
            <button
              type="button"
              onClick={() => setTreeExpanded((v) => !v)}
              aria-expanded={treeExpanded}
              className="w-full flex items-center justify-between px-1 py-1 text-[11px] font-semibold text-[#8E9694] hover:text-[#F9FAFB] transition-colors"
            >
              <span className="flex items-center gap-1.5">
                {treeExpanded ? (
                  <FolderOpen className="w-3.5 h-3.5 text-[#22C55E]" />
                ) : (
                  <Folder className="w-3.5 h-3.5 text-[#8E9694]" />
                )}
                <span>Haftalik sikl tuzilmasi</span>
              </span>
              {treeExpanded ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5" />
              )}
            </button>

            {treeExpanded && (
              <div className="pl-3 ml-1.5 border-l border-[#232927] space-y-1">
                {treeNodes.map((node) => (
                  <button
                    key={node.id}
                    type="button"
                    onClick={node.action}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-colors ${
                      activeTab === node.id
                        ? 'text-[#22C55E] bg-[#22C55E]/10 font-semibold'
                        : 'text-[#8E9694] hover:text-[#F9FAFB] hover:bg-[#1C2120]'
                    }`}
                  >
                    <span className="truncate">{node.label}</span>
                    <span className="font-mono-num text-[11px]">{node.meta}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Demo Role Switcher so all 3 roles and 20 workers are testable immediately */}
          {isDemoMode && (
            <div className="pt-3 border-t border-[#232927] space-y-2">
              <div className="text-[11px] font-semibold text-[#8E9694]">
                Rolni almashtirish (Demo)
              </div>
              <div className="grid grid-cols-3 lg:grid-cols-1 gap-1.5">
                {(
                  [
                    ['operator', 'Operator (Ishchi)'],
                    ['logist', 'Logist'],
                    ['admin', 'Admin'],
                  ] as const
                ).map(([roleKey, roleTitle]) => (
                  <button
                    key={roleKey}
                    type="button"
                    onClick={() => {
                      setDemoState((prev) => ({ ...prev, activeRole: roleKey }));
                      if (activeTab !== 'chat') {
                        setActiveTab('workspace');
                      }
                    }}
                    className={`px-3 py-2 text-left text-xs font-semibold rounded-xl border transition-colors whitespace-nowrap ${
                      activeRole === roleKey
                        ? 'bg-[#22C55E] text-[#06130B] border-[#22C55E]'
                        : 'bg-[#1C2120] text-[#F9FAFB] border-[#232927] hover:border-[#8E9694]/50'
                    }`}
                  >
                    {roleTitle}
                  </button>
                ))}
              </div>

              {activeRole === 'operator' && (
                <div className="pt-1">
                  <label
                    htmlFor="demo-operator-select"
                    className="block text-[11px] font-semibold text-[#8E9694] mb-1"
                  >
                    Faol operator (1–20):
                  </label>
                  <select
                    id="demo-operator-select"
                    value={activeOperator.id}
                    onChange={(e) =>
                      setDemoState((prev) => ({
                        ...prev,
                        activeOperatorId: e.target.value,
                      }))
                    }
                    className="w-full px-2.5 py-1.5 text-xs border border-[#232927] rounded-xl bg-[#1C2120] text-[#F9FAFB] focus:outline-none focus:border-[#22C55E]/60"
                  >
                    {(filteredDemoOperators.length > 0 ? filteredDemoOperators : operators).map((op) => (
                      <option key={op.id} value={op.id}>
                        {op.slotNumber}. {op.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Bottom Semi-Circular Progress Gauge & Account Actions */}
        <div className="hidden lg:block p-4 border-t border-[#232927] space-y-3">
          <SemiCircularGauge
            percentage={gaugeData.percentage}
            label={gaugeData.label}
            valueText={gaugeData.valueText}
            subText={gaugeData.subText}
            editableTarget={activeRole === 'admin' ? adminTotalTarget : undefined}
            isCustomTarget={activeRole === 'admin' ? isCustomTeamTarget : false}
            onSaveTarget={activeRole === 'admin' ? handleSaveTeamTarget : undefined}
          />

          <div className="space-y-1.5">
            {isDemoMode && (
              <button
                type="button"
                onClick={handleResetDemo}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-[#8E9694] hover:text-[#F9FAFB] hover:bg-[#1C2120] rounded-xl transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Demo ma’lumotlarni tiklash</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleLogout}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-[#F9FAFB] bg-[#1C2120] hover:bg-[#232927] border border-[#232927] rounded-xl transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>{isDemoMode ? 'Kirish oynasiga qaytish' : 'Chiqish'}</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 bg-[#0B0E0D]/85 backdrop-blur-md border-b border-[#232927] px-4 sm:px-8 py-3.5 flex items-center justify-between gap-6">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#131716] border border-[#232927] flex items-center justify-center shrink-0">
              {activeTab === 'leaderboard' ? (
                <Trophy className="w-4 h-4 text-[#F59E0B]" />
              ) : activeTab === 'chat' ? (
                <MessageSquare className="w-4 h-4 text-[#22C55E]" />
              ) : activeTab === 'team' ? (
                <Users className="w-4 h-4 text-[#22C55E]" />
              ) : activeRole === 'admin' ? (
                <LayoutDashboard className="w-4 h-4 text-[#22C55E]" />
              ) : activeRole === 'logist' ? (
                <Truck className="w-4 h-4 text-[#22C55E]" />
              ) : (
                <ClipboardList className="w-4 h-4 text-[#22C55E]" />
              )}
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold text-[#F9FAFB] truncate">
                {activeTab === 'leaderboard'
                  ? 'Umumiy Reyting va Top-3'
                  : activeTab === 'chat'
                    ? 'Problema Chat · Umumiy guruh'
                    : activeTab === 'team'
                      ? 'Jamoa ruxsatlari'
                      : activeRole === 'admin'
                        ? 'Admin · Kompaniya kassasi va shablonlar'
                        : activeRole === 'logist'
                          ? 'Logist · Buyurtma statuslari'
                          : `Operator · ${activeOperator.name}`}
              </div>
              <div className="text-[11px] text-[#8E9694] truncate hidden sm:block">
                Becall Nova line &amp; Universal Max boshqaruv paneli
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="px-2.5 py-1 rounded-full bg-[#131716] border border-[#232927] text-xs text-[#8E9694] font-mono-num whitespace-nowrap">
              Shanba 19:00 · 12%
            </span>
            {!isDemoMode && firebaseUser && (
              <span className="text-xs text-[#F9FAFB] bg-[#1C2120] border border-[#232927] px-2.5 py-1 rounded-full hidden sm:inline truncate max-w-48 font-mono-num">
                {extractLoginDisplay(firebaseUser.email || '', userAccount?.loginName)}
              </span>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto">
          {!isDemoMode && operators.length === 0 && activeRole !== 'admin' && (
            <div
              role="status"
              className="mb-6 p-4 rounded-2xl bg-[#F59E0B]/10 border border-[#F59E0B]/30 text-xs text-[#FBBF24]"
            >
              Admin hali 20 ta operator bazasini ishga tushirmagan. Admin panelidan «20 ta operator bazasini yaratish» tugmasi bosilgach buyurtma kiritish faollashadi.
            </div>
          )}
          {fbError && (
            <div
              role="alert"
              className="mb-6 p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300"
            >
              Firebase xatoligi: {fbError}
            </div>
          )}

          {activeTab === 'leaderboard' ? (
            <LeaderboardView
              operators={operators}
              orders={orders}
              activeOperatorId={activeRole === 'operator' ? activeOperator.id : undefined}
            />
          ) : activeTab === 'chat' ? (
            <ProblemChatView
              messages={chatMessages}
              orders={activeRole === 'operator' ? operatorOrders : orders}
              currentUid={chatIdentity.uid}
              currentName={chatIdentity.name}
              currentRole={activeRole}
              currentOperatorId={chatIdentity.operatorId}
              memberCount={Math.max(teamUsersForPanel.length, operators.length + 2)}
              onSendMessage={handleSendChatMessage}
              onUpdateMessageStatus={handleUpdateChatMessageStatus}
              onDeleteMessage={handleDeleteChatMessage}
            />
          ) : activeTab === 'team' && activeRole === 'admin' ? (
            <TeamManagementPanel
              users={teamUsersForPanel}
              operators={operators}
              currentUid={firebaseUser?.uid}
              isDemoMode={isDemoMode}
              onCreateCredentialUser={handleCreateCredentialUser}
              onRenameUser={handleUpdateTeamUserName}
              onUpdateUserRole={handleUpdateTeamUserRole}
              onDeleteUser={handleDeleteTeamUser}
            />
          ) : activeRole === 'admin' ? (
            <AdminWorkspace
              operators={operators}
              orders={orders}
              isFirebaseMode={!isDemoMode}
              teamWeeklyTarget={adminTotalTarget}
              isCustomTeamTarget={isCustomTeamTarget}
              onUpdateTeamTarget={handleSaveTeamTarget}
              onUpdateTarget={handleUpdateTarget}
              onBulkUpdateTarget={handleBulkUpdateTarget}
              onUpdateOperatorName={handleUpdateOperatorName}
              onSeedFirestore={handleSeedFirestore}
            />
          ) : activeRole === 'logist' ? (
            <LogistWorkspace
              orders={orders}
              operators={operators}
              onUpdateStatus={handleUpdateOrderStatus}
            />
          ) : (
            <OperatorWorkspace
              operator={activeOperator}
              orders={operatorOrders}
              notifications={operatorNotifications}
              canCreateOrder={isDemoMode || operators.length > 0}
              hasCustomTemplate={(() => {
                void templateVersion;
                return hasCustomOperatorTemplate(
                  loadOperatorOrderTemplate(activeOperator.id, activeOperator.name),
                  activeOperator.name,
                );
              })()}
              onOpenAddOrder={() => {
                if (!isDemoMode && operators.length === 0) return;
                setEditingOrder(null);
                setOrderModalMode('order');
                setOrderModalOpen(true);
              }}
              onOpenCustomizeTemplate={() => {
                setEditingOrder(null);
                setOrderModalMode('template');
                setOrderModalOpen(true);
              }}
              onEditOrder={(order) => {
                if (order.status !== 'zakas') return;
                setEditingOrder(order);
                setOrderModalMode('order');
                setOrderModalOpen(true);
              }}
              onDeleteOrder={handleDeleteOrderByOperator}
              onMarkNotificationRead={handleMarkNotificationRead}
              onMarkAllRead={handleMarkAllRead}
            />
          )}
        </main>
      </div>

      <OrderFormModal
        isOpen={orderModalOpen}
        onClose={() => {
          setOrderModalOpen(false);
          setEditingOrder(null);
          setOrderModalMode('order');
        }}
        onSubmit={async (input) => {
          if (editingOrder) {
            await handleUpdateOrderByOperator(editingOrder, input);
          } else {
            await handleCreateOrder(input);
          }
        }}
        operatorId={activeOperator.id}
        defaultSpecialist={activeOperator.name}
        editingOrder={editingOrder}
        initialMode={orderModalMode}
        onTemplateUpdated={() => setTemplateVersion((v) => v + 1)}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <BecallAppContent />
    </ErrorBoundary>
  );
}
