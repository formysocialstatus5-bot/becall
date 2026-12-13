import { type User } from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { createSeedData } from '../data/seedData';
import {
  OperationType,
  createUserWithLoginPasswordSecondary,
  db,
  handleFirestoreError,
} from '../firebase';
import type {
  ChatIssueStatus,
  ChatMessageType,
  OperatorProfile,
  Order,
  OrderFormInput,
  OrderStatus,
  ProblemChatMessage,
  StatusNotification,
  UserAccount,
  UserRole,
} from '../types/becall';
import {
  ORDER_STATUS_META,
  getCurrentSalesWeekBounds,
} from '../utils/calculations';
import {
  extractLoginDisplay,
  validateCredentialInput,
  validateDisplayName,
} from '../utils/authHelpers';

const BOOTSTRAP_ADMIN_EMAIL = 'aknazarovmarat5@gmail.com';

function toIsoString(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string') {
    return val;
  }
  return new Date().toISOString();
}

export async function ensureUserAccount(user: User): Promise<UserAccount> {
  const path = `users/${user.uid}`;
  let snap;
  try {
    const userRef = doc(db, 'users', user.uid);
    snap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  if (snap.exists()) {
    const data = snap.data();
    return {
      uid: data.uid,
      email: data.email,
      loginName: data.loginName,
      authMethod: data.authMethod,
      displayName: data.displayName,
      role: data.role as UserRole,
      operatorId: data.operatorId,
      createdAt: toIsoString(data.createdAt),
      updatedAt: toIsoString(data.updatedAt),
    };
  }

  if (!user.emailVerified && user.email !== BOOTSTRAP_ADMIN_EMAIL) {
    throw new Error('Hisobingiz Admin tomonidan ro‘yxatdan o‘tkazilmagan yoki o‘chirilgan.');
  }

  try {
    const userRef = doc(db, 'users', user.uid);

    const isBootstrapAdmin = user.email === BOOTSTRAP_ADMIN_EMAIL;
    const role: UserRole = isBootstrapAdmin ? 'admin' : 'operator';
    const displayName = (user.displayName || user.email || 'Operator').slice(0, 120);
    const payload: Record<string, unknown> = {
      uid: user.uid,
      email: user.email || '',
      authMethod: 'google',
      displayName,
      role,
      operatorId: 'op_1',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(userRef, payload);
    const nowIso = new Date().toISOString();
    return {
      uid: user.uid,
      email: user.email || '',
      authMethod: 'google',
      displayName,
      role,
      operatorId: 'op_1',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeOperators(
  onData: (operators: OperatorProfile[]) => void,
  onError: (err: Error) => void,
): () => void {
  const path = 'operators';
  const q = query(collection(db, path), orderBy('slotNumber', 'asc'), limit(25));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: OperatorProfile[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: data.id,
          name: data.name,
          slotNumber: Number(data.slotNumber),
          weeklyTarget: Number(data.weeklyTarget || 0),
          acceptedKassa: Number(data.acceptedKassa || 0),
          pendingKassa: Number(data.pendingKassa || 0),
          ordersCount: Number(data.ordersCount || 0),
          acceptedCount: Number(data.acceptedCount || 0),
          ownerUid: data.ownerUid,
          updatedAt: toIsoString(data.updatedAt),
        };
      });
      onData(items);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch (e) {
        onError(e instanceof Error ? e : new Error(String(e)));
      }
    },
  );
}

export function subscribeOrders(
  role: UserRole,
  uid: string,
  onData: (orders: Order[]) => void,
  onError: (err: Error) => void,
): () => void {
  const path = 'orders';
  const q =
    role === 'admin' || role === 'logist'
      ? query(collection(db, path), orderBy('createdAt', 'desc'), limit(200))
      : query(
          collection(db, path),
          where('operatorUid', '==', uid),
          limit(200),
        );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: Order[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: data.id,
          operatorId: data.operatorId,
          operatorUid: data.operatorUid,
          operatorName: data.operatorName,
          company: data.company,
          product: data.product,
          specialist: data.specialist,
          clientName: data.clientName,
          phone: data.phone,
          region: data.region,
          district: data.district,
          landmark: data.landmark,
          quantity: Number(data.quantity || 1),
          unitPrice: Number(data.unitPrice || 0),
          totalAmount: Number(data.totalAmount || 0),
          deliveryDate: data.deliveryDate,
          condition: data.condition || '',
          status: data.status as OrderStatus,
          logistNote: data.logistNote,
          weekKey: data.weekKey,
          createdAt: toIsoString(data.createdAt),
          updatedAt: toIsoString(data.updatedAt),
        };
      });
      items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      onData(items);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch (e) {
        onError(e instanceof Error ? e : new Error(String(e)));
      }
    },
  );
}

export function subscribeNotifications(
  role: UserRole,
  uid: string,
  onData: (notifications: StatusNotification[]) => void,
  onError: (err: Error) => void,
): () => void {
  const path = 'notifications';
  const q =
    role === 'admin' || role === 'logist'
      ? query(collection(db, path), orderBy('createdAt', 'desc'), limit(100))
      : query(
          collection(db, path),
          where('operatorUid', '==', uid),
          limit(100),
        );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: StatusNotification[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: data.id,
          orderId: data.orderId,
          operatorId: data.operatorId,
          operatorUid: data.operatorUid,
          clientName: data.clientName,
          previousStatus: data.previousStatus as OrderStatus,
          newStatus: data.newStatus as OrderStatus,
          message: data.message,
          isRead: Boolean(data.isRead),
          createdAt: toIsoString(data.createdAt),
        };
      });
      items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      onData(items);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch (e) {
        onError(e instanceof Error ? e : new Error(String(e)));
      }
    },
  );
}

export async function seedFirestoreDemoData(adminUid: string): Promise<number> {
  const seed = createSeedData();

  try {
    const existing = await getDocs(query(collection(db, 'operators'), limit(1)));
    if (existing.empty) {
      const opBatch = writeBatch(db);
      for (const op of seed.operators) {
        const ref = doc(db, 'operators', op.id);
        opBatch.set(ref, {
          id: op.id,
          name: op.name,
          slotNumber: op.slotNumber,
          weeklyTarget: op.weeklyTarget,
          acceptedKassa: op.acceptedKassa,
          pendingKassa: op.pendingKassa,
          ordersCount: op.ordersCount,
          acceptedCount: op.acceptedCount,
          ownerUid: op.id === 'op_1' ? adminUid : '',
          updatedAt: serverTimestamp(),
        });
      }
      await opBatch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'operators');
  }

  try {
    const existingOrders = await getDocs(query(collection(db, 'orders'), limit(1)));
    if (existingOrders.empty) {
      const ordersBatch = writeBatch(db);
      for (const order of seed.orders) {
        const ref = doc(db, 'orders', order.id);
        ordersBatch.set(ref, {
          id: order.id,
          operatorId: order.operatorId,
          operatorUid: adminUid,
          operatorName: order.operatorName,
          company: order.company,
          product: order.product,
          specialist: order.specialist,
          clientName: order.clientName,
          phone: order.phone,
          region: order.region,
          district: order.district,
          landmark: order.landmark,
          quantity: order.quantity,
          unitPrice: order.unitPrice,
          totalAmount: order.totalAmount,
          deliveryDate: order.deliveryDate,
          condition: order.condition,
          status: order.status,
          logistNote: order.logistNote || '',
          weekKey: order.weekKey,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await ordersBatch.commit();
    }
    return seed.operators.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'orders');
  }
}

export async function createOrderInFirestore(params: {
  input: OrderFormInput;
  operatorId: string;
  operatorUid: string;
  operatorName: string;
}): Promise<void> {
  const { input, operatorId, operatorUid, operatorName } = params;
  const orderId = `ord_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `orders/${orderId}`;
  const totalAmount = Math.round(input.unitPrice * input.quantity);
  const { weekKey } = getCurrentSalesWeekBounds();

  try {
    const batch = writeBatch(db);
    const orderRef = doc(db, 'orders', orderId);
    batch.set(orderRef, {
      id: orderId,
      operatorId,
      operatorUid,
      operatorName: operatorName.slice(0, 120),
      company: input.company.trim().slice(0, 80),
      product: input.product.trim().slice(0, 120),
      specialist: input.specialist.trim().slice(0, 120),
      clientName: input.clientName.trim().slice(0, 160),
      phone: input.phone.trim().slice(0, 32),
      region: input.region.trim().slice(0, 80),
      district: input.district.trim().slice(0, 80),
      landmark: input.landmark.trim().slice(0, 200),
      quantity: input.quantity,
      unitPrice: input.unitPrice,
      totalAmount,
      deliveryDate: input.deliveryDate.trim().slice(0, 20),
      condition: input.condition.trim().slice(0, 300),
      status: 'zakas',
      weekKey,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const opRef = doc(db, 'operators', operatorId);
    batch.update(opRef, {
      ordersCount: increment(1),
      pendingKassa: increment(totalAmount),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateOrderByOperatorInFirestore(params: {
  order: Order;
  input: OrderFormInput;
}): Promise<void> {
  const { order, input } = params;
  if (order.status !== 'zakas') {
    throw new Error('Faqat "Zakas" statusidagi buyurtmani o‘zgartirish mumkin');
  }

  const path = `orders/${order.id}`;
  const totalAmount = Math.round(input.unitPrice * input.quantity);
  const delta = totalAmount - order.totalAmount;

  try {
    const batch = writeBatch(db);
    const orderRef = doc(db, 'orders', order.id);
    batch.update(orderRef, {
      company: input.company.trim().slice(0, 80),
      product: input.product.trim().slice(0, 120),
      specialist: input.specialist.trim().slice(0, 120),
      clientName: input.clientName.trim().slice(0, 160),
      phone: input.phone.trim().slice(0, 32),
      region: input.region.trim().slice(0, 80),
      district: input.district.trim().slice(0, 80),
      landmark: input.landmark.trim().slice(0, 200),
      quantity: input.quantity,
      unitPrice: input.unitPrice,
      totalAmount,
      deliveryDate: input.deliveryDate.trim().slice(0, 20),
      condition: input.condition.trim().slice(0, 300),
      status: 'zakas',
      updatedAt: serverTimestamp(),
    });

    if (delta !== 0) {
      const opRef = doc(db, 'operators', order.operatorId);
      const opSnap = await getDoc(opRef);
      if (opSnap.exists()) {
        const currentPending = Number(opSnap.data().pendingKassa || 0);
        batch.update(opRef, {
          pendingKassa: Math.max(0, currentPending + delta),
          updatedAt: serverTimestamp(),
        });
      }
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteOrderByOperatorInFirestore(order: Order): Promise<void> {
  if (order.status !== 'zakas') {
    throw new Error('Faqat "Zakas" statusidagi buyurtmani o‘chirish mumkin');
  }

  const path = `orders/${order.id}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'orders', order.id));

    const opRef = doc(db, 'operators', order.operatorId);
    const opSnap = await getDoc(opRef);
    if (opSnap.exists()) {
      const data = opSnap.data();
      batch.update(opRef, {
        ordersCount: Math.max(0, Number(data.ordersCount || 0) - 1),
        pendingKassa: Math.max(0, Number(data.pendingKassa || 0) - order.totalAmount),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function updateOrderStatusInFirestore(params: {
  order: Order;
  newStatus: OrderStatus;
  logistNote?: string;
}): Promise<void> {
  const { order, newStatus, logistNote } = params;
  if (order.status === newStatus && (logistNote ?? '') === (order.logistNote ?? '')) {
    return;
  }

  const path = `orders/${order.id}`;
  try {
    const batch = writeBatch(db);
    const orderRef = doc(db, 'orders', order.id);
    batch.update(orderRef, {
      status: newStatus,
      logistNote: (logistNote ?? order.logistNote ?? '').trim().slice(0, 240),
      updatedAt: serverTimestamp(),
    });

    const opRef = doc(db, 'operators', order.operatorId);
    const acceptedDelta =
      (newStatus === 'uspeshno' ? order.totalAmount : 0) -
      (order.status === 'uspeshno' ? order.totalAmount : 0);
    const isOpenNew = newStatus === 'zakas' || newStatus === 'yolda';
    const isOpenOld = order.status === 'zakas' || order.status === 'yolda';
    const pendingDelta =
      (isOpenNew ? order.totalAmount : 0) -
      (isOpenOld ? order.totalAmount : 0);
    const acceptedCountDelta =
      (newStatus === 'uspeshno' ? 1 : 0) - (order.status === 'uspeshno' ? 1 : 0);

    const opSnap = await getDoc(opRef);
    if (opSnap.exists()) {
      const opData = opSnap.data();
      batch.update(opRef, {
        acceptedKassa: Math.max(0, Number(opData.acceptedKassa || 0) + acceptedDelta),
        pendingKassa: Math.max(0, Number(opData.pendingKassa || 0) + pendingDelta),
        acceptedCount: Math.max(0, Number(opData.acceptedCount || 0) + acceptedCountDelta),
        updatedAt: serverTimestamp(),
      });
    }

    if (order.status !== newStatus) {
      const notifId = `notif_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const notifRef = doc(db, 'notifications', notifId);
      const statusMeta = ORDER_STATUS_META[newStatus] ?? ORDER_STATUS_META.zakas;
      batch.set(notifRef, {
        id: notifId,
        orderId: order.id,
        operatorId: order.operatorId,
        operatorUid: order.operatorUid,
        clientName: order.clientName.slice(0, 160),
        previousStatus: order.status,
        newStatus,
        message: `${order.clientName} buyurtmasi "${statusMeta.label}" statusiga o‘tkazildi`.slice(0, 240),
        isRead: false,
        createdAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markNotificationReadInFirestore(notificationId: string): Promise<void> {
  const path = `notifications/${notificationId}`;
  try {
    await updateDoc(doc(db, 'notifications', notificationId), {
      isRead: true,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateOperatorTargetInFirestore(
  operatorId: string,
  weeklyTarget: number,
  name?: string,
): Promise<void> {
  const path = `operators/${operatorId}`;
  try {
    const payload: Record<string, unknown> = {
      weeklyTarget,
      updatedAt: serverTimestamp(),
    };
    if (name && name.trim()) {
      payload.name = name.trim().slice(0, 120);
    }
    await updateDoc(doc(db, 'operators', operatorId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function listUsersForAdmin(): Promise<UserAccount[]> {
  const path = 'users';
  try {
    const snap = await getDocs(query(collection(db, path), limit(50)));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        uid: data.uid,
        email: data.email,
        loginName: data.loginName || extractLoginDisplay(data.email || ''),
        authMethod: data.authMethod || 'google',
        displayName: data.displayName,
        role: data.role as UserRole,
        operatorId: data.operatorId,
        createdAt: toIsoString(data.createdAt),
        updatedAt: toIsoString(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createTeamUserByAdmin(params: {
  displayName: string;
  login: string;
  password: string;
  role: UserRole;
  operatorId?: string;
}): Promise<{ account: UserAccount; loginName: string }> {
  const check = validateCredentialInput(params);
  if (!check.valid) {
    throw new Error(check.error);
  }

  const createdAuth = await createUserWithLoginPasswordSecondary(
    params.login,
    params.password,
  );
  const path = `users/${createdAuth.uid}`;

  try {
    const displayName = params.displayName.trim().slice(0, 120);
    const operatorId = params.role === 'operator' ? params.operatorId || 'op_1' : undefined;
    const payload: Record<string, unknown> = {
      uid: createdAuth.uid,
      email: createdAuth.email,
      loginName: check.loginName.slice(0, 64),
      authMethod: 'password',
      displayName,
      role: params.role,
      ...(operatorId ? { operatorId } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(doc(db, 'users', createdAuth.uid), payload);

    if (operatorId) {
      const opRef = doc(db, 'operators', operatorId);
      const opSnap = await getDoc(opRef);
      if (opSnap.exists()) {
        await updateDoc(opRef, {
          name: displayName,
          ownerUid: createdAuth.uid,
          updatedAt: serverTimestamp(),
        });
      }
    }

    const nowIso = new Date().toISOString();
    return {
      loginName: check.loginName,
      account: {
        uid: createdAuth.uid,
        email: createdAuth.email,
        loginName: check.loginName,
        authMethod: 'password',
        displayName,
        role: params.role,
        operatorId,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateOperatorNameInFirestore(
  operatorId: string,
  rawName: string,
): Promise<string> {
  const check = validateDisplayName(rawName);
  if (!check.valid) {
    throw new Error(check.error);
  }
  const path = `operators/${operatorId}`;
  try {
    await updateDoc(doc(db, 'operators', operatorId), {
      name: check.name,
      updatedAt: serverTimestamp(),
    });
    return check.name;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateUserDisplayNameInFirestore(params: {
  uid: string;
  displayName: string;
  role?: UserRole;
  operatorId?: string;
}): Promise<string> {
  const check = validateDisplayName(params.displayName);
  if (!check.valid) {
    throw new Error(check.error);
  }
  const path = `users/${params.uid}`;
  try {
    await updateDoc(doc(db, 'users', params.uid), {
      displayName: check.name,
      updatedAt: serverTimestamp(),
    });

    if (params.role === 'operator' && params.operatorId) {
      const opRef = doc(db, 'operators', params.operatorId);
      const opSnap = await getDoc(opRef);
      if (opSnap.exists()) {
        await updateDoc(opRef, {
          name: check.name,
          updatedAt: serverTimestamp(),
        });
      }
    }

    return check.name;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateUserRoleInFirestore(
  uid: string,
  role: UserRole,
  operatorId?: string,
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      role,
      operatorId: role === 'operator' ? operatorId || 'op_1' : deleteField(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTeamUserDoc(uid: string): Promise<void> {
  const path = `users/${uid}`;
  try {
    const userRef = doc(db, 'users', uid);
    const userSnap = await getDoc(userRef);
    if (userSnap.exists()) {
      const operatorId = userSnap.data().operatorId as string | undefined;
      if (operatorId) {
        const opRef = doc(db, 'operators', operatorId);
        const opSnap = await getDoc(opRef);
        if (opSnap.exists() && opSnap.data().ownerUid === uid) {
          await updateDoc(opRef, {
            ownerUid: '',
            updatedAt: serverTimestamp(),
          });
        }
      }
    }
    await deleteDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeTeamTargetSettings(
  onData: (teamWeeklyTarget: number | null) => void,
  onError: (err: Error) => void,
): () => void {
  const path = 'settings/team';
  return onSnapshot(
    doc(db, 'settings', 'team'),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const val = Number(snap.data().teamWeeklyTarget || 0);
      onData(Number.isFinite(val) && val > 0 ? val : null);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.GET, path);
      } catch (e) {
        onError(e instanceof Error ? e : new Error(String(e)));
      }
    },
  );
}

export async function saveTeamWeeklyTargetInFirestore(
  teamWeeklyTarget: number | null,
  adminUid: string,
): Promise<void> {
  const path = 'settings/team';
  const safeVal =
    typeof teamWeeklyTarget === 'number' && Number.isFinite(teamWeeklyTarget) && teamWeeklyTarget > 0
      ? Math.min(100_000_000_000, Math.round(teamWeeklyTarget))
      : 0;
  try {
    await setDoc(doc(db, 'settings', 'team'), {
      id: 'team',
      teamWeeklyTarget: safeVal,
      updatedByUid: adminUid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeChatMessages(
  onData: (messages: ProblemChatMessage[]) => void,
  onError: (err: Error) => void,
): () => void {
  const path = 'chat_messages';
  const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(200));

  return onSnapshot(
    q,
    (snapshot) => {
      const items: ProblemChatMessage[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: data.id,
          senderUid: data.senderUid,
          senderName: data.senderName,
          senderRole: data.senderRole as UserRole,
          senderOperatorId: typeof data.senderOperatorId === 'string' ? data.senderOperatorId : undefined,
          text: data.text,
          messageType: (data.messageType === 'issue' ? 'issue' : 'text') as ChatMessageType,
          issueStatus:
            data.issueStatus === 'resolved' || data.issueStatus === 'open'
              ? (data.issueStatus as ChatIssueStatus)
              : undefined,
          isPinned: Boolean(data.isPinned),
          replyToId: typeof data.replyToId === 'string' ? data.replyToId : undefined,
          replyToSender: typeof data.replyToSender === 'string' ? data.replyToSender : undefined,
          replyToText: typeof data.replyToText === 'string' ? data.replyToText : undefined,
          orderId: typeof data.orderId === 'string' ? data.orderId : undefined,
          orderSummary: typeof data.orderSummary === 'string' ? data.orderSummary : undefined,
          createdAt: toIsoString(data.createdAt),
          updatedAt: toIsoString(data.updatedAt),
        };
      });
      items.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      onData(items);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch (e) {
        onError(e instanceof Error ? e : new Error(String(e)));
      }
    },
  );
}

export async function sendChatMessageInFirestore(params: {
  senderUid: string;
  senderName: string;
  senderRole: UserRole;
  senderOperatorId?: string;
  text: string;
  messageType: ChatMessageType;
  replyToId?: string;
  replyToSender?: string;
  replyToText?: string;
  orderId?: string;
  orderSummary?: string;
}): Promise<void> {
  const messageId = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `chat_messages/${messageId}`;
  const cleanText = params.text.trim().slice(0, 2000);
  if (!cleanText) {
    throw new Error('Xabar matnini kiriting');
  }

  const payload: Record<string, unknown> = {
    id: messageId,
    senderUid: params.senderUid,
    senderName: params.senderName.trim().slice(0, 120) || 'Foydalanuvchi',
    senderRole: params.senderRole,
    text: cleanText,
    messageType: params.messageType,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (params.senderOperatorId && params.senderOperatorId.trim()) {
    payload.senderOperatorId = params.senderOperatorId.trim().slice(0, 64);
  }
  if (params.messageType === 'issue') {
    payload.issueStatus = 'open';
  }
  if (params.replyToId && params.replyToSender && params.replyToText) {
    payload.replyToId = params.replyToId.trim().slice(0, 128);
    payload.replyToSender = params.replyToSender.trim().slice(0, 120);
    payload.replyToText = params.replyToText.trim().slice(0, 200);
  }
  if (params.orderId && params.orderSummary) {
    payload.orderId = params.orderId.trim().slice(0, 128);
    payload.orderSummary = params.orderSummary.trim().slice(0, 200);
  }

  try {
    await setDoc(doc(db, 'chat_messages', messageId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateChatMessageStatusInFirestore(params: {
  messageId: string;
  issueStatus?: ChatIssueStatus;
  isPinned?: boolean;
}): Promise<void> {
  const path = `chat_messages/${params.messageId}`;
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (params.issueStatus === 'open' || params.issueStatus === 'resolved') {
    payload.issueStatus = params.issueStatus;
  }
  if (typeof params.isPinned === 'boolean') {
    payload.isPinned = params.isPinned;
  }

  try {
    await updateDoc(doc(db, 'chat_messages', params.messageId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteChatMessageInFirestore(messageId: string): Promise<void> {
  const path = `chat_messages/${messageId}`;
  try {
    await deleteDoc(doc(db, 'chat_messages', messageId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

