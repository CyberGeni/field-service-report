import posthog from 'posthog-js';

/**
 * Product analytics and crash reporting, both through PostHog.
 *
 * Nothing is sent unless VITE_POSTHOG_KEY is set, so local development and any
 * deployment without a key behave exactly as before.
 *
 * Privacy: people's names, notes, addresses and locations never leave the device
 * through here. Click autocapture and session recording are off, a signed-in user
 * is known only by their Supabase id, and every event below carries counts and
 * types, never free text.
 */
const key = import.meta.env.VITE_POSTHOG_KEY as string | undefined;
const host = (import.meta.env.VITE_POSTHOG_HOST as string | undefined) || 'https://us.i.posthog.com';

let enabled = false;

export const initAnalytics = () => {
  if (!key || enabled || typeof window === 'undefined') return;

  posthog.init(key, {
    api_host: host,
    defaults: '2026-05-30',
    person_profiles: 'identified_only',
    // Uncaught errors and unhandled promise rejections become $exception events
    capture_exceptions: true,
    // Tabs are state, not URLs: tab_viewed below stands in for page views
    capture_pageview: false,
    capture_pageleave: false,
    // Clicks and inputs can hold names and notes, so only the events below are sent
    autocapture: false,
    disable_session_recording: true,
    mask_all_text: true
  });

  posthog.register({ environment: import.meta.env.MODE });
  enabled = true;
};

/** The custom events the app sends. Properties are counts and types only. */
export type AnalyticsEvent =
  | 'signed_up'
  | 'signed_in'
  | 'signed_out'
  | 'profile_created'
  | 'tab_viewed'
  | 'timer_started'
  | 'timer_resumed'
  | 'timer_paused'
  | 'timer_stopped'
  | 'time_logged'
  | 'time_edited'
  | 'time_deleted'
  | 'report_copied'
  | 'person_added'
  | 'person_deleted'
  | 'visit_logged'
  | 'visit_deleted'
  | 'reminders_answered'
  | 'sync_failed';

export const track = (event: AnalyticsEvent, properties?: Record<string, unknown>) => {
  if (!enabled) return;
  try {
    posthog.capture(event, properties);
  } catch {
    // Analytics must never break the app
  }
};

/**
 * Report an error the app caught and recovered from, which autocapture never sees:
 * a screen's error boundary, a failed sync, a failed load.
 */
export const reportError = (error: unknown, context: string, properties?: Record<string, unknown>) => {
  if (!enabled) return;
  try {
    const err = error instanceof Error ? error : new Error(typeof error === 'string' ? error : JSON.stringify(error));
    posthog.captureException(err, { context, ...properties });
  } catch {
    // Analytics must never break the app
  }
};

/** Tie events to the signed-in account by its id alone: no email or name. */
export const identifyUser = (userId: string, properties?: Record<string, unknown>) => {
  if (!enabled) return;
  if (posthog.get_distinct_id() !== userId) posthog.identify(userId, properties);
  else if (properties) posthog.setPersonProperties(properties);
};

export const resetUser = () => {
  if (!enabled) return;
  posthog.reset();
};
