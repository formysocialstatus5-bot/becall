# Security Specification & Dirty Dozen Audit

## 1. Data Invariants
1. **Role Integrity**: Only the bootstrapped admin (`aknazarovmarat5@gmail.com` with `email_verified == true`) or an existing Admin can assign `admin` or `logist` roles in `/users/{uid}`. Standard users self-registering may only create `role: 'operator'`.
2. **Operator Status Lock**: Operators (`role == 'operator'`) can create orders ONLY with initial status `'zakas'` and `operatorUid == request.auth.uid`. Operators can update or delete their own orders ONLY while `existing().status == 'zakas'`, and can NEVER change `status` (`allow update` status transitions are strictly restricted to Logist and Admin).
3. **Order-to-Operator Binding**: Every `/orders/{orderId}` must reference an existing `/operators/{operatorId}` via `exists()`.
4. **PII Isolation**: Client PII (`clientName`, `phone`, `landmark`, `condition`) inside `/orders/{orderId}` is readable only by the owning operator (`operatorUid == request.auth.uid`), the Logist, or the Admin. Leaderboard stats live in `/operators/{operatorId}` without client PII.
5. **Notification Integrity**: Only Logist or Admin can create `/notifications/{notificationId}`. Only the owning operator can mark `isRead: true` on their own notifications.
6. **Team Target Settings Integrity**: Only Admin can create, update, or delete `/settings/team` (`teamWeeklyTarget`); `allow list` is disabled and `updatedByUid` must match `request.auth.uid`.
7. **Temporal & Schema Strictness**: Every `create` verifies `keys().hasAll(...)` and `keys().hasOnly(...)`, string `.size()` bounds, numeric bounds, and `createdAt == request.time` / `updatedAt == request.time`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Privilege Escalation on Signup**: Operator creates `/users/{uid}` with `role: 'admin'`.
2. **Unverified Admin Email Spoof**: Request with `email: 'aknazarovmarat5@gmail.com'` and `email_verified: false`.
3. **Operator Status Tampering**: Operator attempts to `update` `/orders/{orderId}` changing `status` to `'uspeshno'`.
4. **Operator Creating Pre-Accepted Order**: Operator attempts to `create` `/orders/{orderId}` with `status: 'uspeshno'`.
5. **Identity Spoofing on Order Create**: Operator A creates an order with `operatorUid: 'operator_b_uid'`.
6. **Shadow Ghost Field Injection**: User includes `"isVerified": true` or `"bonus": 999` on `/orders/{orderId}` create/update.
7. **Orphaned Order Creation**: Operator creates an order referencing non-existent `operatorId: 'ghost_99'`.
8. **Cross-Operator PII Read**: Operator A attempts to `get` or `list` Operator B's `/orders` documents.
9. **Resource Poisoning (1MB ID / String)**: Attacker sends a 2KB string in `orderId` or `clientName`.
10. **Client Clock Manipulation**: User creates an order with backdated `createdAt` not equal to `request.time`.
11. **Notification Spoofing**: Operator attempts to create a fake `/notifications/{id}` document directly.
12. **Target Tampering by Operator**: Operator attempts to `update` their own `weeklyTarget` or `acceptedKassa` directly to `999999999` on `/operators/{operatorId}`.
