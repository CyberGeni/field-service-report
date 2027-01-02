// Sends trackah's reminders. pg_cron calls this every 15 minutes (see the migration
// 20261214150000_push_reminders.sql); each run works out, for every phone that has
// reminders on, what is due in that phone's own time zone and sends it once.
//
// What is sent, matching the Notifications page in the app:
//   fieldDay  at the phone's chosen time (8 am unless changed), for three hours: the
//             day's plan, plus anyone due a visit
//   visits    at the same time: return visits due today (folded into the field day one)
//   studies   the hour before a Bible study's usual time, or the morning list if no time
//   timer     a timer left running for the phone's chosen hours (six unless changed)
//   behind    Sunday 6–9 pm, only when the month is behind schedule
//   report    9 am–noon on the 1st to the 7th, until last month's report is sent
// Nothing is sent in the phone's quiet hours; a reminder held back by them goes out on a
// later run if its window is still open.

import { createClient } from 'npm:@supabase/supabase-js@2.45.4';
import webpush from 'npm:web-push@3.6.7';

type Activity = 'h2h' | 'cart' | 'phone' | 'volunteer' | 'school';

interface Prefs {
  enabled?: boolean;
  fieldDay?: boolean;
  timer?: boolean;
  visits?: boolean;
  studies?: boolean;
  behind?: boolean;
  report?: boolean;
  fieldDayTime?: string;
  timerHours?: number;
  quietStart?: string;
  quietEnd?: string;
}

interface Subscription {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string | null;
  auth: string | null;
  prefs: Prefs;
  timezone: string;
  timer_started_at: string | null;
}

interface FieldDay {
  day: number;
  type: Activity;
  potentialHours?: number;
}

type Override =
  | { date: string; kind: 'off' }
  | { date: string; kind: 'out'; type: Activity; potentialHours: number };

interface Person {
  id: string;
  name: string;
  status: 'return_visit' | 'study';
  preferred_days: number[] | null;
  preferred_time: string | null;
  next_visit_date: string | null;
  last_visit_date: string | null;
}

interface Payload {
  title: string;
  body: string;
  tag: string;
  url: string;
  actions?: { action: string; title: string }[];
  actionUrls?: Record<string, string>;
}

interface Pending {
  kind: string;
  period: string;
  payload: Payload;
}

const DEFAULTS: Required<Prefs> = {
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

const ACTIVITY_TITLE: Record<Activity, string> = {
  h2h: 'Field service',
  cart: 'Cart witnessing',
  phone: 'Telephone witnessing',
  volunteer: 'Volunteer work',
  school: 'School'
};

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

// ── Time in the phone's zone ───────────────────────────────────────────────
interface Local {
  date: string; // YYYY-MM-DD
  year: number;
  month: number; // 1-12
  day: number;
  weekday: number; // 0 = Sunday
  minutes: number; // since midnight
}

const WEEKDAY_INDEX: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

const localTime = (zone: string, at: Date): Local => {
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      weekday: 'short',
      hourCycle: 'h23'
    }).formatToParts(at);
  } catch {
    return localTime('UTC', at);
  }
  const get = (type: string) => parts.find(p => p.type === type)?.value ?? '0';
  const year = Number(get('year'));
  const month = Number(get('month'));
  const day = Number(get('day'));
  return {
    date: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
    year,
    month,
    day,
    weekday: WEEKDAY_INDEX[get('weekday')] ?? 0,
    minutes: (Number(get('hour')) % 24) * 60 + Number(get('minute'))
  };
};

const clock = (value: string | undefined, fallback: string) => {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value ?? '') ?? /^(\d{1,2}):(\d{2})$/.exec(fallback)!;
  return Number(match[1]) * 60 + Number(match[2]);
};

const inQuietHours = (prefs: Required<Prefs>, minutes: number) => {
  const start = clock(prefs.quietStart, DEFAULTS.quietStart);
  const end = clock(prefs.quietEnd, DEFAULTS.quietEnd);
  if (start === end) return false;
  return start < end ? minutes >= start && minutes < end : minutes >= start || minutes < end;
};

const formatClock = (minutes: number) => {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
};

const formatHours = (hours: number) => {
  const total = Math.round(hours * 60);
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m}m`;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
};

const listNames = (names: string[]) => {
  if (names.length <= 1) return names.join('');
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  if (names.length === 3) return `${names[0]}, ${names[1]} and ${names[2]}`;
  return `${names[0]}, ${names[1]} and ${names.length - 2} more`;
};

const shiftMonth = (year: number, month: number, by: number) => {
  const index = year * 12 + (month - 1) + by;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
};
const monthKey = (year: number, month: number) => `${year}-${String(month).padStart(2, '0')}`;

/** When a study usually happens, in minutes after midnight, from what the user typed. */
const studyTime = (text: string | null): { minutes: number; exact: boolean } | null => {
  if (!text) return null;
  const value = text.trim().toLowerCase();
  const exact = /(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?/.exec(value);
  if (exact) {
    let hour = Number(exact[1]);
    const minute = Number(exact[2] ?? 0);
    const half = exact[3];
    if (half === 'pm' && hour < 12) hour += 12;
    if (half === 'am' && hour === 12) hour = 0;
    // "at 5" with no am or pm means the afternoon: nobody studies at five in the morning
    if (!half && hour >= 1 && hour <= 7) hour += 12;
    if (hour < 24 && minute < 60) return { minutes: hour * 60 + minute, exact: true };
  }
  if (value.includes('morning')) return { minutes: 9 * 60, exact: false };
  if (value.includes('afternoon')) return { minutes: 14 * 60, exact: false };
  if (value.includes('evening') || value.includes('night')) return { minutes: 18 * 60, exact: false };
  return null;
};

/** Mirrors getVisitsDueOn in the app: promised today, or one of their usual days. */
const dueToday = (person: Person, local: Local) => {
  if (person.last_visit_date === local.date) return false;
  const next = person.next_visit_date;
  if (next && next > local.date) return false;
  if (next === local.date) return true;
  return (person.preferred_days ?? []).includes(local.weekday);
};

// ── Working out what is due for one phone ──────────────────────────────────
interface UserData {
  fieldDays: FieldDay[];
  overrides: Override[];
  monthPlan: { month: string; days: { date: string; hours: number }[] } | null;
  target: number;
  yearlyTarget: number;
  people: Person[];
  records: { date: string; hours: number; minutes: number; type?: string | null }[];
  submittedMonths: Set<string>;
  trackingStart: string | null;
}

// The month's target as the app works it out: its even share of what the service
// year (September to August) still needed when the month began, so a year run behind
// shows up in this month's pace rather than being left for later months.
const monthTarget = (data: UserData, year: number, month: number): number => {
  if (data.yearlyTarget <= 0) return data.target;
  const startYear = month >= 9 ? year : year - 1;
  const start = `${startYear}-09-01`;
  const monthStart = `${monthKey(year, month)}-01`;
  const loggedBefore = data.records
    .filter(r => r.date >= start && r.date < monthStart)
    .reduce((sum, r) => sum + (r.hours ?? 0) + (r.minutes ?? 0) / 60, 0);
  const monthsLeft = (startYear + 1 - year) * 12 + (9 - month);
  if (monthsLeft <= 0) return data.target;
  return Math.ceil((Math.max(0, data.yearlyTarget - loggedBefore) / monthsLeft) * 60 - 1e-6) / 60;
};

// Credits are hours on the report but say nothing about whether a field day was worked
const CREDIT_TYPES = new Set(['volunteer', 'school']);

// Whether a field day of the month, up to and including `throughDay`, went by with
// no field service logged on it. A day taken off is not a field day.
const missedFieldDay = (data: UserData, year: number, month: number, throughDay: number): boolean => {
  const worked = new Set(data.records.filter(r => !CREDIT_TYPES.has(r.type ?? '')).map(r => r.date));
  for (let day = 1; day <= throughDay; day++) {
    const date = `${monthKey(year, month)}-${String(day).padStart(2, '0')}`;
    const override = data.overrides.find(o => o.date === date);
    const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
    const isFieldDay = override ? override.kind !== 'off' : data.fieldDays.some(d => d.day === weekday);
    if (isFieldDay && !worked.has(date)) return true;
  }
  return false;
};

const remindersFor = (sub: Subscription, prefs: Required<Prefs>, data: UserData, now: Date): Pending[] => {
  const local = localTime(sub.timezone || 'UTC', now);
  const out: Pending[] = [];
  const thisMonth = monthKey(local.year, local.month);

  // The day's reminder, at the time the phone chose: the field day and who is due
  const morning = clock(prefs.fieldDayTime, DEFAULTS.fieldDayTime);
  if (local.minutes >= morning && local.minutes < morning + 3 * 60) {
    const override = data.overrides.find(o => o.date === local.date);
    const usual = data.fieldDays.find(d => d.day === local.weekday);
    const fieldDay =
      override?.kind === 'off'
        ? null
        : override?.kind === 'out'
          ? { type: override.type, hours: override.potentialHours }
          : usual
            ? { type: usual.type, hours: usual.potentialHours ?? 0 }
            : null;
    if (fieldDay && data.monthPlan?.month === thisMonth) {
      const planned = data.monthPlan.days.find(d => d.date === local.date);
      if (planned) fieldDay.hours = planned.hours;
    }

    const visits = prefs.visits ? data.people.filter(p => p.status === 'return_visit' && dueToday(p, local)) : [];
    // Studies with a set time get their own reminder an hour before; the rest join the morning list
    const untimedStudies = prefs.studies
      ? data.people.filter(p => p.status === 'study' && dueToday(p, local) && !studyTime(p.preferred_time)?.exact)
      : [];
    const due = [...visits, ...untimedStudies];
    const dueLine = due.length ? listNames(due.map(p => p.name)) : '';

    if (prefs.fieldDay && fieldDay) {
      const plan = fieldDay.hours > 0 ? `${formatHours(fieldDay.hours)} planned` : 'On your plan for today';
      out.push({
        kind: 'fieldDay',
        period: local.date,
        payload: {
          title: `${ACTIVITY_TITLE[fieldDay.type] ?? 'Field service'} today`,
          body: due.length ? `${plan}. Due a visit: ${dueLine}.` : `${plan}. Start the timer when you head out.`,
          tag: 'field-day',
          url: '/?tab=log',
          actions: [{ action: 'start', title: 'Open the timer' }],
          actionUrls: { start: '/?tab=log' }
        }
      });
    } else if (due.length) {
      out.push({
        kind: 'visits',
        period: local.date,
        payload: {
          title: due.length === 1 ? `${due[0].name} is due a visit today` : `${due.length} visits due today`,
          body: due.length === 1 ? 'Open trackah to see where and when.' : dueLine,
          tag: 'visits',
          url: '/?tab=students'
        }
      });
    }
  }

  // An hour before a study with a set time
  if (prefs.studies) {
    for (const person of data.people) {
      if (person.status !== 'study' || !dueToday(person, local)) continue;
      const time = studyTime(person.preferred_time);
      if (!time?.exact) continue;
      if (local.minutes >= time.minutes - 60 && local.minutes < time.minutes) {
        out.push({
          kind: 'study',
          period: `${local.date}:${person.id}`,
          payload: {
            title: `Bible study at ${formatClock(time.minutes)}`,
            body: `With ${person.name}.`,
            tag: `study-${person.id}`,
            url: `/?tab=students&person=${person.id}`
          }
        });
      }
    }
  }

  // A timer left running
  if (prefs.timer && sub.timer_started_at) {
    const started = new Date(sub.timer_started_at).getTime();
    const running = now.getTime() - started;
    const after = Math.min(24, Math.max(1, Math.round(Number(prefs.timerHours) || DEFAULTS.timerHours)));
    if (running >= after * 3600_000 && running < 24 * 3600_000) {
      out.push({
        kind: 'timer',
        period: sub.timer_started_at,
        payload: {
          title: 'Your timer is still running',
          body: `It’s been going for ${Math.floor(running / 3600_000)} hours. Stop it if you’re done for the day.`,
          tag: 'timer',
          url: '/?tab=log'
        }
      });
    }
  }

  // Sunday evening, when the month is behind
  const target = monthTarget(data, local.year, local.month);
  if (prefs.behind && target > 0 && local.weekday === 0 && local.minutes >= 18 * 60 && local.minutes < 21 * 60) {
    const daysInMonth = new Date(Date.UTC(local.year, local.month, 0)).getUTCDate();
    const logged = data.records
      .filter(r => r.date.startsWith(thisMonth))
      .reduce((sum, r) => sum + (r.hours ?? 0) + (r.minutes ?? 0) / 60, 0);
    const expected = (target * local.day) / daysInMonth;
    const deficit = expected - logged;
    // Only when a field day this month has gone by with nothing preached on it: with
    // every day so far worked, the days ahead are the ones the month is planned on,
    // and the app does not call that behind either
    if (deficit >= 0.5 && logged < target && missedFieldDay(data, local.year, local.month, local.day)) {
      const left = daysInMonth - local.day;
      out.push({
        kind: 'behind',
        period: local.date,
        payload: {
          title: `${formatHours(deficit)} behind for ${MONTHS[local.month - 1]}`,
          body: `${formatHours(logged)} of ${formatHours(target)} so far, with ${left} ${left === 1 ? 'day' : 'days'} to go.`,
          tag: 'behind',
          url: '/'
        }
      });
    }
  }

  // Last month's report, the first week of the month, until it is sent
  if (prefs.report && local.day <= 7 && local.minutes >= 9 * 60 && local.minutes < 12 * 60 && data.trackingStart) {
    const last = shiftMonth(local.year, local.month, -1);
    const key = monthKey(last.year, last.month);
    const owed =
      key >= data.trackingStart && !data.submittedMonths.has(key) && data.records.some(r => r.date.startsWith(key));
    if (owed) {
      out.push({
        kind: 'report',
        period: local.date,
        payload: {
          title: `Time to send your ${MONTHS[last.month - 1]} report`,
          body: 'It’s ready to copy in trackah.',
          tag: 'report',
          url: '/'
        }
      });
    }
  }

  return out;
};

// ── The run ────────────────────────────────────────────────────────────────
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async request => {
  const secret = Deno.env.get('CRON_SECRET');
  if (!secret || request.headers.get('x-cron-secret') !== secret) return json({ error: 'unauthorised' }, 401);

  webpush.setVapidDetails(
    Deno.env.get('VAPID_SUBJECT') ?? 'https://github.com/CyberGeni/field-service-report',
    Deno.env.get('VAPID_PUBLIC_KEY')!,
    Deno.env.get('VAPID_PRIVATE_KEY')!
  );

  const options = (await request.json().catch(() => ({}))) as {
    dryRun?: boolean;
    at?: string;
    // Checks the push library end to end against a stand-in endpoint; nothing is stored
    probe?: { endpoint: string; keys: { p256dh: string; auth: string } };
    test?: { subscriptionId: string };
  };

  if (options.probe) {
    try {
      const result = await webpush.sendNotification(options.probe, JSON.stringify({ title: 'trackah', body: 'Probe' }), { TTL: 60 });
      return json({ probe: 'sent', status: result.statusCode });
    } catch (err) {
      return json({ probe: 'failed', error: String((err as Error)?.message ?? err) }, 500);
    }
  }

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false }
  });

  // A test message to one phone, whatever the time and its quiet hours
  if (options.test) {
    const { data: sub } = await db.from('push_subscriptions').select('endpoint, p256dh, auth').eq('id', options.test.subscriptionId).maybeSingle();
    if (!sub?.p256dh || !sub.auth) return json({ test: 'no such phone' }, 404);
    try {
      const result = await webpush.sendNotification(
        { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
        JSON.stringify({
          title: 'Reminders are on',
          body: 'This is a test from trackah. Your field day, visit and report reminders will come here.',
          tag: 'test',
          url: '/'
        }),
        { TTL: 600, urgency: 'high' }
      );
      return json({ test: 'sent', status: result.statusCode });
    } catch (err) {
      return json({ test: 'failed', status: (err as { statusCode?: number }).statusCode, error: String((err as Error)?.message ?? err) }, 500);
    }
  }

  const now = options.at ? new Date(options.at) : new Date();

  const { data: subs, error } = await db
    .from('push_subscriptions')
    .select('id, user_id, endpoint, p256dh, auth, prefs, timezone, timer_started_at')
    .not('p256dh', 'is', null)
    .not('auth', 'is', null);
  if (error) return json({ error: error.message }, 500);

  const active = (subs as Subscription[]).filter(s => s.prefs?.enabled);
  const userIds = [...new Set(active.map(s => s.user_id))];
  const summary = { phones: active.length, sent: 0, skippedQuiet: 0, removed: 0, failed: 0, planned: [] as unknown[] };
  if (!userIds.length) return json(summary);

  // Records back to the start of the service year (for this month's share of it), and
  // at least two months (for last month's report) in any zone
  const twoMonthsBack = new Date(now.getTime() - 70 * 86400_000).toISOString().slice(0, 10);
  const yearBack = new Date(now.getTime() - 86400_000);
  const serviceYearStart = `${yearBack.getUTCMonth() >= 8 ? yearBack.getUTCFullYear() : yearBack.getUTCFullYear() - 1}-09-01`;
  const since = serviceYearStart < twoMonthsBack ? serviceYearStart : twoMonthsBack;
  const [settings, profiles, people, records, submissions, tracking] = await Promise.all([
    db.from('user_settings').select('user_id, field_service_days_config, field_service_days, day_overrides, month_plan, monthly_target, yearly_target').in('user_id', userIds),
    db.from('profiles').select('id, service_type').in('id', userIds),
    db.from('students').select('id, user_id, name, status, preferred_days, preferred_time, next_visit_date, last_visit_date').in('user_id', userIds),
    db.from('service_records').select('user_id, date, hours, minutes, type').in('user_id', userIds).gte('date', since),
    db.from('report_submissions').select('user_id, month').in('user_id', userIds),
    db.from('report_tracking').select('user_id, start_month').in('user_id', userIds)
  ]);
  for (const result of [settings, profiles, people, records, submissions, tracking]) {
    if (result.error) return json({ error: result.error.message }, 500);
  }

  const dataFor = (userId: string): UserData => {
    const s = settings.data!.find(row => row.user_id === userId);
    const profile = profiles.data!.find(row => row.id === userId);
    const config = Array.isArray(s?.field_service_days_config) ? (s!.field_service_days_config as FieldDay[]) : [];
    const legacy = Array.isArray(s?.field_service_days) ? (s!.field_service_days as number[]) : [];
    const fieldDays = config.length ? config : legacy.map(day => ({ day, type: 'h2h' as Activity }));
    const [target, yearlyTarget] =
      profile?.service_type === 'regular_pioneer'
        ? [50, 600]
        : profile?.service_type === 'auxiliary_pioneer'
          ? [30, 360]
          : [Number(s?.monthly_target ?? 0), Number(s?.yearly_target ?? 0)];
    return {
      fieldDays,
      overrides: Array.isArray(s?.day_overrides) ? (s!.day_overrides as Override[]) : [],
      monthPlan: s?.month_plan && Array.isArray(s.month_plan.days) ? s.month_plan : null,
      target,
      yearlyTarget,
      people: (people.data as (Person & { user_id: string })[]).filter(p => p.user_id === userId),
      records: records.data!.filter(r => r.user_id === userId),
      submittedMonths: new Set(submissions.data!.filter(r => r.user_id === userId).map(r => r.month as string)),
      trackingStart: tracking.data!.find(r => r.user_id === userId)?.start_month ?? null
    };
  };

  for (const sub of active) {
    const prefs = { ...DEFAULTS, ...sub.prefs };
    const local = localTime(sub.timezone || 'UTC', now);
    const due = remindersFor(sub, prefs, dataFor(sub.user_id), now);
    if (!due.length) continue;
    if (inQuietHours(prefs, local.minutes)) {
      summary.skippedQuiet += due.length;
      continue;
    }

    // Which of these have gone out already
    const { data: sentRows } = await db.from('push_sent').select('kind, period').eq('subscription_id', sub.id).in('kind', [...new Set(due.map(d => d.kind))]);
    const already = new Set((sentRows ?? []).map(r => `${r.kind}|${r.period}`));
    const toSend = due.filter(d => !already.has(`${d.kind}|${d.period}`));
    if (!toSend.length) continue;

    if (options.dryRun) {
      summary.planned.push({ subscription: sub.id, timezone: sub.timezone, local: local.date, reminders: toSend.map(d => d.payload) });
      continue;
    }

    for (const item of toSend) {
      // Claim it first, so two overlapping runs cannot both send it
      const { data: claimed } = await db
        .from('push_sent')
        .upsert({ subscription_id: sub.id, kind: item.kind, period: item.period }, { onConflict: 'subscription_id,kind,period', ignoreDuplicates: true })
        .select('kind');
      if (!claimed?.length) continue;
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh!, auth: sub.auth! } },
          JSON.stringify(item.payload),
          { TTL: 4 * 3600, urgency: item.kind === 'study' || item.kind === 'timer' ? 'high' : 'normal' }
        );
        summary.sent += 1;
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) {
          // The phone dropped the subscription: stop sending to it
          await db.from('push_subscriptions').delete().eq('id', sub.id);
          summary.removed += 1;
          break;
        }
        // Let a later run try again
        await db.from('push_sent').delete().match({ subscription_id: sub.id, kind: item.kind, period: item.period });
        summary.failed += 1;
        console.error('Push failed', status, (err as Error)?.message);
      }
    }
  }

  return json(summary);
});
