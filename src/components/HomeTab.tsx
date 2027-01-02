import React, { useState } from 'react';
import { ArrowRight, CalendarOff, ChevronRight, Info, UserRound } from 'lucide-react';
import { ServiceRecord, Settings, Profile, PreachingActivity, TimerState, FieldServicePlanDay } from '../types';
import { calculateMonthlyStats, calculateYearlyStats, generateFieldServicePlan } from '../utils/calculations';
import { getCurrentMonth, getMonthName, formatHoursMinutesTight, formatPlannedHours, roundPlannedHours, getDateString, getCurrentServiceYearBounds, getTimerDisplay } from '../utils/dateUtils';
import { getActivityLabel } from '../utils/activityTypes';
import { getFieldDayOn, getDayOverride } from '../utils/fieldDays';
import { parseLocalDate } from '../utils/people';
import { usePlanClock } from '../hooks/usePlanClock';
import VisitTodayCard from './people/VisitTodayCard';
import DayPlanSheet from './DayPlanSheet';
import { PageHeader } from './ui/Card';

interface HomeTabProps {
  records: ServiceRecord[];
  settings: Settings;
  profile?: Profile | null;
  timerState?: TimerState;
  onOpenPerson?: (personId: string) => void;
  onUpdateSettings: (settings: Partial<Settings>) => Promise<void> | void;
  onOpenSettings?: () => void;
  onOpenCalendar?: () => void;
  // Starts the timer for today's kind of service and goes to it
  onStartToday?: (type: PreachingActivity) => void;
  onOpenLog?: () => void;
}

// How many planned days the card lists before pointing to the calendar
const PLAN_ROWS = 4;

const greeting = () => {
  const hour = new Date().getHours();
  return hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
};

/** Where the bar's tick goes: the share of the service year gone by today */
const serviceYearElapsed = (): number => {
  const { start, endExclusive } = getCurrentServiceYearBounds();
  const from = parseLocalDate(start).getTime();
  const to = parseLocalDate(endExclusive).getTime();
  return Math.min(1, Math.max(0, (Date.now() - from) / (to - from)));
};

const shortDate = (date: string) => parseLocalDate(date).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' });

/** A done-so-far bar with a tick where it should be by now, so behind or ahead reads at a glance */
const PaceBar: React.FC<{ done: number; pace: number; height: number; track: string }> = ({ done, pace, height, track }) => (
  <div className="relative rounded-full" style={{ height, background: track }} aria-hidden="true">
    <span className="absolute inset-y-0 left-0 rounded-full bg-blue-600 transition-[width] duration-700 ease-out" style={{ width: `${Math.min(100, done * 100)}%` }} />
    {pace > 0 && pace < 1 && (
      <span className="absolute w-0.5 rounded-sm bg-ink" style={{ left: `${pace * 100}%`, top: -4, height: height + 8 }} />
    )}
  </div>
);

const HomeTab: React.FC<HomeTabProps> = ({
  records,
  settings,
  profile,
  timerState,
  onOpenPerson,
  onUpdateSettings,
  onOpenSettings,
  onOpenCalendar,
  onStartToday,
  onOpenLog
}) => {
  // A planned day being changed - most often taken off for something that came up
  const [planningDate, setPlanningDate] = useState<string | null>(null);
  // Everything below is rebuilt from "now" on each render; this just makes sure a
  // render happens when the evening cutoff or midnight changes what "now" plans
  usePlanClock();

  const currentMonth = getCurrentMonth();
  const monthWord = getMonthName(currentMonth).split(' ')[0];
  const today = getDateString(new Date());
  const monthly = calculateMonthlyStats(records, settings, currentMonth, profile);
  const yearly = calculateYearlyStats(records, settings, profile);
  const plan = generateFieldServicePlan(records, settings, currentMonth, profile);

  // A publisher with an open goal has no target, which is stored as 0. There is
  // then nothing to be ahead of or behind, so no progress or pace is shown.
  const hasMonthlyTarget = monthly.targetHours > 0;
  const hasYearlyTarget = yearly.targetHours > 0;
  const displayName = profile?.name || settings.username || 'friend';

  // ── Today ──────────────────────────────────────────────────────────────────
  const todayPlan = plan.days.find(day => day.date === today);
  const todayField = getFieldDayOn(settings, today);
  const todayOff = getDayOverride(settings, today)?.kind === 'off';
  const loggedToday = records.filter(record => record.date === today).reduce((total, record) => total + record.hours + record.minutes / 60, 0);
  const running = Boolean(timerState?.isRunning || timerState?.isPaused);
  const todayType: PreachingActivity = todayPlan?.type ?? todayField?.type ?? timerState?.serviceType ?? 'h2h';
  const todayLine = running
    ? `${timerState?.isPaused ? 'Paused' : 'In the field'} · ${getTimerDisplay(timerState!.totalTime)}`
    : todayPlan
      ? `${formatPlannedHours(todayPlan.plannedHours)} ${getActivityLabel(todayPlan.type).toLowerCase()}`
      : loggedToday > 0
        ? `${formatHoursMinutesTight(loggedToday)} logged`
        : todayOff
          ? 'Day off'
          : todayField
            ? `${getActivityLabel(todayField.type)} day`
            : 'Nothing planned';

  // ── The month ──────────────────────────────────────────────────────────────
  const monthDone = hasMonthlyTarget ? monthly.totalHours / monthly.targetHours : 0;
  const monthPace = hasMonthlyTarget ? monthly.expectedHoursByNow / monthly.targetHours : 0;
  const metTarget = hasMonthlyTarget && monthly.totalHours >= monthly.targetHours;
  const status = !hasMonthlyTarget
    ? null
    : metTarget
      ? { tone: 'good', text: `${monthWord}’s target met` }
      : monthly.deficit > 1 / 60
        ? { tone: 'behind', text: `${formatHoursMinutesTight(monthly.deficit)} behind your plan` }
        : monthly.surplus > 1 / 60
          ? { tone: 'good', text: `${formatHoursMinutesTight(monthly.surplus)} ahead of your plan` }
          : { tone: 'good', text: 'On schedule' };
  const creditParts = [
    monthly.volunteerHours > 0 ? `${formatHoursMinutesTight(monthly.volunteerHours)} volunteer` : null,
    monthly.schoolHours > 0 ? `${formatHoursMinutesTight(monthly.schoolHours)} school` : null
  ].filter(Boolean);

  // ── The plan ───────────────────────────────────────────────────────────────
  const daysOffAhead = (settings.dayOverrides ?? []).filter(
    override => override.kind === 'off' && override.date >= today && override.date.startsWith(currentMonth)
  );

  const planTitle = (day: FieldServicePlanDay) => {
    const kind = getActivityLabel(day.type);
    const prefix = day.date === today ? 'Today · ' : day.isOneOff ? 'Extra day · ' : '';
    return prefix ? `${prefix}${kind}` : kind;
  };
  const extraOf = (day: FieldServicePlanDay) => roundPlannedHours(day.plannedHours) - day.potentialHours;
  const planSub = (day: FieldServicePlanDay) => {
    if (day.isOneOff && day.note) return day.note;
    if (extraOf(day) > 1 / 60) return `usually ${formatHoursMinutesTight(day.potentialHours)}`;
    if (day.isMaxed) return 'full day';
    return `of ${formatHoursMinutesTight(day.potentialHours)} set aside`;
  };

  // ── The year ───────────────────────────────────────────────────────────────
  const { startYear } = getCurrentServiceYearBounds();
  const yearDone = hasYearlyTarget ? yearly.totalHours / yearly.targetHours : 0;
  const yearPace = serviceYearElapsed();

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow={new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}
        title={`${greeting()}, ${displayName}`}
        action={
          onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              aria-label="Profile and settings"
              className="w-11 h-11 shrink-0 rounded-full bg-white border border-gray-900/[0.08] text-gray-600 flex items-center justify-center hover:bg-gray-50"
            >
              <UserRound size={20} aria-hidden="true" />
            </button>
          )
        }
      />

      {/* The month at a glance, straight on the page: one number, one bar, one status */}
      <section aria-label={`${monthWord} so far`} className="px-1 pt-1 flex flex-col gap-4">
        <span className="text-sm font-semibold text-gray-600">{monthWord} so far</span>
        <div className="flex items-baseline gap-2.5 -mt-1.5 flex-wrap">
          <span className="font-display text-[46px] leading-none font-bold tracking-[-0.035em] text-ink tabular-nums">
            {formatHoursMinutesTight(monthly.totalHours)}
          </span>
          {hasMonthlyTarget && <span className="text-lg font-medium text-gray-600">of {formatHoursMinutesTight(monthly.targetHours)}</span>}
        </div>
        {hasMonthlyTarget ? (
          <>
            <PaceBar done={monthDone} pace={metTarget ? 0 : monthPace} height={8} track="#e5e7eb" />
            <div className="flex justify-between gap-3.5 text-sm">
              {status && (
                <span className={`inline-flex items-center gap-1.5 font-semibold ${status.tone === 'behind' ? 'text-amber-800' : 'text-green-700'}`}>
                  <span className={`w-[7px] h-[7px] rounded-full ${status.tone === 'behind' ? 'bg-amber-600' : 'bg-green-600'}`} aria-hidden="true" />
                  {status.text}
                </span>
              )}
              {creditParts.length > 0 && <span className="text-gray-600 text-right">Includes {creditParts.join(', ')}</span>}
            </div>
            {/* Behind is measured against where the plan had the month by today, not the
                whole target, so say what that figure is or the two read as clashing */}
            {status?.tone === 'behind' && (
              <p className="-mt-2 text-sm text-gray-600">
                Your plan had {formatHoursMinutesTight(monthly.expectedHoursByNow)} done by today.
              </p>
            )}
          </>
        ) : (
          <p className="text-sm text-gray-600">
            Open goal
            {onOpenSettings && (
              <>
                {' · '}
                <button type="button" onClick={onOpenSettings} className="font-semibold text-blue-700">
                  Set a target
                </button>
              </>
            )}
          </p>
        )}
      </section>

      {/* Today, and the one thing it asks for */}
      <section aria-label="Today" className="bg-white border border-hair rounded-list shadow-card py-3 pr-3 pl-4 flex items-center gap-3.5">
        <span className="flex-1 min-w-0 flex flex-col gap-0.5">
          <span className="text-[13px] font-semibold text-gray-600">Today</span>
          <span className="text-base font-semibold text-ink truncate">{todayLine}</span>
        </span>
        {running ? (
          <button type="button" onClick={onOpenLog} className="h-11 pl-[18px] pr-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[15px] font-semibold inline-flex items-center gap-1.5">
            Open timer
            <ArrowRight size={18} aria-hidden="true" />
          </button>
        ) : (
          onStartToday && (
            <button
              type="button"
              onClick={() => onStartToday(todayType)}
              className={`h-11 pl-[18px] pr-3.5 rounded-xl text-[15px] font-semibold inline-flex items-center gap-1.5 ${
                todayPlan ? 'bg-blue-600 hover:bg-blue-700 text-white' : 'bg-page hover:bg-gray-200 text-ink'
              }`}
            >
              Start
              <ArrowRight size={18} aria-hidden="true" />
            </button>
          )
        )}
      </section>

      {/* The plan: a list of days, not a stack of coloured boxes */}
      {hasMonthlyTarget && plan.hoursNeeded > 0 && (
        <section aria-labelledby="plan-title" className="bg-white border border-hair rounded-card shadow-card px-5 pt-6 pb-3 flex flex-col gap-4">
          <div className="px-1 flex flex-col gap-0.5">
            <h2 id="plan-title" className="font-display text-lg font-semibold text-ink">Plan for {monthWord}</h2>
            <p className="text-sm text-gray-600">
              {formatHoursMinutesTight(plan.hoursNeeded)} to go
              {plan.days.length > 0 && ` over ${plan.days.length} ${plan.days.length === 1 ? 'day' : 'days'}`}
              {settings.frontLoad && plan.onPaceToMeetTarget && plan.days.length > 1 && ' · longer days first'}
            </p>
          </div>

          {/* Only when the usual week can't get there: one line and a way to fix it */}
          {(!plan.onPaceToMeetTarget || plan.stretchedHours > 0) && (
            <div className="flex gap-3 items-start p-3 rounded-control bg-amber-50 text-amber-800 text-sm leading-snug">
              <Info size={18} className="shrink-0 mt-px text-amber-700" aria-hidden="true" />
              <span>
                {!plan.onPaceToMeetTarget
                  ? plan.days.length === 0
                    ? `No field days are left, so you would finish ${formatHoursMinutesTight(plan.shortfallHours)} short. `
                    : `Even at full stretch you would finish ${formatHoursMinutesTight(plan.shortfallHours)} short. `
                  : 'Your usual hours fall short, so some days run longer. '}
                {onOpenCalendar && (
                  <button type="button" onClick={onOpenCalendar} className="font-semibold underline underline-offset-2">
                    Add a day
                  </button>
                )}
              </span>
            </div>
          )}

          {plan.days.length > 0 && (
            <ul className="divide-y divide-gray-100">
              {plan.days.slice(0, PLAN_ROWS).map(day => {
                const isToday = day.date === today;
                const extra = extraOf(day);
                const date = parseLocalDate(day.date);
                return (
                  <li key={day.date} className="flex items-center gap-3.5 px-1 py-4">
                    <span
                      className={`w-12 h-[52px] shrink-0 rounded-control flex flex-col items-center justify-center ${isToday ? 'bg-blue-600 text-white' : 'bg-page text-ink'}`}
                      aria-hidden="true"
                    >
                      <span className={`text-[11px] font-semibold uppercase tracking-[0.04em] ${isToday ? '' : 'text-gray-600'}`}>
                        {date.toLocaleDateString('en-GB', { weekday: 'short' })}
                      </span>
                      <span className="text-[19px] font-bold leading-tight">{date.getDate()}</span>
                    </span>
                    <span className="flex-1 min-w-0 flex flex-col gap-[3px]">
                      <span className="text-base font-semibold text-ink truncate">{planTitle(day)}</span>
                      <span className="flex items-center gap-1.5 text-[13px] text-gray-600 min-w-0">
                        {day.isPriority && <span className="px-2 py-px rounded-full bg-purple-100 text-purple-800 font-semibold">Priority</span>}
                        <span className="truncate">{planSub(day)}</span>
                      </span>
                    </span>
                    <span className="flex flex-col items-end gap-[3px] tabular-nums">
                      <span className="text-[17px] font-bold text-ink">{formatPlannedHours(day.plannedHours)}</span>
                      {extra > 1 / 60 && <span className="text-xs font-semibold text-amber-800">+{formatHoursMinutesTight(extra)} extra</span>}
                    </span>
                    <button
                      type="button"
                      onClick={() => setPlanningDate(day.date)}
                      aria-label={`Can’t go ${isToday ? 'today' : `on ${date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric' })}`}`}
                      className="w-9 h-11 -mr-1.5 flex items-center justify-center text-gray-500 rounded-lg hover:bg-gray-100"
                    >
                      <ChevronRight size={18} aria-hidden="true" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          {(daysOffAhead.length > 0 || plan.days.length > PLAN_ROWS) && (
            <div className="flex items-center justify-between gap-2.5 px-1 pt-3.5 pb-2.5 border-t border-gray-100">
              <span className="flex items-center gap-2.5 text-sm text-gray-600 min-w-0">
                {daysOffAhead.length > 0 && (
                  <>
                    <CalendarOff size={16} className="shrink-0" aria-hidden="true" />
                    <span className="truncate">
                      Off: {daysOffAhead.map(off => `${shortDate(off.date)}${off.note ? ` (${off.note})` : ''}`).join(', ')}
                    </span>
                  </>
                )}
              </span>
              {plan.days.length > PLAN_ROWS && onOpenCalendar && (
                <button type="button" onClick={onOpenCalendar} className="shrink-0 h-11 text-sm font-semibold text-blue-700">
                  +{plan.days.length - PLAN_ROWS} more {plan.days.length - PLAN_ROWS === 1 ? 'day' : 'days'}
                </button>
              )}
            </div>
          )}
        </section>
      )}

      <DayPlanSheet
        date={planningDate}
        records={records}
        settings={settings}
        profile={profile}
        onUpdateSettings={onUpdateSettings}
        onClose={() => setPlanningDate(null)}
      />

      {/* Return visits and studies due today - nothing at all on a day nobody is */}
      <VisitTodayCard onOpenPerson={onOpenPerson} />

      {/* The service year */}
      <section aria-labelledby="year-title" className="bg-white border border-hair rounded-card shadow-card p-6 flex flex-col gap-6">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="year-title" className="font-display text-lg font-semibold text-ink">Service year</h2>
          <span className="text-sm text-gray-600">
            Sep {startYear} – Aug {startYear + 1}
          </span>
        </div>
        <div className="flex items-baseline gap-2.5">
          <span className="font-display text-[26px] font-bold tracking-[-0.02em] text-ink tabular-nums">{formatHoursMinutesTight(yearly.totalHours)}</span>
          {hasYearlyTarget && <span className="text-[15px] text-gray-600">of {yearly.targetHours}h</span>}
        </div>
        {hasYearlyTarget && (
          <>
            <PaceBar done={yearDone} pace={yearDone >= 1 ? 0 : yearPace} height={10} track="#eff6ff" />
            <div className="flex flex-col gap-0.5 text-sm text-gray-600">
              {yearly.monthsRemaining > 0 && yearDone < 1 && (
                <span className="text-[15px] font-semibold text-ink">{formatHoursMinutesTight(yearly.hoursPerMonthNeeded)} a month to finish</span>
              )}
              <span>
                {Math.round(Math.min(1, yearDone) * 100)}% done
                {yearDone < 1 && ` · ${Math.round(yearPace * 100)}% by now keeps you on track`}
              </span>
            </div>
          </>
        )}
      </section>
    </div>
  );
};

export default HomeTab;
