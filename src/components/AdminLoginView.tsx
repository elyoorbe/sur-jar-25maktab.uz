import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Database,
  Eye,
  EyeOff,
  GraduationCap,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { translate } from '../data/translations';
import {
  claimInitialAdmin,
  D1AuthStatus,
  loginWithD1,
  logoutFromD1,
  PortalUser,
} from '../services/d1Client';
import { BOOTSTRAPPED_ADMIN_EMAIL } from '../services/teachersService';
import { Lang } from '../types/school';

export function AdminLoginView({
  lang,
  open,
  user,
  isAdmin,
  hasTeacherAccess = false,
  authLoading,
  authStatus,
  teacherCount,
  classCount,
  onClose,
}: {
  lang: Lang;
  open: boolean;
  user: PortalUser | null;
  isAdmin: boolean;
  hasTeacherAccess?: boolean;
  authLoading: boolean;
  authStatus: D1AuthStatus | null;
  teacherCount: number;
  classCount: number;
  onClose: () => void;
}) {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [claimEmail, setClaimEmail] = useState(BOOTSTRAPPED_ADMIN_EMAIL);
  const [claimPassword, setClaimPassword] = useState('');
  const [claimConfirm, setClaimConfirm] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [shakeKey, setShakeKey] = useState(0);
  const [spotlight, setSpotlight] = useState({ x: 50, y: 50 });

  useEffect(() => {
    if (!open) return;
    document.body.classList.add('lock');
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.classList.remove('lock');
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  const triggerError = (msg: string) => {
    setErrorMsg(msg);
    setShakeKey((k) => k + 1);
  };

  const needsInitialClaim =
    Boolean(authStatus?.dbReady) &&
    authStatus?.adminClaimed === false &&
    authStatus?.passcodeEnvConfigured === false;

  const dbUnbound = Boolean(authStatus && !authStatus.dbReady);

  const handleClaimSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (claimPassword.length < 6) {
      triggerError(translate(lang, 'login.err.passlen'));
      return;
    }
    if (claimPassword !== claimConfirm) {
      triggerError(translate(lang, 'login.claim.mismatch'));
      return;
    }
    setSubmitting(true);
    setErrorMsg('');
    try {
      await claimInitialAdmin(claimPassword, claimEmail.trim());
    } catch (err) {
      triggerError(err instanceof Error ? err.message : 'Xatolik yuz berdi');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier.trim() || !password) {
      triggerError(translate(lang, 'login.err.empty'));
      return;
    }
    if (password.length < 6) {
      triggerError(translate(lang, 'login.err.passlen'));
      return;
    }

    setSubmitting(true);
    setErrorMsg('');
    try {
      await loginWithD1(identifier.trim(), password);
    } catch (err) {
      triggerError(err instanceof Error ? err.message : translate(lang, 'login.err.invalid'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="admin-login-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.3 }}
          onMouseMove={(e) => {
            const x = Math.round((e.clientX / window.innerWidth) * 100);
            const y = Math.round((e.clientY / window.innerHeight) * 100);
            setSpotlight({ x, y });
          }}
          className="fixed inset-0 z-[120] overflow-y-auto bg-[#060E1D] text-white"
          role="dialog"
          aria-modal="true"
          aria-label={translate(lang, 'adm.signin')}
        >
          {/* Interactive animated background */}
          <div
            className="pointer-events-none fixed inset-0 transition-opacity duration-500"
            style={{
              background: `
                radial-gradient(650px circle at ${spotlight.x}% ${spotlight.y}%, rgba(37,71,245,0.28), transparent 55%),
                radial-gradient(50% 60% at 15% 15%, rgba(255,198,46,0.16), transparent 60%),
                radial-gradient(50% 60% at 88% 85%, rgba(242,89,59,0.20), transparent 65%)
              `,
            }}
          />

          <motion.div
            aria-hidden="true"
            animate={{
              x: [0, 36, -18, 0],
              y: [0, -28, 20, 0],
              scale: [1, 1.12, 0.96, 1],
            }}
            transition={{ duration: 14, repeat: Infinity, ease: 'easeInOut' }}
            className="pointer-events-none fixed -top-24 -left-24 w-96 h-96 rounded-full bg-[#2547F5]/25 blur-3xl"
          />
          <motion.div
            aria-hidden="true"
            animate={{
              x: [0, -40, 24, 0],
              y: [0, 32, -22, 0],
              scale: [1, 0.92, 1.1, 1],
            }}
            transition={{ duration: 17, repeat: Infinity, ease: 'easeInOut' }}
            className="pointer-events-none fixed -bottom-24 -right-24 w-[28rem] h-[28rem] rounded-full bg-[#FFC62E]/15 blur-3xl"
          />

          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 opacity-[0.07]"
            style={{
              backgroundImage:
                'linear-gradient(to right, rgba(255,255,255,0.4) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.4) 1px, transparent 1px)',
              backgroundSize: '48px 48px',
            }}
          />

          {/* Top navigation bar */}
          <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-5 pt-[max(16px,env(safe-area-inset-top,0px))] flex items-center justify-between gap-2">
            <motion.button
              type="button"
              whileHover={{ x: -3 }}
              whileTap={{ scale: 0.97 }}
              onClick={onClose}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full border border-white/15 bg-white/5 hover:bg-white/10 text-xs sm:text-sm font-medium backdrop-blur-md transition shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{translate(lang, 'login.back')}</span>
            </motion.button>

            <div className="flex items-center gap-2 min-w-0">
              <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-[#2547F5] grid place-items-center shadow-lg shadow-[#2547F5]/40 shrink-0">
                <GraduationCap className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
              </span>
              <span className="font-bold tracking-tight text-base sm:text-lg truncate" style={{ fontFamily: 'var(--f-display)' }}>
                {translate(lang, 'brand.name')}
              </span>
            </div>
          </div>

          {/* Main split content */}
          <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-5 py-6 sm:py-8 lg:py-12 min-h-[calc(100dvh-76px)] grid lg:grid-cols-12 gap-8 lg:gap-12 items-center pb-[max(24px,env(safe-area-inset-bottom,0px))]">
            {/* Left animated showcase */}
            <motion.div
              initial={{ opacity: 0, y: 26 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
              className="lg:col-span-6 space-y-7 hidden md:block"
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.12, duration: 0.5 }}
                className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full border border-white/15 bg-white/5 backdrop-blur-md text-xs font-mono tracking-widest text-[#FFC62E]"
              >
                <span className="w-2 h-2 rounded-full bg-[#FFC62E] animate-pulse" />
                <span>{translate(lang, 'login.badge')}</span>
              </motion.div>

              <h1
                className="text-4xl xl:text-5xl font-extrabold leading-[1.06] tracking-tight text-white"
                style={{ fontFamily: 'var(--f-display)' }}
              >
                {translate(lang, 'login.hero.title')}
              </h1>

              <p className="text-base text-[#B5C3E3] max-w-lg leading-relaxed">
                {translate(lang, 'login.hero.desc')}
              </p>

              <div className="relative pt-4 pb-2 flex items-center gap-4">
                <div className="relative w-32 h-32 shrink-0 grid place-items-center">
                  <motion.div
                    animate={{ rotate: 360 }}
                    transition={{ duration: 16, repeat: Infinity, ease: 'linear' }}
                    className="absolute inset-0 rounded-full p-[3px]"
                    style={{
                      background:
                        'conic-gradient(from 0deg, #2547F5, #FFC62E, #F2593B, #0E9F78, #2547F5)',
                    }}
                  >
                    <div className="w-full h-full rounded-full bg-[#0A1730]" />
                  </motion.div>
                  <motion.div
                    animate={{ rotate: -360 }}
                    transition={{ duration: 28, repeat: Infinity, ease: 'linear' }}
                    className="absolute -inset-3 rounded-full border border-dashed border-white/25"
                  />
                  <span
                    className="relative z-10 text-4xl font-extrabold tracking-tighter bg-gradient-to-br from-white to-[#8EA2FF] bg-clip-text text-transparent"
                    style={{ fontFamily: 'var(--f-display)' }}
                  >
                    25
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-3 flex-1 max-w-xs">
                  <motion.div
                    animate={{ y: [0, -6, 0] }}
                    transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
                    className="p-3.5 rounded-2xl border border-white/15 bg-white/[0.06] backdrop-blur-md flex items-center gap-3"
                  >
                    <span className="w-10 h-10 rounded-xl bg-[#2547F5]/30 text-[#8EA2FF] grid place-items-center">
                      <Users className="w-5 h-5" />
                    </span>
                    <div>
                      <div className="font-bold text-lg leading-tight">{teacherCount}</div>
                      <div className="text-xs text-[#B5C3E3]">{translate(lang, 'nav.teachers')}</div>
                    </div>
                  </motion.div>

                  <motion.div
                    animate={{ y: [0, 6, 0] }}
                    transition={{ duration: 5.2, repeat: Infinity, ease: 'easeInOut', delay: 0.4 }}
                    className="p-3.5 rounded-2xl border border-white/15 bg-white/[0.06] backdrop-blur-md flex items-center gap-3"
                  >
                    <span className="w-10 h-10 rounded-xl bg-[#0E9F78]/30 text-[#34D3A6] grid place-items-center">
                      <Award className="w-5 h-5" />
                    </span>
                    <div>
                      <div className="font-bold text-lg leading-tight">{classCount}</div>
                      <div className="text-xs text-[#B5C3E3]">
                        {translate(lang, 'nav.classes')} & {translate(lang, 't.certificates')}
                      </div>
                    </div>
                  </motion.div>
                </div>
              </div>
            </motion.div>

            {/* Right Login / First-run Admin Claim Card */}
            <div className="lg:col-span-6 w-full max-w-md mx-auto">
              <motion.div
                key={shakeKey}
                initial={{ opacity: 0, y: 24, scale: 0.96 }}
                animate={{
                  opacity: 1,
                  y: 0,
                  scale: 1,
                  x: shakeKey > 0 ? [-8, 8, -6, 6, -3, 3, 0] : 0,
                }}
                transition={{
                  duration: shakeKey > 0 ? 0.42 : 0.55,
                  ease: [0.22, 1, 0.36, 1],
                }}
                className="relative rounded-[28px] p-[1px] bg-gradient-to-b from-white/25 via-white/10 to-white/5 shadow-[0_32px_90px_-20px_rgba(0,0,0,0.8)]"
              >
                <div className="relative rounded-[27px] bg-[#0D1A31]/92 backdrop-blur-2xl p-5 sm:p-8 overflow-hidden">
                  <motion.div
                    aria-hidden="true"
                    animate={{ x: ['-100%', '200%'] }}
                    transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut', repeatDelay: 1.5 }}
                    className="pointer-events-none absolute top-0 left-0 w-1/2 h-[2px] bg-gradient-to-r from-transparent via-[#FFC62E] to-transparent"
                  />

                  {authLoading ? (
                    <div className="py-16 flex flex-col items-center gap-4 text-center">
                      <motion.div
                        animate={{ rotate: 360 }}
                        transition={{ duration: 1.2, repeat: Infinity, ease: 'linear' }}
                        className="w-10 h-10 rounded-full border-2 border-white/20 border-t-[#FFC62E]"
                      />
                    </div>
                  ) : dbUnbound ? (
                    <div className="space-y-4 text-center py-4">
                      <div className="w-16 h-16 mx-auto rounded-2xl bg-[#FFC62E]/15 border border-[#FFC62E]/35 text-[#FFC62E] grid place-items-center">
                        <Database className="w-8 h-8" />
                      </div>
                      <h2 className="text-xl font-bold text-[#FFC62E]">Cloudflare D1</h2>
                      <p className="text-sm text-[#B5C3E3] leading-relaxed">
                        {translate(lang, 'login.db.unbound')}
                      </p>
                    </div>
                  ) : user && !isAdmin && !hasTeacherAccess ? (
                    <div className="space-y-4 text-center py-4">
                      <div className="w-16 h-16 mx-auto rounded-2xl bg-[#F2593B]/15 border border-[#F2593B]/35 text-[#FF7A5F] grid place-items-center">
                        <ShieldCheck className="w-8 h-8" />
                      </div>
                      <h2 className="text-xl font-bold text-[#FF7A5F]">
                        {translate(lang, 'adm.denied')}
                      </h2>
                      <p className="text-sm text-[#B5C3E3] font-mono">{user.email || user.username}</p>
                      <button
                        type="button"
                        onClick={() => void logoutFromD1()}
                        className="w-full py-3 px-4 rounded-2xl border border-white/15 bg-white/5 hover:bg-white/10 text-sm font-semibold inline-flex items-center justify-center gap-2 transition"
                      >
                        <LogOut className="w-4 h-4" />
                        <span>{translate(lang, 'adm.signout')}</span>
                      </button>
                    </div>
                  ) : needsInitialClaim ? (
                    <div className="space-y-5">
                      <div className="flex items-center gap-3.5">
                        <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#0E9F78] to-[#2547F5] grid place-items-center shadow-lg shrink-0">
                          <ShieldCheck className="w-6 h-6 text-white" />
                        </div>
                        <div>
                          <h2 className="text-xl font-extrabold tracking-tight" style={{ fontFamily: 'var(--f-display)' }}>
                            {translate(lang, 'login.claim.title')}
                          </h2>
                          <p className="text-xs text-[#9FB1D1] mt-0.5">
                            {translate(lang, 'brand.name')}
                          </p>
                        </div>
                      </div>

                      <p className="text-xs text-[#B5C3E3] leading-relaxed p-3 rounded-2xl bg-white/5 border border-white/10">
                        {translate(lang, 'login.claim.desc')}
                      </p>

                      {errorMsg && (
                        <div className="p-3.5 rounded-2xl bg-red-500/15 border border-red-400/35 text-xs text-red-200 leading-relaxed">
                          {errorMsg}
                        </div>
                      )}

                      <form onSubmit={(e) => void handleClaimSubmit(e)} className="space-y-4">
                        <div className="space-y-1.5">
                          <label htmlFor="claim-email" className="block text-xs font-semibold uppercase tracking-wider text-[#9FB1D1]">
                            {translate(lang, 'adm.admins.email')}
                          </label>
                          <div className="relative">
                            <Mail className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-[#9FB1D1]" />
                            <input
                              id="claim-email"
                              type="email"
                              value={claimEmail}
                              onChange={(e) => setClaimEmail(e.target.value)}
                              required
                              className="w-full pl-11 pr-4 py-3 rounded-2xl bg-[#060E1D]/80 border border-white/15 text-white text-sm focus:outline-none focus:border-[#FFC62E]"
                            />
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <label htmlFor="claim-pass" className="block text-xs font-semibold uppercase tracking-wider text-[#9FB1D1]">
                            {translate(lang, 'login.claim.pass')}
                          </label>
                          <div className="relative">
                            <Lock className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-[#9FB1D1]" />
                            <input
                              id="claim-pass"
                              type={showPass ? 'text' : 'password'}
                              autoComplete="new-password"
                              value={claimPassword}
                              onChange={(e) => setClaimPassword(e.target.value)}
                              minLength={6}
                              required
                              className="w-full pl-11 pr-12 py-3 rounded-2xl bg-[#060E1D]/80 border border-white/15 text-white text-sm focus:outline-none focus:border-[#FFC62E]"
                            />
                            <button
                              type="button"
                              onClick={() => setShowPass((s) => !s)}
                              aria-label="Toggle password visibility"
                              className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-[#9FB1D1] hover:text-white"
                            >
                              {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                            </button>
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <label htmlFor="claim-confirm" className="block text-xs font-semibold uppercase tracking-wider text-[#9FB1D1]">
                            {translate(lang, 'login.claim.confirm')}
                          </label>
                          <div className="relative">
                            <Lock className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-[#9FB1D1]" />
                            <input
                              id="claim-confirm"
                              type={showPass ? 'text' : 'password'}
                              autoComplete="new-password"
                              value={claimConfirm}
                              onChange={(e) => setClaimConfirm(e.target.value)}
                              minLength={6}
                              required
                              className="w-full pl-11 pr-4 py-3 rounded-2xl bg-[#060E1D]/80 border border-white/15 text-white text-sm focus:outline-none focus:border-[#FFC62E]"
                            />
                          </div>
                        </div>

                        <button
                          type="submit"
                          disabled={submitting}
                          className="w-full py-3.5 px-5 rounded-2xl bg-gradient-to-r from-[#0E9F78] to-[#2547F5] text-white font-bold text-sm shadow-lg flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                        >
                          {submitting ? (
                            <RefreshCw className="w-4 h-4 animate-spin" />
                          ) : (
                            <>
                              <span>{translate(lang, 'login.claim.btn')}</span>
                              <ArrowRight className="w-4 h-4" />
                            </>
                          )}
                        </button>
                      </form>
                    </div>
                  ) : (
                    /* Standard D1 Sign-In Form (Admins & 102 Teachers) */
                    <div className="space-y-6">
                      <div className="flex items-center gap-3.5">
                        <motion.div
                          animate={{ rotate: [0, -6, 6, 0] }}
                          transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut' }}
                          className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#2547F5] to-[#6F4BFF] grid place-items-center shadow-lg shadow-[#2547F5]/35 shrink-0"
                        >
                          <KeyRound className="w-6 h-6 text-white" />
                        </motion.div>
                        <div>
                          <h2
                            className="text-2xl font-extrabold tracking-tight"
                            style={{ fontFamily: 'var(--f-display)' }}
                          >
                            {translate(lang, 'adm.signin')}
                          </h2>
                          <p className="text-xs text-[#9FB1D1] flex items-center gap-1 mt-0.5">
                            <Sparkles className="w-3.5 h-3.5 text-[#FFC62E]" />
                            <span>{translate(lang, 'brand.name')}</span>
                          </p>
                        </div>
                      </div>

                      <p className="text-xs text-[#B5C3E3] leading-relaxed p-3 rounded-2xl bg-white/5 border border-white/10">
                        {translate(lang, 'login.d1.hint')}
                      </p>

                      <AnimatePresence mode="wait">
                        {errorMsg && (
                          <motion.div
                            key="err-box"
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            exit={{ opacity: 0, height: 0 }}
                            className="p-3.5 rounded-2xl bg-red-500/15 border border-red-400/35 text-xs text-red-200 leading-relaxed"
                          >
                            {errorMsg}
                          </motion.div>
                        )}
                      </AnimatePresence>

                      <form onSubmit={(e) => void handleLoginSubmit(e)} className="space-y-4">
                        <div className="space-y-1.5">
                          <label
                            htmlFor="login-email"
                            className="block text-xs font-semibold uppercase tracking-wider text-[#9FB1D1]"
                          >
                            {translate(lang, 'login.email')}
                          </label>
                          <div className="relative group">
                            <Mail className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-[#9FB1D1] group-focus-within:text-[#FFC62E] transition-colors" />
                            <input
                              id="login-email"
                              type="text"
                              autoComplete="username"
                              value={identifier}
                              onChange={(e) => setIdentifier(e.target.value)}
                              placeholder={translate(lang, 'login.email.ph')}
                              className="w-full pl-11 pr-4 py-3.5 rounded-2xl bg-[#060E1D]/80 border border-white/15 text-white placeholder:text-white/35 text-sm focus:outline-none focus:border-[#FFC62E] focus:ring-4 focus:ring-[#FFC62E]/15 transition-all"
                            />
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <label
                            htmlFor="login-pass"
                            className="block text-xs font-semibold uppercase tracking-wider text-[#9FB1D1]"
                          >
                            {translate(lang, 'login.pass')}
                          </label>
                          <div className="relative group">
                            <Lock className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-[#9FB1D1] group-focus-within:text-[#FFC62E] transition-colors" />
                            <input
                              id="login-pass"
                              type={showPass ? 'text' : 'password'}
                              autoComplete="current-password"
                              value={password}
                              onChange={(e) => setPassword(e.target.value)}
                              placeholder={translate(lang, 'login.pass.ph')}
                              className="w-full pl-11 pr-12 py-3.5 rounded-2xl bg-[#060E1D]/80 border border-white/15 text-white placeholder:text-white/35 text-sm focus:outline-none focus:border-[#FFC62E] focus:ring-4 focus:ring-[#FFC62E]/15 transition-all"
                            />
                            <button
                              type="button"
                              onClick={() => setShowPass((s) => !s)}
                              aria-label="Toggle password visibility"
                              className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-[#9FB1D1] hover:text-white hover:bg-white/10 transition"
                            >
                              {showPass ? (
                                <EyeOff className="w-4 h-4" />
                              ) : (
                                <Eye className="w-4 h-4" />
                              )}
                            </button>
                          </div>
                        </div>

                        <motion.button
                          type="submit"
                          disabled={submitting}
                          whileHover={{ scale: 1.015, y: -1 }}
                          whileTap={{ scale: 0.985 }}
                          className="relative w-full py-3.5 px-5 rounded-2xl bg-gradient-to-r from-[#2547F5] via-[#4C6BFF] to-[#2547F5] text-white font-bold text-sm shadow-lg shadow-[#2547F5]/35 flex items-center justify-center gap-2 overflow-hidden disabled:opacity-60 transition cursor-pointer"
                        >
                          <motion.span
                            aria-hidden="true"
                            animate={{ x: ['-120%', '220%'] }}
                            transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut', repeatDelay: 1.2 }}
                            className="pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/25 to-transparent skew-x-[-20deg]"
                          />
                          {submitting ? (
                            <RefreshCw className="w-4 h-4 animate-spin" />
                          ) : (
                            <>
                              <span>{translate(lang, 'login.submit.in')}</span>
                              <ArrowRight className="w-4 h-4" />
                            </>
                          )}
                        </motion.button>
                      </form>
                    </div>
                  )}
                </div>
              </motion.div>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
