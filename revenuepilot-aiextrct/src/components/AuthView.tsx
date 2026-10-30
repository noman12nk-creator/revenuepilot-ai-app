import React, { useState } from 'react';
import { User } from 'firebase/auth';
import {
  ArrowRight,
  Briefcase,
  CheckCircle2,
  Eye,
  Lock,
  Mail,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import {
  formatAuthError,
  refreshEmailVerificationStatus,
  resendVerificationEmail,
  sendPasswordReset,
  signInWithEmail,
  signInWithGooglePopup,
  signOutUser,
  signUpWithEmail,
} from '../lib/firebase';

interface AuthViewProps {
  unverifiedUser: User | null;
  onVerificationConfirmed: () => void;
  onEnterDemoMode?: () => void;
  onOpenPricing?: () => void;
}

type AuthMode = 'signin' | 'signup' | 'reset';

export const AuthView: React.FC<AuthViewProps> = ({
  unverifiedUser,
  onVerificationConfirmed,
  onEnterDemoMode,
  onOpenPricing,
}) => {
  const [mode, setMode] = useState<AuthMode>('signin');
  const [ownerName, setOwnerName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const handleGoogleSignIn = async () => {
    setBusy(true);
    setErrorMessage(null);
    setInfoMessage(null);
    try {
      await signInWithGooglePopup();
    } catch (err) {
      setErrorMessage(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleEmailFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMessage(null);
    setInfoMessage(null);

    try {
      if (mode === 'reset') {
        if (!email.trim()) {
          setErrorMessage('Enter your account email to receive a reset link.');
          return;
        }
        await sendPasswordReset(email);
        setInfoMessage(
          'Password reset link sent. Check your inbox and return to sign in.'
        );
        setMode('signin');
        return;
      }

      if (mode === 'signup') {
        await signUpWithEmail(email, password, ownerName);
        setInfoMessage(
          'Account created. Check your inbox for the verification link to unlock your cloud workspace.'
        );
        return;
      }

      await signInWithEmail(email, password);
    } catch (err) {
      setErrorMessage(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleCheckVerification = async () => {
    setBusy(true);
    setErrorMessage(null);
    setInfoMessage(null);
    try {
      const verified = await refreshEmailVerificationStatus();
      if (verified) {
        onVerificationConfirmed();
      } else {
        setErrorMessage(
          'Your email is not marked verified yet. Click the verification link in your inbox, then press this button again.'
        );
      }
    } catch (err) {
      setErrorMessage(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleResendVerification = async () => {
    setBusy(true);
    setErrorMessage(null);
    setInfoMessage(null);
    try {
      await resendVerificationEmail();
      setInfoMessage(
        `Sent a fresh verification link to ${unverifiedUser?.email || 'your email'}.`
      );
    } catch (err) {
      setErrorMessage(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    setBusy(true);
    setErrorMessage(null);
    setInfoMessage(null);
    try {
      await signOutUser();
    } catch (err) {
      setErrorMessage(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col lg:flex-row">
      {/* Left Brand & Security Overview Column */}
      <aside className="lg:w-5/12 xl:w-1/2 bg-[#0B192C] text-white px-6 sm:px-12 py-10 lg:py-16 flex flex-col justify-between">
        <div>
          <div className="flex items-center gap-3">
            <span className="w-9 h-9 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <Briefcase className="w-4 h-4" />
            </span>
            <span className="font-display text-xl font-bold tracking-tight">
              RevenuePilot AI
            </span>
          </div>

          <h1 className="mt-10 lg:mt-16 font-display text-3xl sm:text-4xl font-bold tracking-tight text-white leading-tight text-balance">
            Recover missed quotes and repeat bookings across every device.
          </h1>
          <p className="mt-4 text-sm sm:text-base text-slate-300 max-w-lg leading-relaxed">
            Sign in to access your private business pipeline, live AI daily
            briefings, and multilingual customer follow-ups backed by Cloud
            Firestore.
          </p>

          <ul className="mt-8 space-y-4 text-sm text-slate-200 max-w-md">
            <li className="flex items-start gap-3">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span>
                Strict per-business isolation — only your verified account can
                read or update your leads.
              </span>
            </li>
            <li className="flex items-start gap-3">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span>
                Real-time Cloud Firestore sync across desktop, tablet, and
                mobile browsers.
              </span>
            </li>
            <li className="flex items-start gap-3">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span>
                Authenticated server-side AI follow-ups in 10 languages with
                zero exposed API keys.
              </span>
            </li>
          </ul>
        </div>

        <div className="mt-10 pt-6 border-t border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>Protected by Firebase Authentication &amp; Cloud Firestore</span>
          </div>
          <a
            href="/pricing"
            onClick={(e) => {
              if (
                onOpenPricing &&
                e.button === 0 &&
                !e.metaKey &&
                !e.ctrlKey &&
                !e.shiftKey &&
                !e.altKey
              ) {
                e.preventDefault();
                onOpenPricing();
              }
            }}
            className="text-slate-300 hover:text-white underline-offset-4 hover:underline transition-colors whitespace-nowrap"
          >
            Pricing
          </a>
        </div>
      </aside>

      {/* Right Authentication Form Column */}
      <main className="flex-1 flex items-center justify-center px-4 sm:px-8 py-10 lg:py-16">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-6 sm:p-8 shadow-xs">
          {unverifiedUser ? (
            <div className="space-y-5">
              <div className="w-10 h-10 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center">
                <Mail className="w-5 h-5" />
              </div>

              <div>
                <h2 className="font-display text-xl font-bold text-[#0B192C]">
                  Verify your email address
                </h2>
                <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                  We sent a verification link to{' '}
                  <span className="font-semibold text-slate-900">
                    {unverifiedUser.email}
                  </span>
                  . Production security rules require a verified email before
                  storing customer records in Cloud Firestore.
                </p>
              </div>

              {errorMessage && (
                <div
                  role="alert"
                  className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 leading-relaxed"
                >
                  {errorMessage}
                </div>
              )}

              {infoMessage && (
                <div
                  role="status"
                  className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 leading-relaxed"
                >
                  {infoMessage}
                </div>
              )}

              <div className="space-y-2.5 pt-1">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleCheckVerification}
                  className="w-full min-h-[42px] px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-medium rounded-lg transition-colors flex items-center justify-center gap-2"
                >
                  <RefreshCw
                    className={`w-4 h-4 ${busy ? 'animate-spin' : ''}`}
                  />
                  <span>I&apos;ve Verified My Email — Continue</span>
                </button>

                <button
                  type="button"
                  disabled={busy}
                  onClick={handleResendVerification}
                  className="w-full min-h-[40px] px-4 py-2 border border-slate-200 hover:bg-slate-50 disabled:opacity-60 text-slate-700 text-xs font-medium rounded-lg transition-colors"
                >
                  Resend Verification Email
                </button>

                <button
                  type="button"
                  disabled={busy}
                  onClick={handleSignOut}
                  className="w-full min-h-[38px] px-4 py-2 text-slate-500 hover:text-slate-900 text-xs font-medium rounded-lg transition-colors"
                >
                  Sign Out &amp; Use Another Account
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              <div>
                <h2 className="font-display text-2xl font-bold text-[#0B192C]">
                  {mode === 'signin'
                    ? 'Sign in to your workspace'
                    : mode === 'signup'
                    ? 'Create your business workspace'
                    : 'Reset your password'}
                </h2>
                <p className="mt-1 text-xs sm:text-sm text-slate-600">
                  {mode === 'signin'
                    ? 'Access your private leads and AI revenue recovery tools.'
                    : mode === 'signup'
                    ? 'Start with your own isolated Cloud Firestore workspace on the free tier.'
                    : 'Enter your email address to receive a password reset link.'}
                </p>
              </div>

              {mode !== 'reset' && (
                <div className="grid grid-cols-2 p-1 rounded-lg bg-slate-100 border border-slate-200/80">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('signin');
                      setErrorMessage(null);
                      setInfoMessage(null);
                    }}
                    className={`min-h-[36px] text-xs font-semibold rounded-md transition-colors ${
                      mode === 'signin'
                        ? 'bg-white text-[#0B192C] shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('signup');
                      setErrorMessage(null);
                      setInfoMessage(null);
                    }}
                    className={`min-h-[36px] text-xs font-semibold rounded-md transition-colors ${
                      mode === 'signup'
                        ? 'bg-white text-[#0B192C] shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Create Account
                  </button>
                </div>
              )}

              {errorMessage && (
                <div
                  role="alert"
                  className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 leading-relaxed"
                >
                  {errorMessage}
                </div>
              )}

              {infoMessage && (
                <div
                  role="status"
                  className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 leading-relaxed"
                >
                  {infoMessage}
                </div>
              )}

              {mode !== 'reset' && (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleGoogleSignIn}
                    className="w-full min-h-[42px] px-4 py-2.5 bg-white hover:bg-slate-50 border border-slate-300 disabled:opacity-60 text-slate-800 text-sm font-medium rounded-lg transition-colors flex items-center justify-center gap-2.5"
                  >
                    <svg
                      className="w-4 h-4 shrink-0"
                      viewBox="0 0 24 24"
                      aria-hidden="true"
                    >
                      <path
                        fill="#4285F4"
                        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.13-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                      />
                    </svg>
                    <span>Continue with Google</span>
                  </button>

                  <div className="relative flex items-center py-1">
                    <div className="grow border-t border-slate-200" />
                    <span className="shrink-0 mx-3 text-[11px] uppercase tracking-wider text-slate-400 font-medium">
                      or continue with email
                    </span>
                    <div className="grow border-t border-slate-200" />
                  </div>
                </>
              )}

              <form onSubmit={handleEmailFormSubmit} className="space-y-4">
                {mode === 'signup' && (
                  <div>
                    <label
                      htmlFor="auth-owner-name"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Your Name (Owner / Sender)
                    </label>
                    <input
                      id="auth-owner-name"
                      type="text"
                      value={ownerName}
                      onChange={(e) => setOwnerName(e.target.value)}
                      placeholder="Enter your full name"
                      className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>
                )}

                <div>
                  <label
                    htmlFor="auth-email"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Work Email
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@business.com"
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>

                {mode !== 'reset' && (
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label
                        htmlFor="auth-password"
                        className="block text-xs font-medium text-slate-700"
                      >
                        Password
                      </label>
                      {mode === 'signin' && (
                        <button
                          type="button"
                          onClick={() => {
                            setMode('reset');
                            setErrorMessage(null);
                            setInfoMessage(null);
                          }}
                          className="text-xs text-emerald-700 hover:text-emerald-800 font-medium"
                        >
                          Forgot password?
                        </button>
                      )}
                    </div>
                    <input
                      id="auth-password"
                      type="password"
                      required
                      minLength={6}
                      autoComplete={
                        mode === 'signup' ? 'new-password' : 'current-password'
                      }
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="At least 6 characters"
                      className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full min-h-[42px] px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-medium rounded-lg transition-colors flex items-center justify-center gap-2"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>
                    {busy
                      ? 'Please wait...'
                      : mode === 'signin'
                      ? 'Sign In with Email'
                      : mode === 'signup'
                      ? 'Create Business Account'
                      : 'Send Password Reset Link'}
                  </span>
                  {!busy && <ArrowRight className="w-4 h-4" />}
                </button>

                {mode === 'reset' && (
                  <button
                    type="button"
                    onClick={() => {
                      setMode('signin');
                      setErrorMessage(null);
                      setInfoMessage(null);
                    }}
                    className="w-full min-h-[38px] text-xs font-medium text-slate-600 hover:text-slate-900"
                  >
                    Back to Sign In
                  </button>
                )}
              </form>

              {mode !== 'reset' && (
                <div className="pt-5 border-t border-slate-200/80 text-center space-y-2.5">
                  {onEnterDemoMode && (
                    <>
                      <p className="text-xs text-slate-500">
                        Want to explore sample pipelines before signing in?
                      </p>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={onEnterDemoMode}
                        className="w-full min-h-[38px] px-4 py-2 border border-slate-200 hover:border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-medium rounded-lg transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap"
                      >
                        <Eye className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                        <span>Preview Interactive Demo Mode (Sample Data Only)</span>
                      </button>
                    </>
                  )}
                  <div className="pt-1 flex items-center justify-center gap-2 text-xs text-slate-500">
                    <span>Plans: Monthly $19 · Annual $190</span>
                    <span aria-hidden="true">·</span>
                    <a
                      href="/pricing"
                      onClick={(e) => {
                        if (
                          onOpenPricing &&
                          e.button === 0 &&
                          !e.metaKey &&
                          !e.ctrlKey &&
                          !e.shiftKey &&
                          !e.altKey
                        ) {
                          e.preventDefault();
                          onOpenPricing();
                        }
                      }}
                      className="font-medium text-emerald-700 hover:text-emerald-800 underline-offset-4 hover:underline whitespace-nowrap"
                    >
                      View Pricing
                    </a>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
};
