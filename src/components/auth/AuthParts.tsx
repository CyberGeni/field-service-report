import React from 'react';
import { ArrowLeft, Eye, EyeOff } from 'lucide-react';

/** The plain white page every sign-in screen sits on, with room for the phone's edges */
export const AuthShell: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className = '' }) => (
  <div className="min-h-[100dvh] bg-white">
    <div
      className={`max-w-md mx-auto min-h-[100dvh] flex flex-col px-6 pt-[max(16px,env(safe-area-inset-top))] pb-[max(32px,env(safe-area-inset-bottom))] ${className}`}
    >
      {children}
    </div>
  </div>
);

export const AuthHeader: React.FC<{ title: string; detail: React.ReactNode; onBack?: () => void }> = ({ title, detail, onBack }) => (
  <>
    {onBack && (
      <button type="button" onClick={onBack} aria-label="Back" className="w-11 h-11 -ml-2.5 rounded-full text-ink flex items-center justify-center hover:bg-gray-100">
        <ArrowLeft size={24} aria-hidden="true" />
      </button>
    )}
    <div className="mt-6 flex flex-col gap-3">
      <h1 className="font-display text-[30px] leading-tight font-bold tracking-[-0.02em] text-ink">{title}</h1>
      <p className="text-[17px] leading-snug text-gray-600">{detail}</p>
    </div>
  </>
);

interface AuthFieldProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'className'> {
  label: string;
  icon: React.ElementType;
  error?: string;
  hint?: string;
  // Something beside the label, like "Forgot it?"
  aside?: React.ReactNode;
  // A password field gets a show/hide button
  reveal?: { shown: boolean; onToggle: () => void };
}

/** One field style across the app: label above, 52px tall, a clear focus ring, errors in words */
export const AuthField: React.FC<AuthFieldProps> = ({ label, icon: Icon, error, hint, aside, reveal, id, ...input }) => {
  const fieldId = id ?? `auth-${label.toLowerCase().replace(/\W+/g, '-')}`;
  return (
    <div className="flex flex-col gap-3">
      <span className="flex items-baseline justify-between">
        <label htmlFor={fieldId} className="text-sm font-semibold text-gray-700">
          {label}
        </label>
        {aside}
      </span>
      <span
        className={`h-[52px] rounded-control bg-white flex items-center gap-3 pl-3.5 ${reveal ? 'pr-1' : 'pr-3.5'} border transition-shadow focus-within:border-2 focus-within:ring-4 ${
          error ? 'border-red-400 focus-within:border-red-500 focus-within:ring-red-500/10' : 'border-gray-300 focus-within:border-blue-600 focus-within:ring-blue-600/10'
        }`}
      >
        <Icon size={20} className="shrink-0 text-gray-500" aria-hidden="true" />
        <input
          id={fieldId}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${fieldId}-error` : hint ? `${fieldId}-hint` : undefined}
          className="flex-1 min-w-0 bg-transparent text-base text-ink placeholder:text-gray-500 outline-none focus-visible:outline-none"
          type={reveal ? (reveal.shown ? 'text' : 'password') : input.type}
          {...input}
        />
        {reveal && (
          <button
            type="button"
            onClick={reveal.onToggle}
            aria-label={reveal.shown ? 'Hide password' : 'Show password'}
            className="w-11 h-11 shrink-0 rounded-full text-gray-500 flex items-center justify-center hover:text-gray-700"
          >
            {reveal.shown ? <EyeOff size={20} aria-hidden="true" /> : <Eye size={20} aria-hidden="true" />}
          </button>
        )}
      </span>
      {error ? (
        <p id={`${fieldId}-error`} className="-mt-1 text-sm text-red-700">
          {error}
        </p>
      ) : (
        hint && (
          <p id={`${fieldId}-hint`} className="-mt-1 text-sm text-gray-600">
            {hint}
          </p>
        )
      )}
    </div>
  );
};

/** A problem with the whole form, in words, sitting with the form */
export const AuthAlert: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <p role="alert" className="px-[18px] py-4 rounded-xl bg-red-50 text-sm leading-snug text-red-800">
    {children}
  </p>
);

export const AuthSubmit: React.FC<{ loading: boolean; children: React.ReactNode }> = ({ loading, children }) => (
  <button
    type="submit"
    disabled={loading}
    className="mt-1 h-14 rounded-2xl bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white text-[17px] font-semibold flex items-center justify-center"
  >
    {loading ? <span className="w-6 h-6 border-2 border-white border-t-transparent rounded-full animate-spin" aria-label="Working" /> : children}
  </button>
);

/** After an email has gone out: what happened, and the way back */
export const AuthSent: React.FC<{ title: string; children: React.ReactNode; action: string; onAction: () => void }> = ({ title, children, action, onAction }) => (
  <AuthShell className="justify-center">
    <div className="flex flex-col items-center text-center gap-4">
      <span className="w-[72px] h-[72px] rounded-[22px] bg-green-50 text-green-600 flex items-center justify-center" aria-hidden="true">
        <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="2" y="4" width="20" height="16" rx="2" />
          <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
        </svg>
      </span>
      <h1 className="font-display text-[28px] leading-tight font-bold tracking-[-0.02em] text-ink">{title}</h1>
      <p className="text-base leading-snug text-gray-600">{children}</p>
    </div>
    <button type="button" onClick={onAction} className="mt-10 h-14 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white text-[17px] font-semibold">
      {action}
    </button>
  </AuthShell>
);
