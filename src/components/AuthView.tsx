import { useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  ShieldCheck,
  Truck,
  UserCheck,
} from 'lucide-react';
import type { DemoCredentialAccount, UserRole } from '../types/becall';

interface AuthViewProps {
  onGoogleLogin: () => Promise<void>;
  onPasswordLogin: (login: string, password: string) => Promise<void>;
  onEnterDemo: (role: UserRole, operatorId?: string) => void;
  onDemoPasswordLogin: (login: string, password: string) => Promise<void>;
  demoCredentials: DemoCredentialAccount[];
  authLoading: boolean;
  authError: string | null;
}

export function AuthView({
  onGoogleLogin,
  onPasswordLogin,
  onEnterDemo,
  onDemoPasswordLogin,
  demoCredentials,
  authLoading,
  authError,
}: AuthViewProps) {
  const [loginInput, setLoginInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [demoLoginInput, setDemoLoginInput] = useState('');
  const [demoPasswordInput, setDemoPasswordInput] = useState('');
  const [demoLoginError, setDemoLoginError] = useState<string | null>(null);
  const [demoLoginBusy, setDemoLoginBusy] = useState(false);

  const handlePasswordSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await onPasswordLogin(loginInput, passwordInput);
  };

  const handleDemoLoginSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setDemoLoginError(null);
    setDemoLoginBusy(true);
    try {
      await onDemoPasswordLogin(demoLoginInput, demoPasswordInput);
    } catch (err) {
      setDemoLoginError(err instanceof Error ? err.message : 'Demo login xatoligi');
    } finally {
      setDemoLoginBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0B0E0D] text-[#F9FAFB] flex flex-col justify-between px-4 py-8 sm:px-8 relative overflow-hidden">
      {/* Subtle Emerald Ambient Backdrop Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-40 left-1/2 -translate-x-1/2 w-[780px] h-[380px] rounded-full bg-[#22C55E]/10 blur-[120px]"
      />

      <header className="max-w-5xl w-full mx-auto flex items-center justify-between gap-4 relative z-10">
        <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
          <div className="w-8 h-8 rounded-xl bg-[#22C55E]/15 border border-[#22C55E]/35 flex items-center justify-center">
            <span className="text-sm font-extrabold text-[#22C55E]">B</span>
          </div>
          <span className="text-xl font-extrabold tracking-tight text-[#F9FAFB]">
            Becall CRM
          </span>
        </div>
        <div className="text-xs font-medium text-[#8E9694] whitespace-nowrap hidden sm:block">
          Nova line &amp; Universal Max · Haftalik kassa tizimi
        </div>
      </header>

      <main className="max-w-5xl w-full mx-auto my-auto py-8 grid lg:grid-cols-12 gap-6 items-stretch relative z-10">
        <section className="lg:col-span-7 bento-card-glow rounded-2xl p-6 sm:p-8 flex flex-col justify-between gap-6">
          <div className="space-y-3">
            <p className="text-xs font-semibold tracking-wide text-[#22C55E]">
              SOTUV VA LOGISTIKA BOSHQARUVI
            </p>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#F9FAFB] leading-tight">
              Buyurtmalar, haftalik kassa va 12% hisob-kitob bir joyda
            </h1>
            <p className="text-sm sm:text-base text-[#8E9694] leading-relaxed max-w-xl">
              Admin bergan login va parol orqali yoki Google hisobingiz bilan tizimga kiring.
              Har shanba soat 19:00 da Uspeshno zakaslardan 12% ulush hisoblanadi.
            </p>
          </div>

          <div className="grid sm:grid-cols-3 gap-4 py-4 border-y border-[#232927]">
            <div className="space-y-0.5">
              <div className="text-xs font-semibold text-[#8E9694]">Hisob-kitob vaqti</div>
              <div className="text-sm font-bold text-[#F9FAFB] font-mono-num">Shanba 19:00</div>
              <div className="text-xs text-[#8E9694]">Haftalik yopilish</div>
            </div>
            <div className="space-y-0.5">
              <div className="text-xs font-semibold text-[#8E9694]">Operator ulushi</div>
              <div className="text-sm font-bold text-[#22C55E] font-mono-num">12% Kassa</div>
              <div className="text-xs text-[#8E9694]">Faqat Uspeshno zakaslar</div>
            </div>
            <div className="space-y-0.5">
              <div className="text-xs font-semibold text-[#8E9694]">Jamoa tarkibi</div>
              <div className="text-sm font-bold text-[#F59E0B] font-mono-num">1 + 1 + 20</div>
              <div className="text-xs text-[#8E9694]">Admin, Logist, Ishchilar</div>
            </div>
          </div>

          <div className="space-y-4">
            {authError && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300 font-medium space-y-1"
              >
                <div>{authError}</div>
                {authError.includes('Email/Password') && (
                  <div className="text-rose-200/80">
                    Firebase Console → Authentication → Sign-in method bo‘limidan Email/Password ni yoqing.
                  </div>
                )}
              </div>
            )}

            <form onSubmit={handlePasswordSubmit} className="space-y-3">
              <div className="text-xs font-bold text-[#F9FAFB] flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-[#22C55E]" />
                <span>Login va parol bilan kirish (Admin bergan hisob)</span>
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="auth-login" className="block text-xs font-semibold text-[#8E9694] mb-1">
                    Login
                  </label>
                  <input
                    id="auth-login"
                    type="text"
                    value={loginInput}
                    onChange={(e) => setLoginInput(e.target.value)}
                    placeholder="masalan: sardor_1"
                    autoComplete="username"
                    required
                    className="w-full px-3.5 py-2.5 text-sm font-mono-num bg-[#1C2120] border border-[#232927] rounded-xl text-[#F9FAFB] placeholder-[#8E9694]/60 focus:outline-none focus:border-[#22C55E]/60 focus:ring-1 focus:ring-[#22C55E]/40"
                  />
                </div>
                <div>
                  <label htmlFor="auth-password" className="block text-xs font-semibold text-[#8E9694] mb-1">
                    Parol
                  </label>
                  <div className="relative">
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      value={passwordInput}
                      onChange={(e) => setPasswordInput(e.target.value)}
                      placeholder="••••••"
                      autoComplete="current-password"
                      required
                      className="w-full pl-3.5 pr-9 py-2.5 text-sm font-mono-num bg-[#1C2120] border border-[#232927] rounded-xl text-[#F9FAFB] placeholder-[#8E9694]/60 focus:outline-none focus:border-[#22C55E]/60 focus:ring-1 focus:ring-[#22C55E]/40"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Parolni yashirish' : 'Parolni ko‘rsatish'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8E9694] hover:text-[#F9FAFB]"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
                <button
                  type="submit"
                  disabled={authLoading}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#22C55E] hover:bg-[#16A34A] disabled:opacity-60 text-[#06130B] text-sm font-bold transition-colors whitespace-nowrap"
                >
                  <Lock className="w-4 h-4" />
                  <span>{authLoading ? 'Kirilmoqda...' : 'Login bilan kirish'}</span>
                </button>

                <span className="text-xs text-[#8E9694] text-center">yoki</span>

                <button
                  type="button"
                  onClick={onGoogleLogin}
                  disabled={authLoading}
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#1C2120] hover:bg-[#232927] border border-[#232927] disabled:opacity-60 text-[#F9FAFB] text-sm font-semibold transition-colors whitespace-nowrap"
                >
                  <span>Google bilan kirish</span>
                  <ArrowRight className="w-4 h-4 text-[#22C55E]" />
                </button>
              </div>
            </form>
          </div>
        </section>

        <aside className="lg:col-span-5 bento-card rounded-2xl p-6 sm:p-8 flex flex-col justify-between gap-5">
          <div className="space-y-1.5">
            <h2 className="text-lg font-bold text-[#F9FAFB]">Tezkor Demo Rejim</h2>
            <p className="text-sm text-[#8E9694] leading-relaxed">
              Ro‘yxatdan o‘tmasdan tizimni har bir rol nomidan sinab ko‘ring:
            </p>
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => onEnterDemo('operator', 'op_1')}
              className="w-full text-left p-3.5 rounded-xl bg-[#1C2120]/70 border border-[#232927] hover:border-[#22C55E]/50 hover:bg-[#1C2120] transition-colors flex items-start gap-3 group"
            >
              <div className="w-9 h-9 rounded-lg bg-[#22C55E]/15 border border-[#22C55E]/30 text-[#22C55E] flex items-center justify-center shrink-0">
                <UserCheck className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-bold text-[#F9FAFB] group-hover:text-[#4ADE80]">
                  Sotuv Operatori (Sardor Sobirov)
                </div>
                <div className="text-xs text-[#8E9694] mt-0.5">
                  Zakas qo‘shish, 12% haftalik daromad va Top-3 reyting
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onEnterDemo('logist')}
              className="w-full text-left p-3.5 rounded-xl bg-[#1C2120]/70 border border-[#232927] hover:border-sky-400/50 hover:bg-[#1C2120] transition-colors flex items-start gap-3 group"
            >
              <div className="w-9 h-9 rounded-lg bg-sky-500/15 border border-sky-500/30 text-sky-400 flex items-center justify-center shrink-0">
                <Truck className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-bold text-[#F9FAFB] group-hover:text-sky-300">
                  Logist bo‘limi
                </div>
                <div className="text-xs text-[#8E9694] mt-0.5">
                  Statuslarni yangilash va operatorga bildirishnoma yuborish
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onEnterDemo('admin')}
              className="w-full text-left p-3.5 rounded-xl bg-[#1C2120]/70 border border-[#232927] hover:border-[#F59E0B]/50 hover:bg-[#1C2120] transition-colors flex items-start gap-3 group"
            >
              <div className="w-9 h-9 rounded-lg bg-[#F59E0B]/15 border border-[#F59E0B]/30 text-[#F59E0B] flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-bold text-[#F9FAFB] group-hover:text-[#FBBF24]">
                  Admin boshqaruv paneli
                </div>
                <div className="text-xs text-[#8E9694] mt-0.5">
                  Kassa, shablonlar, reja va xodimlarga login/parol yaratish
                </div>
              </div>
            </button>
          </div>

          {demoCredentials.length > 0 && (
            <form
              onSubmit={handleDemoLoginSubmit}
              className="pt-4 border-t border-[#232927] space-y-2.5"
            >
              <div className="text-xs font-bold text-[#F9FAFB]">
                Demo login bilan kirish ({demoCredentials.length} ta hisob)
              </div>
              {demoLoginError && (
                <div role="alert" className="text-xs text-rose-300 font-medium">
                  {demoLoginError}
                </div>
              )}
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  aria-label="Demo login"
                  placeholder="Demo login"
                  value={demoLoginInput}
                  onChange={(e) => setDemoLoginInput(e.target.value)}
                  required
                  className="px-2.5 py-2 text-xs font-mono-num bg-[#1C2120] border border-[#232927] rounded-lg text-[#F9FAFB] placeholder-[#8E9694]/60 focus:outline-none focus:border-[#22C55E]/60"
                />
                <input
                  type="password"
                  aria-label="Demo parol"
                  placeholder="Parol"
                  value={demoPasswordInput}
                  onChange={(e) => setDemoPasswordInput(e.target.value)}
                  required
                  className="px-2.5 py-2 text-xs font-mono-num bg-[#1C2120] border border-[#232927] rounded-lg text-[#F9FAFB] placeholder-[#8E9694]/60 focus:outline-none focus:border-[#22C55E]/60"
                />
              </div>
              <button
                type="submit"
                disabled={demoLoginBusy}
                className="w-full py-2 text-xs font-semibold text-[#F9FAFB] bg-[#1C2120] hover:bg-[#232927] border border-[#232927] rounded-lg transition-colors"
              >
                {demoLoginBusy ? 'Tekshirilmoqda...' : 'Demo login bilan kirish'}
              </button>
            </form>
          )}

          <div className="pt-3 border-t border-[#232927] text-xs text-[#8E9694]">
            Demo rejimda ma’lumotlar brauzer xotirasida saqlanadi.
          </div>
        </aside>
      </main>

      <footer className="max-w-5xl w-full mx-auto text-xs text-[#8E9694] relative z-10">
        Becall Sotuv Nazorati · Shanba 19:00 haftalik sikl
      </footer>
    </div>
  );
}
