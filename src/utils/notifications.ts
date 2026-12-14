import { supabase } from '../lib/supabase';

/**
 * Reminder preferences, kept on this phone. Each phone asks for permission on its
 * own, so what is switched on is a per-device choice; a copy goes to the server with
 * the push subscription so it knows what to send.
 */
export interface NotifyPrefs {
  enabled: boolean;
  fieldDay: boolean;
  timer: boolean;
  visits: boolean;
  studies: boolean;
  behind: boolean;
  report: boolean;
  // "HH:MM", local time: when the field day reminder (and the morning visits list) comes
  fieldDayTime: string;
  // How long the timer runs before the "still running" reminder, in whole hours
  timerHours: number;
  // "HH:MM", local time; nothing is sent between the two
  quietStart: string;
  quietEnd: string;
}

export const DEFAULT_NOTIFY_PREFS: NotifyPrefs = {
  enabled: false,
  fieldDay: true,
  timer: true,
  visits: true,
  studies: true,
  behind: false,
  report: true,
  fieldDayTime: '08:00',
  timerHours: 6,
  quietStart: '21:00',
  quietEnd: '07:00'
};

const PREFS_KEY = 'trackah-notify-prefs';
// Set once the opt-in sheet has been answered either way, so it is shown only once.
// Users from before the update have no key, so they see it the first time they open
// the app after it.
export const ASKED_KEY = 'trackah-notify-asked';

const read = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const write = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Private mode or storage full: the choice lasts for this visit only
  }
};

export const loadNotifyPrefs = (): NotifyPrefs => {
  const raw = read(PREFS_KEY);
  if (!raw) return DEFAULT_NOTIFY_PREFS;
  try {
    return { ...DEFAULT_NOTIFY_PREFS, ...(JSON.parse(raw) as Partial<NotifyPrefs>) };
  } catch {
    return DEFAULT_NOTIFY_PREFS;
  }
};

export const saveNotifyPrefs = (prefs: NotifyPrefs) => {
  write(PREFS_KEY, JSON.stringify(prefs));
  window.dispatchEvent(new CustomEvent('trackah-notify-prefs'));
  // Keep the server's copy in step; harmless when there is no subscription yet
  void syncSubscriptionPrefs(prefs);
};

export const hasBeenAsked = () => read(ASKED_KEY) !== null;
export const markAsked = () => write(ASKED_KEY, new Date().toISOString());

export type NotifySupport = 'supported' | 'unsupported' | 'install-first';

const isIos = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isStandalone = () =>
  window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

/** Whether this browser can show reminders. iPhones only can once the app is on the home screen. */
export const notifySupport = (): NotifySupport => {
  if (typeof window === 'undefined' || !('Notification' in window) || !('serviceWorker' in navigator)) {
    return isIos() && !isStandalone() ? 'install-first' : 'unsupported';
  }
  return 'supported';
};

export const permissionState = (): NotificationPermission | 'unsupported' =>
  typeof Notification === 'undefined' ? 'unsupported' : Notification.permission;

// The public half of the key the reminder sender signs with. It is public by design:
// the push service uses it to check that pushes come from trackah's server.
const VAPID_KEY =
  (import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined) ||
  'BPZGN1oyDz_FqwldhJoanf90FTzhF7qhPMRHBiU-4R19vYC9u9zOoDYJpcvo4642iJ1M6s8E8oSrNJ-y_ru8SUg';

const urlBase64ToUint8Array = (base64: string) => {
  const padded = (base64 + '='.repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(padded);
  return Uint8Array.from(raw, char => char.charCodeAt(0));
};

const timezone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return 'UTC';
  }
};

/** Store this phone's push subscription with its preferences, so the server can send reminders. */
const saveSubscription = async (subscription: PushSubscription, prefs: NotifyPrefs) => {
  const json = subscription.toJSON();
  // Through a function rather than an upsert: a phone that changes hands keeps its push
  // endpoint, and the row has to move to whoever is signed in now
  const { error } = await supabase.rpc('save_push_subscription', {
    p_endpoint: subscription.endpoint,
    p_p256dh: json.keys?.p256dh ?? null,
    p_auth: json.keys?.auth ?? null,
    p_prefs: prefs,
    p_timezone: timezone()
  });
  if (error) throw error;
};

const currentSubscription = async () => {
  if (!('serviceWorker' in navigator)) return null;
  const registration = await navigator.serviceWorker.getRegistration();
  return (await registration?.pushManager?.getSubscription()) ?? null;
};

const syncSubscriptionPrefs = async (prefs: NotifyPrefs) => {
  try {
    const subscription = await currentSubscription();
    if (subscription) await saveSubscription(subscription, prefs);
  } catch (err) {
    console.warn('Could not update reminder settings on the server:', err);
  }
};

const subscribe = async (prefs: NotifyPrefs) => {
  // `ready` never settles where the service worker did not register (a development
  // build, some private windows), so give up rather than wait forever
  const registration = await Promise.race([
    navigator.serviceWorker.ready,
    new Promise<never>((_, reject) => window.setTimeout(() => reject(new Error('No service worker')), 10000))
  ]);
  const subscription =
    (await registration.pushManager.getSubscription()) ??
    (await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(VAPID_KEY) }));
  await saveSubscription(subscription, prefs);
};

/**
 * On each open, make sure a phone with reminders on is subscribed, and that the server
 * has its current settings and time zone. Phones that turned reminders on before the
 * server could send them get subscribed here, without being asked again.
 */
export const ensurePushSubscription = async () => {
  const prefs = loadNotifyPrefs();
  if (!prefs.enabled || notifySupport() !== 'supported' || Notification.permission !== 'granted') return;
  try {
    await subscribe(prefs);
  } catch (err) {
    console.warn('Could not refresh the push subscription:', err);
  }
};

/**
 * Tell the server when the timer on this phone started, or that it stopped (null), so
 * it can remind about a timer left running. Nothing to do on a phone without reminders.
 */
export const reportTimer = async (startedAt: number | null) => {
  try {
    const subscription = await currentSubscription();
    if (!subscription) return;
    await supabase
      .from('push_subscriptions')
      .update({ timer_started_at: startedAt === null ? null : new Date(startedAt).toISOString() })
      .eq('endpoint', subscription.endpoint);
  } catch (err) {
    console.warn('Could not update the timer on the server:', err);
  }
};

export type TurnOnResult = 'on' | 'denied' | 'unsupported' | 'install-first';

/**
 * Ask for permission and, where the server is set up for it, subscribe this phone to
 * push. Permission granted is enough to count as on: the subscription is a best effort
 * that can be retried later without asking again.
 */
export const turnOnNotifications = async (): Promise<TurnOnResult> => {
  const support = notifySupport();
  if (support !== 'supported') return support;

  const permission = Notification.permission === 'default' ? await Notification.requestPermission() : Notification.permission;
  if (permission !== 'granted') return 'denied';

  const prefs = { ...loadNotifyPrefs(), enabled: true };
  write(PREFS_KEY, JSON.stringify(prefs));
  window.dispatchEvent(new CustomEvent('trackah-notify-prefs'));

  // Permission is what counts as on; the subscription follows in the background and is
  // retried each time the app opens if it does not take now
  subscribe(prefs).catch(err => console.warn('Push subscription failed; reminders stay on for when it works:', err));
  return 'on';
};

/** Stop all reminders on this phone: the preference goes off and the subscription is dropped. */
export const turnOffNotifications = async () => {
  saveNotifyPrefs({ ...loadNotifyPrefs(), enabled: false });
  try {
    const subscription = await currentSubscription();
    if (subscription) {
      await supabase.from('push_subscriptions').delete().eq('endpoint', subscription.endpoint);
      await subscription.unsubscribe();
    }
  } catch (err) {
    console.warn('Could not remove the push subscription:', err);
  }
};

/** "9:00 pm" from "21:00" */
export const formatClock = (value: string) => {
  const [h, m] = value.split(':').map(Number);
  const hour = ((h + 11) % 12) + 1;
  return `${hour}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
};
