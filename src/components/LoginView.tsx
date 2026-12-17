import { useState, type FormEvent } from 'react';
import { api, ApiClientError } from '../api/client';
import type { AuthPayload } from '../types/api';

interface LoginModalProps {
  onAuthenticated: (auth: AuthPayload) => void;
  onClose: () => void;
}

interface GoogleTokenResponse {
  access_token?: string;
  error?: string;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            callback: (res: GoogleTokenResponse) => void;
          }) => { requestAccessToken: () => void };
        };
      };
    };
  }
}

const GOOGLE_CLIENT_ID = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined)?.trim() || '';

function loadGoogleIdentityScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (window.google?.accounts?.oauth2) {
      resolve();
      return;
    }
    const existing = document.querySelector<HTMLScriptElement>('script[data-google-gsi="true"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Failed to load Google Sign-In script')), {
        once: true,
      });
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.dataset.googleGsi = 'true';
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Failed to load Google Sign-In script'));
    document.head.appendChild(script);
  });
}

function GoogleLogoIcon() {
  return (
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 48 48" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}

export function LoginModal({ onAuthenticated, onClose }: LoginModalProps) {
  const [mode, setMode] = useState<'login' | 'bootstrap'>('login');
  const [googleChooserOpen, setGoogleChooserOpen] = useState(false);
  const [googleEmail, setGoogleEmail] = useState('pavanicheja12@gmail.com');
  const [googleName, setGoogleName] = useState('Pavani Cheja');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [bootstrapToken, setBootstrapToken] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleGoogleClick() {
    setError(null);
    if (!GOOGLE_CLIENT_ID) {
      setGoogleChooserOpen((open) => !open);
      return;
    }

    setGoogleLoading(true);
    try {
      await loadGoogleIdentityScript();
      const oauth2 = window.google?.accounts?.oauth2;
      if (!oauth2) {
        throw new Error('Google Identity Services client did not initialize.');
      }

      const tokenClient = oauth2.initTokenClient({
        client_id: GOOGLE_CLIENT_ID,
        scope: 'openid email profile',
        callback: async (tokenRes) => {
          if (tokenRes.error || !tokenRes.access_token) {
            setError('Google sign-in was cancelled or did not return a token.');
            setGoogleLoading(false);
            return;
          }
          try {
            const auth = await api.loginWithGoogle({ accessToken: tokenRes.access_token });
            onAuthenticated(auth);
            onClose();
          } catch (err) {
            setError(err instanceof ApiClientError ? err.message : 'Google authentication failed.');
          } finally {
            setGoogleLoading(false);
          }
        },
      });
      tokenClient.requestAccessToken();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to launch Google Sign-In.');
      setGoogleLoading(false);
    }
  }

  async function handlePreviewGoogleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setGoogleLoading(true);
    try {
      const auth = await api.loginWithGoogle({
        email: googleEmail,
        fullName: googleName,
      });
      onAuthenticated(auth);
      onClose();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Google sign-in failed.');
    } finally {
      setGoogleLoading(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const auth =
        mode === 'login'
          ? await api.login(email, password)
          : await api.bootstrapAdmin(bootstrapToken, { email, password, fullName });

      if (auth.user.role !== 'ROLE_ADMIN') {
        setError('Administrator privileges are required to access admin endpoints.');
        return;
      }
      onAuthenticated(auth);
      onClose();
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
      } else {
        setError('Authentication failed. Check your connection and try again.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
      <section className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-7 max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between mb-5">
          <div>
            <h2 className="text-lg font-semibold tracking-tight text-slate-900">
              Sign In to ApexCommerce
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Continue with Google or authenticate with your store administrator credentials.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-xs font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
          >
            Close
          </button>
        </div>

        <button
          type="button"
          onClick={handleGoogleClick}
          disabled={googleLoading || submitting}
          className="w-full flex items-center justify-center gap-3 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-60 transition-colors cursor-pointer"
        >
          <GoogleLogoIcon />
          <span>{googleLoading ? 'Connecting with Google...' : 'Continue with Google'}</span>
        </button>

        {googleChooserOpen && !GOOGLE_CLIENT_ID && (
          <form
            onSubmit={handlePreviewGoogleSubmit}
            className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-800">
                Choose Google Account (Preview Mode)
              </span>
              <button
                type="button"
                onClick={() => setGoogleChooserOpen(false)}
                className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                Hide
              </button>
            </div>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              Set <span className="font-mono">VITE_GOOGLE_CLIENT_ID</span> for live Google OAuth popup, or continue with a Google account below.
            </p>
            <div>
              <label htmlFor="google-email" className="block text-xs font-medium text-slate-700 mb-1">
                Google Email
              </label>
              <input
                id="google-email"
                type="email"
                required
                value={googleEmail}
                onChange={(e) => setGoogleEmail(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
              />
            </div>
            <div>
              <label htmlFor="google-name" className="block text-xs font-medium text-slate-700 mb-1">
                Display Name
              </label>
              <input
                id="google-name"
                type="text"
                required
                value={googleName}
                onChange={(e) => setGoogleName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
              />
            </div>
            <button
              type="submit"
              disabled={googleLoading}
              className="w-full rounded-lg bg-slate-900 text-white py-2 text-xs font-medium hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
            >
              {googleLoading ? 'Signing in...' : `Continue as ${googleEmail || 'Google User'}`}
            </button>
          </form>
        )}

        <div className="relative my-5 flex items-center">
          <div className="flex-1 border-t border-slate-200" />
          <span className="px-3 text-[11px] font-medium uppercase tracking-wider text-slate-400">
            or sign in with email
          </span>
          <div className="flex-1 border-t border-slate-200" />
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg mb-5">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`flex-1 py-2 px-3 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              mode === 'login'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Admin Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('bootstrap');
              setError(null);
            }}
            className={`flex-1 py-2 px-3 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              mode === 'bootstrap'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            First-Time Setup
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700 leading-relaxed"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'bootstrap' && (
            <>
              <div>
                <label htmlFor="bootstrap-token" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Bootstrap Token
                </label>
                <input
                  id="bootstrap-token"
                  type="password"
                  required
                  value={bootstrapToken}
                  onChange={(e) => setBootstrapToken(e.target.value)}
                  placeholder="Configured ADMIN_BOOTSTRAP_TOKEN"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                />
              </div>
              <div>
                <label htmlFor="full-name" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Full Name
                </label>
                <input
                  id="full-name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Store Administrator"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                />
              </div>
            </>
          )}

          <div>
            <label htmlFor="email" className="block text-xs font-medium text-slate-700 mb-1.5">
              Email Address
            </label>
            <input
              id="email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@company.com"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
            />
          </div>

          <div>
            <label htmlFor="password" className="block text-xs font-medium text-slate-700 mb-1.5">
              Password
            </label>
            <input
              id="password"
              type="password"
              required
              minLength={8}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 8 characters"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || googleLoading}
              className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-xs font-medium hover:bg-indigo-700 disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              {submitting
                ? 'Authenticating...'
                : mode === 'login'
                  ? 'Sign In'
                  : 'Create Admin Account'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
