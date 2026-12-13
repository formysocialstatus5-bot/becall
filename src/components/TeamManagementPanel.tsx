import { useState, type FormEvent } from 'react';
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Pencil,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import type { OperatorProfile, UserAccount, UserRole } from '../types/becall';
import {
  extractLoginDisplay,
  generateSecureReadablePassword,
  mapFirebaseAuthError,
  validateCredentialInput,
  validateDisplayName,
} from '../utils/authHelpers';
import { copyTextToClipboard } from '../utils/clipboard';

interface TeamManagementPanelProps {
  users: UserAccount[];
  operators: OperatorProfile[];
  currentUid?: string;
  isDemoMode: boolean;
  onCreateCredentialUser: (params: {
    displayName: string;
    login: string;
    password: string;
    role: UserRole;
    operatorId?: string;
  }) => Promise<{ account: UserAccount; loginName: string }>;
  onRenameUser: (uid: string, displayName: string) => Promise<void>;
  onUpdateUserRole: (uid: string, role: UserRole, operatorId?: string) => Promise<void>;
  onDeleteUser: (uid: string) => Promise<void>;
}

export function TeamManagementPanel({
  users,
  operators,
  currentUid,
  isDemoMode,
  onCreateCredentialUser,
  onRenameUser,
  onUpdateUserRole,
  onDeleteUser,
}: TeamManagementPanelProps) {
  const operatorSlots =
    operators.length > 0
      ? operators.map((op) => ({ id: op.id, slotNumber: op.slotNumber, name: op.name }))
      : Array.from({ length: 20 }, (_, i) => ({
          id: `op_${i + 1}`,
          slotNumber: i + 1,
          name: `${i + 1}-operator`,
        }));

  const [displayName, setDisplayName] = useState(operators[0]?.name || 'Sardor Sobirov');
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState<UserRole>('operator');
  const [operatorId, setOperatorId] = useState(operatorSlots[0]?.id || 'op_1');

  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [createdBanner, setCreatedBanner] = useState<{
    displayName: string;
    loginName: string;
    password: string;
    role: UserRole;
  } | null>(null);
  const [copiedBanner, setCopiedBanner] = useState(false);
  const [listError, setListError] = useState<string | null>(null);
  const [editingUid, setEditingUid] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [savingNameUid, setSavingNameUid] = useState<string | null>(null);
  const [confirmDeleteUid, setConfirmDeleteUid] = useState<string | null>(null);
  const [deletingUid, setDeletingUid] = useState<string | null>(null);

  const handleOperatorSlotChange = (nextOpId: string) => {
    setOperatorId(nextOpId);
    const matched = operators.find((op) => op.id === nextOpId);
    if (matched) {
      const wasOperatorDefault =
        !displayName.trim() || operators.some((op) => op.name === displayName.trim());
      if (wasOperatorDefault) {
        setDisplayName(matched.name);
      }
      if (!login.trim()) {
        const slug = matched.name
          .toLowerCase()
          .split(' ')[0]
          .replace(/[^a-z0-9]/g, '');
        if (slug.length >= 3) {
          setLogin(`${slug}_${matched.slotNumber}`);
        }
      }
    }
  };

  const handleRoleChange = (nextRole: UserRole) => {
    setRole(nextRole);
    if (nextRole !== 'operator' && operators.some((op) => op.name === displayName.trim())) {
      setDisplayName(nextRole === 'logist' ? 'Logist' : 'Admin');
    } else if (nextRole === 'operator') {
      const matched = operators.find((op) => op.id === operatorId);
      if (matched && (displayName === 'Logist' || displayName === 'Admin' || !displayName.trim())) {
        setDisplayName(matched.name);
      }
    }
  };

  const handleCreateSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const check = validateCredentialInput({ displayName, login, password, role });
    if (!check.valid) {
      setFormError(check.error);
      return;
    }

    setCreating(true);
    try {
      const result = await onCreateCredentialUser({
        displayName: displayName.trim(),
        login: login.trim(),
        password,
        role,
        operatorId: role === 'operator' ? operatorId : undefined,
      });
      setCreatedBanner({
        displayName: result.account.displayName,
        loginName: result.loginName,
        password,
        role,
      });
      setCopiedBanner(false);
      setLogin('');
      setPassword('');
    } catch (err) {
      setFormError(mapFirebaseAuthError(err));
    } finally {
      setCreating(false);
    }
  };

  const handleCopyCredentials = async () => {
    if (!createdBanner) return;
    const text = `Becall CRM kirish ma'lumotlari:\nXodim: ${createdBanner.displayName}\nLogin: ${createdBanner.loginName}\nParol: ${createdBanner.password}`;
    const ok = await copyTextToClipboard(text);
    if (ok) {
      setCopiedBanner(true);
      setTimeout(() => setCopiedBanner(false), 2000);
    }
  };

  const handleStartRename = (u: UserAccount) => {
    setListError(null);
    setConfirmDeleteUid(null);
    setEditingUid(u.uid);
    setEditingName(u.displayName);
  };

  const handleCancelRename = () => {
    setEditingUid(null);
    setEditingName('');
  };

  const handleSaveRename = async (uid: string) => {
    const check = validateDisplayName(editingName);
    if (!check.valid) {
      setListError(check.error);
      return;
    }
    setSavingNameUid(uid);
    setListError(null);
    try {
      await onRenameUser(uid, check.name);
      setEditingUid(null);
      setEditingName('');
    } catch (err) {
      setListError(mapFirebaseAuthError(err));
    } finally {
      setSavingNameUid(null);
    }
  };

  const handleDelete = async (uid: string) => {
    setDeletingUid(uid);
    setListError(null);
    try {
      await onDeleteUser(uid);
      setConfirmDeleteUid(null);
    } catch (err) {
      setListError(mapFirebaseAuthError(err));
    } finally {
      setDeletingUid(null);
    }
  };

  const handleRoleSlotUpdate = async (uid: string, nextRole: UserRole, nextOperatorId?: string) => {
    setListError(null);
    try {
      await onUpdateUserRole(uid, nextRole, nextOperatorId);
    } catch (err) {
      setListError(mapFirebaseAuthError(err));
    }
  };

  const roleTitleMap: Record<UserRole, string> = {
    operator: 'Operator',
    logist: 'Logist',
    admin: 'Admin',
  };

  return (
    <div className="space-y-6">
      {/* Create Login & Password Account Card */}
      <section className="bento-card rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <UserPlus className="w-5 h-5 text-[#22C55E] shrink-0 mt-0.5" />
            <div>
              <h1 className="text-lg font-bold text-[#F9FAFB]">
                Xodimlar uchun Login va Parol yaratish
              </h1>
              <p className="text-xs sm:text-sm text-[#8E9694] mt-0.5">
                Google hisobi bo‘lmagan xodimlar uchun shu yerdan login, parol va rol yarating.
              </p>
            </div>
          </div>
          {!isDemoMode && (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#8E9694] bg-[#1C2120] border border-[#232927] px-2.5 py-1 rounded-full whitespace-nowrap self-start sm:self-center">
              <KeyRound className="w-3.5 h-3.5 text-[#22C55E]" />
              <span>Firebase Email/Password</span>
            </span>
          )}
        </div>

        {formError && (
          <div
            role="alert"
            className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-xs text-rose-300 space-y-1.5"
          >
            <div className="font-semibold">{formError}</div>
            {formError.includes('Email/Password') && (
              <div className="text-rose-200/80">
                Firebase Console → Authentication → Sign-in method → Email/Password ni yoqib qo‘ying.
              </div>
            )}
          </div>
        )}

        {createdBanner && (
          <div
            role="status"
            className="p-4 rounded-xl bg-[#22C55E]/10 border border-[#22C55E]/35 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div className="space-y-1">
              <div className="text-xs font-bold text-[#4ADE80]">
                Yangi hisob yaratildi ({roleTitleMap[createdBanner.role]}): {createdBanner.displayName}
              </div>
              <div className="text-xs text-[#F9FAFB] font-mono-num flex flex-wrap gap-x-4 gap-y-1">
                <span>
                  Login: <strong>{createdBanner.loginName}</strong>
                </span>
                <span>
                  Parol: <strong>{createdBanner.password}</strong>
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCopyCredentials}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#F9FAFB] bg-[#1C2120] border border-[#22C55E]/40 rounded-lg hover:bg-[#232927]"
              >
                {copiedBanner ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#22C55E]" />
                    <span>Nusxalandi</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-[#22C55E]" />
                    <span>Nusxalash</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => setCreatedBanner(null)}
                className="px-2.5 py-1.5 text-xs font-semibold text-[#8E9694] hover:text-[#F9FAFB]"
              >
                Yopish
              </button>
            </div>
          </div>
        )}

        <form onSubmit={handleCreateSubmit} className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3.5 items-end">
          <div>
            <label htmlFor="create-role" className="block text-xs font-semibold text-[#8E9694] mb-1">
              Rol
            </label>
            <select
              id="create-role"
              value={role}
              onChange={(e) => handleRoleChange(e.target.value as UserRole)}
              className="w-full px-3 py-2 text-xs border border-[#232927] rounded-xl bg-[#1C2120] text-[#F9FAFB] focus:outline-none focus:border-[#22C55E]/60"
            >
              <option value="operator">Operator (Ishchi)</option>
              <option value="logist">Logist</option>
              <option value="admin">Admin</option>
            </select>
          </div>

          {role === 'operator' ? (
            <div>
              <label htmlFor="create-operator-slot" className="block text-xs font-semibold text-[#8E9694] mb-1">
                Operator sloti (1–20)
              </label>
              <select
                id="create-operator-slot"
                value={operatorId}
                onChange={(e) => handleOperatorSlotChange(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-[#232927] rounded-xl bg-[#1C2120] text-[#F9FAFB] focus:outline-none focus:border-[#22C55E]/60"
              >
                {operatorSlots.map((op) => (
                  <option key={op.id} value={op.id}>
                    {op.slotNumber}. {op.name}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div>
              <label htmlFor="create-name" className="block text-xs font-semibold text-[#8E9694] mb-1">
                Xodim ismi
              </label>
              <input
                id="create-name"
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Masalan: Akmal Logist"
                className="w-full px-3 py-2 text-xs bg-[#1C2120] border border-[#232927] rounded-xl text-[#F9FAFB] placeholder-[#8E9694]/60 focus:outline-none focus:border-[#22C55E]/60"
              />
            </div>
          )}

          {role === 'operator' && (
            <div>
              <label htmlFor="create-name-op" className="block text-xs font-semibold text-[#8E9694] mb-1">
                Xodim ismi
              </label>
              <input
                id="create-name-op"
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Sardor Sobirov"
                className="w-full px-3 py-2 text-xs bg-[#1C2120] border border-[#232927] rounded-xl text-[#F9FAFB] placeholder-[#8E9694]/60 focus:outline-none focus:border-[#22C55E]/60"
              />
            </div>
          )}

          <div>
            <label htmlFor="create-login" className="block text-xs font-semibold text-[#8E9694] mb-1">
              Login
            </label>
            <input
              id="create-login"
              type="text"
              value={login}
              onChange={(e) => setLogin(e.target.value)}
              placeholder="masalan: sardor_1"
              autoComplete="off"
              className="w-full px-3 py-2 text-xs font-mono-num bg-[#1C2120] border border-[#232927] rounded-xl text-[#F9FAFB] placeholder-[#8E9694]/60 focus:outline-none focus:border-[#22C55E]/60"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="create-password" className="text-xs font-semibold text-[#8E9694]">
                Parol (kamida 6 belgi)
              </label>
              <button
                type="button"
                onClick={() => {
                  setPassword(generateSecureReadablePassword(8));
                  setShowPassword(true);
                }}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#22C55E] hover:text-[#4ADE80]"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Avto</span>
              </button>
            </div>
            <div className="relative">
              <input
                id="create-password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••"
                autoComplete="new-password"
                className="w-full pl-3 pr-8 py-2 text-xs font-mono-num bg-[#1C2120] border border-[#232927] rounded-xl text-[#F9FAFB] placeholder-[#8E9694]/60 focus:outline-none focus:border-[#22C55E]/60"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Parolni yashirish' : 'Parolni ko‘rsatish'}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[#8E9694] hover:text-[#F9FAFB]"
              >
                {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          <div className={role === 'operator' ? 'sm:col-span-2 lg:col-span-5 flex justify-end' : ''}>
            <button
              type="submit"
              disabled={creating}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2 text-xs font-bold text-[#06130B] bg-[#22C55E] hover:bg-[#16A34A] disabled:opacity-60 rounded-xl transition-colors whitespace-nowrap"
            >
              <UserPlus className="w-4 h-4" />
              <span>{creating ? 'Yaratilmoqda...' : 'Login va parol yaratish'}</span>
            </button>
          </div>
        </form>
      </section>

      {/* Team Users List */}
      <section className="bento-card rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-[#22C55E]" />
          <h2 className="text-base font-bold text-[#F9FAFB]">
            Jamoa foydalanuvchilari ({users.length} ta)
          </h2>
        </div>

        {listError && (
          <div
            role="alert"
            className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-xs font-medium text-rose-300"
          >
            {listError}
          </div>
        )}

        {users.length === 0 ? (
          <p className="text-sm text-[#8E9694] py-4">
            Hozircha qo‘shimcha login va parol yaratilmagan. Yuqoridagi forma orqali xodim hisobini yarating.
          </p>
        ) : (
          <>
            {/* Mobile Cards */}
            <div className="sm:hidden divide-y divide-[#232927]">
              {users.map((u) => {
                const loginLabel = extractLoginDisplay(u.email, u.loginName);
                const isSelf = u.uid === currentUid;
                const isEditingName = editingUid === u.uid;
                const isConfirmingDelete = confirmDeleteUid === u.uid;
                return (
                  <div key={u.uid} className="py-3.5 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1 min-w-0">
                        {isEditingName ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={editingName}
                              onChange={(e) => setEditingName(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  void handleSaveRename(u.uid);
                                } else if (e.key === 'Escape') {
                                  handleCancelRename();
                                }
                              }}
                              aria-label={`${u.displayName} yangi ismi (mobil)`}
                              className="flex-1 min-w-0 px-2.5 py-1 text-xs font-medium bg-[#1C2120] border border-[#22C55E] rounded-lg text-[#F9FAFB] focus:outline-none"
                              autoFocus
                            />
                            <button
                              type="button"
                              onClick={() => handleSaveRename(u.uid)}
                              disabled={savingNameUid === u.uid}
                              aria-label="Ismni saqlash"
                              className="p-1.5 text-[#06130B] bg-[#22C55E] hover:bg-[#16A34A] rounded-lg disabled:opacity-60"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={handleCancelRename}
                              aria-label="Bekor qilish"
                              className="p-1.5 text-[#8E9694] bg-[#1C2120] border border-[#232927] rounded-lg"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold text-sm text-[#F9FAFB] truncate">
                              {u.displayName}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleStartRename(u)}
                              aria-label={`${u.displayName} nomini o‘zgartirish`}
                              className="p-1 text-[#8E9694] hover:text-[#22C55E] hover:bg-[#1C2120] rounded"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                        <div className="text-xs text-[#8E9694] font-mono-num mt-0.5">
                          {loginLabel} · {u.authMethod === 'password' ? 'Login/Parol' : 'Google'}
                          {isSelf ? ' · Joriy hisob' : ''}
                        </div>
                      </div>
                      {!isSelf && !isEditingName && (
                        <div className="shrink-0 flex items-center gap-1">
                          {isConfirmingDelete ? (
                            <>
                              <button
                                type="button"
                                onClick={() => handleDelete(u.uid)}
                                disabled={deletingUid === u.uid}
                                className="px-2 py-1 text-[11px] font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-md disabled:opacity-60"
                              >
                                {deletingUid === u.uid ? '...' : 'Tasdiqlash'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteUid(null)}
                                className="px-2 py-1 text-[11px] font-semibold text-[#8E9694] bg-[#1C2120] border border-[#232927] rounded-md"
                              >
                                Bekor
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingUid(null);
                                setConfirmDeleteUid(u.uid);
                              }}
                              aria-label={`${u.displayName} hisobini o‘chirish`}
                              className="p-1.5 text-rose-400 hover:bg-rose-500/15 rounded-lg"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        aria-label={`${u.displayName} roli (mobil)`}
                        value={u.role}
                        onChange={(e) =>
                          handleRoleSlotUpdate(u.uid, e.target.value as UserRole, u.operatorId)
                        }
                        className="px-2.5 py-1.5 text-xs border border-[#232927] rounded-lg bg-[#1C2120] text-[#F9FAFB]"
                      >
                        <option value="operator">Operator</option>
                        <option value="logist">Logist</option>
                        <option value="admin">Admin</option>
                      </select>
                      <select
                        aria-label={`${u.displayName} operator sloti (mobil)`}
                        value={u.operatorId ?? 'op_1'}
                        disabled={u.role !== 'operator'}
                        onChange={(e) => handleRoleSlotUpdate(u.uid, u.role, e.target.value)}
                        className="px-2.5 py-1.5 text-xs border border-[#232927] rounded-lg bg-[#1C2120] text-[#F9FAFB] disabled:opacity-50"
                      >
                        {operatorSlots.map((op) => (
                          <option key={op.id} value={op.id}>
                            {op.slotNumber}. {op.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[#232927] text-xs font-semibold text-[#8E9694]">
                    <th className="py-2.5 pr-4">Ism</th>
                    <th className="py-2.5 pr-4">Login / Email</th>
                    <th className="py-2.5 pr-4">Usul</th>
                    <th className="py-2.5 pr-4">Rol</th>
                    <th className="py-2.5 pr-4">Operator sloti</th>
                    <th className="py-2.5 text-right">Amal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#232927]">
                  {users.map((u) => {
                    const loginLabel = extractLoginDisplay(u.email, u.loginName);
                    const isSelf = u.uid === currentUid;
                    const isEditingName = editingUid === u.uid;
                    const isConfirmingDelete = confirmDeleteUid === u.uid;
                    return (
                      <tr key={u.uid} className="hover:bg-[#1C2120]/60 transition-colors">
                        <td className="py-3 pr-4 font-semibold text-[#F9FAFB]">
                          {isEditingName ? (
                            <div className="flex items-center gap-1.5">
                              <input
                                type="text"
                                value={editingName}
                                onChange={(e) => setEditingName(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    void handleSaveRename(u.uid);
                                  } else if (e.key === 'Escape') {
                                    handleCancelRename();
                                  }
                                }}
                                aria-label={`${u.displayName} yangi ismi`}
                                className="w-44 px-2.5 py-1 text-xs font-medium bg-[#1C2120] border border-[#22C55E] rounded-lg text-[#F9FAFB] focus:outline-none"
                                autoFocus
                              />
                              <button
                                type="button"
                                onClick={() => handleSaveRename(u.uid)}
                                disabled={savingNameUid === u.uid}
                                aria-label="Ismni saqlash"
                                className="inline-flex items-center gap-1 px-2 py-1 text-xs font-bold text-[#06130B] bg-[#22C55E] hover:bg-[#16A34A] rounded-lg disabled:opacity-60"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>{savingNameUid === u.uid ? '...' : 'Saqlash'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={handleCancelRename}
                                aria-label="Bekor qilish"
                                className="p-1 text-[#8E9694] hover:text-[#F9FAFB] hover:bg-[#1C2120] rounded-lg"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-1.5">
                              <span>{u.displayName}</span>
                              <button
                                type="button"
                                onClick={() => handleStartRename(u)}
                                aria-label={`${u.displayName} nomini o‘zgartirish`}
                                title="Nomini o‘zgartirish"
                                className="p-1 text-[#8E9694] hover:text-[#22C55E] hover:bg-[#1C2120] rounded transition-colors"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </td>
                        <td className="py-3 pr-4 text-xs font-mono-num text-[#F9FAFB]/90">
                          {loginLabel}
                        </td>
                        <td className="py-3 pr-4 text-xs text-[#8E9694] whitespace-nowrap">
                          {u.authMethod === 'password' ? 'Login / Parol' : 'Google'}
                        </td>
                        <td className="py-3 pr-4">
                          <select
                            aria-label={`${u.displayName} roli`}
                            value={u.role}
                            onChange={(e) =>
                              handleRoleSlotUpdate(u.uid, e.target.value as UserRole, u.operatorId)
                            }
                            className="px-2.5 py-1.5 text-xs border border-[#232927] rounded-lg bg-[#1C2120] text-[#F9FAFB]"
                          >
                            <option value="operator">Operator</option>
                            <option value="logist">Logist</option>
                            <option value="admin">Admin</option>
                          </select>
                        </td>
                        <td className="py-3 pr-4">
                          <select
                            aria-label={`${u.displayName} operator sloti`}
                            value={u.operatorId ?? 'op_1'}
                            disabled={u.role !== 'operator'}
                            onChange={(e) => handleRoleSlotUpdate(u.uid, u.role, e.target.value)}
                            className="px-2.5 py-1.5 text-xs border border-[#232927] rounded-lg bg-[#1C2120] text-[#F9FAFB] disabled:opacity-50"
                          >
                            {operatorSlots.map((op) => (
                              <option key={op.id} value={op.id}>
                                {op.slotNumber}. {op.name}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-3 text-right whitespace-nowrap">
                          {isSelf ? (
                            <span className="text-xs text-[#8E9694]">Joriy hisob</span>
                          ) : isConfirmingDelete ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleDelete(u.uid)}
                                disabled={deletingUid === u.uid}
                                className="px-2.5 py-1 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg disabled:opacity-60"
                              >
                                {deletingUid === u.uid ? 'O‘chirilmoqda...' : 'Tasdiqlash'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteUid(null)}
                                className="px-2 py-1 text-xs font-semibold text-[#8E9694] hover:text-[#F9FAFB] hover:bg-[#1C2120] rounded-lg"
                              >
                                Bekor
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingUid(null);
                                setConfirmDeleteUid(u.uid);
                              }}
                              aria-label={`${u.displayName} hisobini o‘chirish`}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-rose-300 hover:bg-rose-500/15 rounded-lg transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>O‘chirish</span>
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
