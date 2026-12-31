import React, { useState } from 'react';
import { KeyRound, Loader2, Lock, Mail, WifiOff } from 'lucide-react';
import {
  SUPABASE_TIMEOUT_MS,
  isElectronPos,
  withTimeout,
} from '../../lib/localPosStorage';
import {
  hasLocalCashierPin,
  isLocalOnlyMode,
  isNetworkLikeError,
  verifyLocalCashierPin,
} from '../../lib/offlinePOS';
import { supabase } from '../../lib/supabase';
import type { AdminLanguage } from '../../types/admin';

interface AdminLoginProps {
  lang: AdminLanguage;
  onToggleLang: (lang: AdminLanguage) => void;
  onLocalUnlock?: (email: string) => void;
}

const LOGIN_COPY = {
  title: { fr: 'Espace Administration', ar: 'لوحة إدارة غراسياس' },
  subtitle: {
    fr: 'Connectez-vous pour gérer les commandes et le menu.',
    ar: 'سجّل الدخول لإدارة الطلبات والقائمة والمخزون.',
  },
  emailLabel: { fr: 'Email', ar: 'البريد الإلكتروني' },
  emailPlaceholder: { fr: 'admin@gracias.dz', ar: 'admin@gracias.dz' },
  passwordLabel: { fr: 'Mot de passe', ar: 'كلمة المرور' },
  submit: { fr: 'Se connecter', ar: 'تسجيل الدخول' },
  submitting: { fr: 'Connexion...', ar: 'جاري تسجيل الدخول...' },
  invalidError: {
    fr: 'Email ou mot de passe incorrect.',
    ar: 'البريد الإلكتروني أو كلمة المرور غير صحيحة.',
  },
  networkError: {
    fr: 'Serveur inaccessible. Utilisez l’accès local ci-dessous.',
    ar: 'تعذر الاتصال بالسحابة. استخدم الدخول المحلي أدناه.',
  },
  configError: {
    fr: 'Supabase non configuré. Vérifiez .env.local.',
    ar: 'لم يتم إعداد Supabase. تحقق من ملف .env.local.',
  },
  localDivider: { fr: 'Accès caisse hors ligne', ar: 'الدخول المحلي للكاشير' },
  pinLabel: { fr: 'Code PIN local', ar: 'رمز PIN المحلي' },
  pinPlaceholder: { fr: '4 à 6 chiffres', ar: '4 إلى 6 أرقام' },
  pinUnlockBtn: {
    fr: 'Déverrouiller en mode local',
    ar: 'فتح الكاشير بالوضع المحلي',
  },
  pinInvalid: { fr: 'Code PIN incorrect.', ar: 'رمز PIN غير صحيح.' },
  continueLocalBtn: {
    fr: 'Continuer en mode local (POS)',
    ar: 'المتابعة بالوضع المحلي (الكاشير)',
  },
  backToMenu: { fr: '← Retour au menu client', ar: '← العودة لقائمة الزبائن' },
} as const;

export const AdminLogin: React.FC<AdminLoginProps> = ({
  lang,
  onToggleLang,
  onLocalUnlock,
}) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [pin, setPin] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pinError, setPinError] = useState<string | null>(null);

  const inElectron = isElectronPos();
  const pinConfigured = hasLocalCashierPin();
  const localOnly = isLocalOnlyMode();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || localOnly) {
      setErrorMsg(
        inElectron ? LOGIN_COPY.networkError[lang] : LOGIN_COPY.configError[lang]
      );
      return;
    }

    setIsLoading(true);
    setErrorMsg(null);

    try {
      const { error } = await withTimeout(
        supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        }),
        SUPABASE_TIMEOUT_MS,
        'Login timed out'
      );

      if (error) {
        setErrorMsg(
          isNetworkLikeError(error) && inElectron
            ? LOGIN_COPY.networkError[lang]
            : LOGIN_COPY.invalidError[lang]
        );
      }
    } catch (err) {
      setErrorMsg(
        isNetworkLikeError(err) && inElectron
          ? LOGIN_COPY.networkError[lang]
          : LOGIN_COPY.invalidError[lang]
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handlePinUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onLocalUnlock) return;
    setPinError(null);
    const valid = await verifyLocalCashierPin(pin);
    if (!valid) {
      setPinError(LOGIN_COPY.pinInvalid[lang]);
      return;
    }
    onLocalUnlock(email.trim() || 'caisse@local.gracias');
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F7F7F5] px-4 py-10 text-[#111111]">
      <div className="w-full max-w-md rounded-3xl border border-[#EBEBE8] bg-white p-6 shadow-[0_8px_30px_rgba(17,17,17,0.06)] sm:p-8">
        {/* Top Row: Circular Red Gracias Logo + Language Toggle */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <svg
              viewBox="0 0 64 64"
              className="h-10 w-10 shrink-0 rounded-full shadow-sm"
              role="img"
              aria-label="Gracias Logo"
            >
              <circle cx="32" cy="32" r="32" fill="#D92323" />
              <text
                x="32"
                y="36.5"
                textAnchor="middle"
                fill="#FFFFFF"
                fontFamily="Plus Jakarta Sans, system-ui, sans-serif"
                fontWeight="800"
                fontSize="13.5"
                letterSpacing="-0.4"
              >
                Gracias
              </text>
            </svg>
            <span className="font-display text-base font-extrabold tracking-tight text-[#111111]">
              Gracias POS
            </span>
          </div>

          <div className="flex items-center rounded-full border border-[#EBEBE8] bg-[#F7F7F5] p-0.5">
            <button
              type="button"
              onClick={() => onToggleLang('fr')}
              className={`rounded-full px-2.5 py-1 text-xs font-bold transition-colors ${
                lang === 'fr'
                  ? 'bg-[#111111] text-white'
                  : 'text-[#666663] hover:text-[#111111]'
              }`}
            >
              FR
            </button>
            <button
              type="button"
              onClick={() => onToggleLang('ar')}
              className={`rounded-full px-2.5 py-1 text-xs font-bold transition-colors ${
                lang === 'ar'
                  ? 'bg-[#111111] text-white'
                  : 'text-[#666663] hover:text-[#111111]'
              }`}
            >
              AR
            </button>
          </div>
        </div>

        <h1 className="mt-6 font-display text-2xl font-extrabold tracking-tight text-[#111111]">
          {LOGIN_COPY.title[lang]}
        </h1>
        <p className="mt-1.5 text-sm text-[#666663]">
          {LOGIN_COPY.subtitle[lang]}
        </p>

        {!localOnly && (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="admin-email"
                className="block text-xs font-bold uppercase tracking-wider text-[#111111]"
              >
                {LOGIN_COPY.emailLabel[lang]}
              </label>
              <div className="relative mt-1.5">
                <Mail className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-[#666663]" />
                <input
                  id="admin-email"
                  type="email"
                  required
                  dir="ltr"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={LOGIN_COPY.emailPlaceholder[lang]}
                  className="w-full rounded-xl border border-[#EBEBE8] bg-[#F7F7F5] py-2.5 ps-10 pe-3.5 text-sm text-[#111111] placeholder:text-[#666663] focus:border-[#111111] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="admin-password"
                className="block text-xs font-bold uppercase tracking-wider text-[#111111]"
              >
                {LOGIN_COPY.passwordLabel[lang]}
              </label>
              <div className="relative mt-1.5">
                <Lock className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-[#666663]" />
                <input
                  id="admin-password"
                  type="password"
                  required
                  dir="ltr"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-[#EBEBE8] bg-[#F7F7F5] py-2.5 ps-10 pe-3.5 text-sm text-[#111111] placeholder:text-[#666663] focus:border-[#111111] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            {errorMsg && (
              <div className="rounded-xl border border-[#D92323]/25 bg-[#D92323]/5 px-3.5 py-2.5 text-xs font-semibold text-[#D92323]">
                {errorMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={isLoading}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-[#111111] py-3 text-sm font-bold text-white transition-transform hover:bg-[#111111]/90 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isLoading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>{LOGIN_COPY.submitting[lang]}</span>
                </>
              ) : (
                <span>{LOGIN_COPY.submit[lang]}</span>
              )}
            </button>
          </form>
        )}

        {/* Electron Local-First Unlock (Cashier is NEVER locked out offline) */}
        {inElectron && onLocalUnlock && (
          <div className="mt-6 border-t border-[#EBEBE8] pt-5">
            <p className="mb-3 flex items-center justify-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#666663]">
              <WifiOff className="h-3.5 w-3.5" />
              <span>{LOGIN_COPY.localDivider[lang]}</span>
            </p>

            {pinConfigured ? (
              <form onSubmit={handlePinUnlock} className="space-y-3">
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-[#666663]" />
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={8}
                    dir="ltr"
                    value={pin}
                    onChange={(e) => {
                      setPin(e.target.value);
                      if (pinError) setPinError(null);
                    }}
                    placeholder={LOGIN_COPY.pinPlaceholder[lang]}
                    aria-label={LOGIN_COPY.pinLabel[lang]}
                    className="w-full rounded-xl border border-[#EBEBE8] bg-[#F7F7F5] py-2.5 ps-10 pe-3.5 text-sm font-bold tracking-widest text-[#111111] placeholder:tracking-normal placeholder:font-normal placeholder:text-[#666663] focus:border-[#111111] focus:bg-white focus:outline-none"
                  />
                </div>
                {pinError && (
                  <p className="text-xs font-semibold text-[#D92323]">
                    {pinError}
                  </p>
                )}
                <button
                  type="submit"
                  className="flex w-full items-center justify-center gap-2 rounded-full border border-[#111111] bg-white py-2.5 text-xs font-bold text-[#111111] transition-colors hover:bg-[#111111] hover:text-white"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  <span>{LOGIN_COPY.pinUnlockBtn[lang]}</span>
                </button>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => onLocalUnlock('caisse@local.gracias')}
                className="flex w-full items-center justify-center gap-2 rounded-full border border-[#EBEBE8] bg-[#F7F7F5] py-2.5 text-xs font-bold text-[#111111] transition-colors hover:border-[#111111] hover:bg-white"
              >
                <KeyRound className="h-3.5 w-3.5" />
                <span>{LOGIN_COPY.continueLocalBtn[lang]}</span>
              </button>
            )}
          </div>
        )}

        {!inElectron && (
          <div className="mt-6 border-t border-[#EBEBE8] pt-4 text-center">
            <a
              href="/"
              className="text-xs font-semibold text-[#666663] transition-colors hover:text-[#111111]"
            >
              {LOGIN_COPY.backToMenu[lang]}
            </a>
          </div>
        )}
      </div>
    </div>
  );
};
