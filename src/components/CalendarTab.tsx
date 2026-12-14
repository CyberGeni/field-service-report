import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { motion } from 'motion/react';
import { ServiceRecord, Settings, Profile, FieldServicePlanDay } from '../types';
import { getActivityLabel, getActivityMeta, getAvailableActivities } from '../utils/activityTypes';
import { calculateMonthlyStats, generateFieldServicePlan } from '../utils/calculations';
import { formatHoursMinutesTight, getDateString, getDaysInMonth, getFirstDayOfMonth } from '../utils/dateUtils';
import { getDayOverride, getFieldDayOn, getUsualFieldDay } from '../utils/fieldDays';
import { parseLocalDate } from '../utils/people';
import { dur, ease } from '../lib/motion';
import { useStudents } from '../hooks/useStudents';
import { usePlanClock } from '../hooks/usePlanClock';
import DayPlanSheet from './DayPlanSheet';
import LogDaySheet from './LogDaySheet';
import { PageHeader } from './ui/Card';

interface CalendarTabProps {
  records: ServiceRecord[];
  settings: Settings;
  profile?: Profile | null;
  onSaveRecord: (record: ServiceRecord) => void;
  onDeleteRecord?: (id: string) => void;
  onUpdateSettings: (settings: Partial<Settings>) => Promise<void> | void;
}

const WEEKDAY_INITIALS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const PLANNED_RING = '#60a5fa';

/**
 * A planned day's time for a tile, in 15-minute slots.
 *
 * Rounded up, never to nearest: a plan asking for 7 minutes would otherwise read
 * "0m", and rounding each day down would leave the month short of its target. The
 * hundredth of a minute keeps float noise (2.0000001h) from spilling into an extra slot.
 */
const formatEstimate = (hours: number): string => {
  const totalMins = Math.max(15, Math.ceil((hours * 60 - 0.01) / 15) * 15);
  return formatHoursMinutesTight(totalMins / 60);
};

/** Why a planned day asks for what it does, in a few words */
const planReason = (day: FieldServicePlanDay): string => {
  if (day.isOneOff) return day.note ? `Extra day · ${day.note}` : 'Extra day';
  const extra = day.plannedHours - day.potentialHours;
  if (extra > 1 / 60) return `+${formatHoursMinutesTight(extra)} over your usual ${formatHoursMinutesTight(day.potentialHours)}`;
  if (extra < -1 / 60) return `Less than your usual ${formatHoursMinutesTight(day.potentialHours)}`;
  return day.isPriority ? 'Priority day' : `All ${formatHoursMinutesTight(day.potentialHours)} you set aside`;
};

type Panel = {
  title: string;
  sub: string;
  rows: { colour: string; ring?: boolean; text: string; value: string }[];
  primary?: { label: string; onClick: () => void };
  secondary?: { label: string; onClick: () => void };
};

/**
 * The month as a grid of soft tiles, each in the colour of what it holds, and a panel
 * under it for the day that is picked.
 *
 * Tapping a day picks it rather than opening a form, so the month never disappears
 * behind a dialog just to look at a day; the panel then offers what fits that day -
 * logging time on one that has happened, taking off or adding one ahead.
 */
const CalendarTab: React.FC<CalendarTabProps> = ({ records, settings, profile, onSaveRecord, onDeleteRecord, onUpdateSettings }) => {
  // Volunteer credit is only part of this calendar for a user who does that work
  const activities = getAvailableActivities(profile);
  const { students, visits } = useStudents();
  const today = getDateString(new Date());
  const [currentDate, setCurrentDate] = useState(() => new Date());
  const [selected, setSelected] = useState(today);
  // Which way the last month change went, so the new month slides in from that side
  const [slideFrom, setSlideFrom] = useState(0);
  const [loggingDate, setLoggingDate] = useState<string | null>(null);
  const [planningDate, setPlanningDate] = useState<string | null>(null);

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const monthKey = `${year}-${(month + 1).toString().padStart(2, '0')}`;
  const daysInMonth = getDaysInMonth(year, month + 1);
  const firstDay = getFirstDayOfMonth(year, month + 1);
  const monthName = currentDate.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });

  // The plan depends on the time of day as well as the data, so it is rebuilt when
  // the evening cutoff or midnight passes with the calendar still open
  const planPeriod = usePlanClock();
  const plan = useMemo(
    () => generateFieldServicePlan(records, settings, monthKey, profile),
    // planPeriod is not read inside, it is what invalidates the plan over time
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [records, settings, monthKey, profile, planPeriod]
  );
  const planByDate = useMemo(() => new Map(plan.days.map(day => [day.date, day])), [plan]);

  const recordsByDate = useMemo(() => {
    const map = new Map<string, ServiceRecord[]>();
    for (const record of records) {
      if (!record.date.startsWith(monthKey) && record.date !== selected) continue;
      map.set(record.date, [...(map.get(record.date) ?? []), record]);
    }
    return map;
  }, [records, monthKey, selected]);

  const monthLogged = records
    .filter(record => record.date.startsWith(monthKey))
    .reduce((total, record) => total + record.hours + record.minutes / 60, 0);
  const monthPlanned = plan.days.reduce((total, day) => total + day.plannedHours, 0);
  // Pioneers are held to their service type's requirement, anyone else to their own goal
  const target = calculateMonthlyStats(records, settings, monthKey, profile).targetHours;

  const navigateMonth = (direction: -1 | 1) => {
    setSlideFrom(direction);
    // Anchored on the 1st: setMonth on the 31st overflows a short month, so January
    // 31st + 1 month would land on March 3rd and skip February entirely
    setCurrentDate(prev => new Date(prev.getFullYear(), prev.getMonth() + direction, 1));
    // Pick today when coming back to this month, the 1st anywhere else
    const next = new Date(year, month + direction, 1);
    const nextKey = getDateString(next).slice(0, 7);
    setSelected(today.startsWith(nextKey) ? today : getDateString(next));
  };

  const minutesOf = (list: ServiceRecord[]) => list.reduce((total, record) => total + record.hours * 60 + record.minutes, 0);

  const renderDay = (dayNumber: number) => {
    const date = `${monthKey}-${dayNumber.toString().padStart(2, '0')}`;
    const dayRecords = recordsByDate.get(date) ?? [];
    const isToday = date === today;
    const isFuture = date > today;
    const isSelected = date === selected;
    const planned = planByDate.get(date);
    const override = getDayOverride(settings, date);
    const isOff = override?.kind === 'off';
    const missed = !isFuture && !isToday && dayRecords.length === 0 && getFieldDayOn(settings, date) !== null;

    // A day holding more than one kind takes the colour of the one with the most time
    const main = dayRecords.length
      ? [...dayRecords].sort((a, b) => b.hours * 60 + b.minutes - (a.hours * 60 + a.minutes))[0]
      : null;
    const kind = main ? getActivityMeta(main.type) : null;

    let background = 'transparent';
    let border = 'none';
    let numberColour = isFuture ? '#374151' : '#111827';
    let numberWeight = 600;
    let sub = '';
    let subColour = 'transparent';
    let strike = false;
    let ring = '#d1d5db';

    if (kind) {
      background = kind.tint;
      numberColour = kind.ink;
      numberWeight = 700;
      sub = formatHoursMinutesTight(minutesOf(dayRecords) / 60);
      subColour = kind.ink;
      ring = kind.accent;
    } else if (isToday) {
      background = '#2563eb';
      numberColour = '#ffffff';
      numberWeight = 700;
      sub = planned ? formatEstimate(planned.plannedHours) : '';
      subColour = '#ffffff';
      ring = '#2563eb';
    } else if (planned) {
      background = '#ffffff';
      border = `1.5px dashed ${PLANNED_RING}`;
      numberColour = '#1d4ed8';
      numberWeight = 700;
      sub = formatEstimate(planned.plannedHours);
      subColour = '#1d4ed8';
      ring = PLANNED_RING;
    } else if (isOff) {
      background = '#f3f4f6';
      numberColour = '#6b7280';
      strike = true;
      sub = 'off';
      subColour = '#4b5563';
      ring = '#9ca3af';
    }
    if (isToday) ring = kind ? kind.accent : '#2563eb';

    const spoken = parseLocalDate(date).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
    const state = kind ? `, ${sub} logged` : planned ? `, ${sub} planned` : isOff ? ', day off' : missed ? ', nothing logged' : '';

    return (
      <button
        key={date}
        type="button"
        onClick={() => setSelected(date)}
        aria-pressed={isSelected}
        aria-label={`${spoken}${isToday ? ', today' : ''}${state}`}
        className="h-12 w-full rounded-chip pt-[5px] pb-1 flex flex-col items-center justify-between box-border active:!scale-95"
        style={{
          background,
          border,
          boxShadow: isSelected ? `0 0 0 2px #ffffff, 0 0 0 4px ${ring}` : 'none',
          transition: 'box-shadow 180ms cubic-bezier(0.22, 1, 0.36, 1), background-color 180ms ease'
        }}
      >
        <span className="text-sm leading-[18px]" style={{ color: numberColour, fontWeight: numberWeight, textDecoration: strike ? 'line-through' : undefined }}>
          {dayNumber}
        </span>
        {missed && !isOff ? (
          <span className="w-[5px] h-[5px] mb-1 rounded-full bg-gray-400" aria-hidden="true" />
        ) : (
          <span className="h-3.5 text-[10px] leading-[14px] tracking-[-0.01em] whitespace-nowrap font-bold" style={{ color: subColour }} aria-hidden="true">
            {sub || ' '}
          </span>
        )}
      </button>
    );
  };

  // What the panel says about the picked day, and what it offers to do with it
  const panel = useMemo((): Panel => {
    const date = selected;
    const isToday = date === today;
    const isFuture = date > today;
    const title = parseLocalDate(date).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }) + (isToday ? ' · Today' : '');
    const dayRecords = records.filter(record => record.date === date);
    const planned = planByDate.get(date);
    const override = getDayOverride(settings, date);
    const fieldDay = getFieldDayOn(settings, date);
    const usual = getUsualFieldDay(settings, date);
    const logTime = { label: dayRecords.length ? 'Edit day' : 'Log time', onClick: () => setLoggingDate(date) };
    const plan = (label: string) => ({ label, onClick: () => setPlanningDate(date) });

    if (dayRecords.length > 0) {
      const rows: Panel['rows'] = dayRecords.map(record => ({
        colour: getActivityMeta(record.type).accent,
        text: getActivityLabel(record.type),
        value: formatHoursMinutesTight(record.hours + record.minutes / 60)
      }));
      for (const visit of visits.filter(candidate => candidate.visit_date === date)) {
        const person = students.find(candidate => candidate.id === visit.student_id);
        if (!person) continue;
        rows.push({
          colour: '#e5e7eb',
          text: [person.name, visit.place_stopped || (person.status === 'study' ? 'Bible study' : 'return visit')].join(' · '),
          value: ''
        });
      }
      return { title, sub: 'Logged', rows, primary: logTime };
    }
    if (planned) {
      return {
        title,
        sub: planReason(planned),
        rows: [{ colour: '#2563eb', ring: true, text: `Planned · ${getActivityLabel(planned.type).toLowerCase()}`, value: formatEstimate(planned.plannedHours) }],
        secondary: plan('Can’t go'),
        primary: isToday ? logTime : undefined
      };
    }
    if (override?.kind === 'off') {
      return {
        title,
        sub: override.note ? `Day off · ${override.note}` : 'Day off',
        rows: [],
        secondary: plan(usual ? 'Go out after all' : 'Undo day off'),
        primary: isFuture ? undefined : logTime
      };
    }
    if (isFuture) {
      return fieldDay
        ? { title, sub: `${getActivityLabel(fieldDay.type)} day · your plan doesn’t need it this month`, rows: [], secondary: plan('Can’t go') }
        : { title, sub: 'Not one of your field days', rows: [], secondary: plan('Add as an extra day') };
    }
    return { title, sub: fieldDay ? 'A field day with nothing logged' : 'Nothing logged', rows: [], primary: logTime };
  }, [selected, today, records, planByDate, settings, visits, students]);

  const legend = activities.map(activity => ({ id: activity.id, label: activity.short, tint: activity.tint }));
  const loggedPct = target > 0 ? Math.min(100, (monthLogged / target) * 100) : 0;
  const plannedPct = target > 0 ? Math.min(100 - loggedPct, (monthPlanned / target) * 100) : 0;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Calendar"
        title={monthName}
        className="items-end"
        action={
          <div className="flex gap-0.5 -mr-2">
            <button type="button" onClick={() => navigateMonth(-1)} aria-label="Previous month" className="w-11 h-11 rounded-full flex items-center justify-center text-gray-700 hover:bg-gray-200">
              <ChevronLeft size={22} aria-hidden="true" />
            </button>
            <button type="button" onClick={() => navigateMonth(1)} aria-label="Next month" className="w-11 h-11 rounded-full flex items-center justify-center text-gray-700 hover:bg-gray-200">
              <ChevronRight size={22} aria-hidden="true" />
            </button>
          </div>
        }
      />

      {/* The month in one line and one bar: done, then planned, against the target */}
      <div className="px-1 flex flex-col gap-3">
        <div className="flex justify-between gap-3 text-sm text-gray-600">
          <span>
            <span className="font-bold text-ink">{formatHoursMinutesTight(monthLogged)}</span> logged
            {monthPlanned > 0 && (
              <>
                {' '}· <span className="font-bold text-blue-700">{formatHoursMinutesTight(monthPlanned)}</span> planned
              </>
            )}
          </span>
          {target > 0 && <span>of {target}h</span>}
        </div>
        {target > 0 && (
          <div className="h-1.5 rounded-full bg-gray-200 flex overflow-hidden" aria-hidden="true">
            <span className="bg-blue-600 transition-[width] duration-500" style={{ width: `${loggedPct}%` }} />
            <span className="bg-blue-200 transition-[width] duration-500" style={{ width: `${plannedPct}%` }} />
          </div>
        )}
      </div>

      <section aria-label={monthName} className="bg-white border border-hair rounded-card shadow-card pt-[18px] px-2 pb-3.5 flex flex-col gap-1.5">
        <div className="grid grid-cols-7 pb-1" aria-hidden="true">
          {WEEKDAY_INITIALS.map((initial, index) => (
            <span key={index} className="text-center text-xs font-semibold text-gray-500">
              {initial}
            </span>
          ))}
        </div>
        <motion.div
          key={monthKey}
          initial={{ opacity: 0, x: slideFrom * 24 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: dur.base, ease }}
          className="grid grid-cols-7 gap-x-1.5 gap-y-2.5"
        >
          {Array.from({ length: firstDay }, (_, i) => (
            <span key={`lead-${i}`} className="h-12" />
          ))}
          {Array.from({ length: daysInMonth }, (_, i) => renderDay(i + 1))}
        </motion.div>
        <div className="flex flex-wrap justify-center gap-x-3.5 gap-y-1.5 pt-2.5 mt-1 border-t border-gray-100 text-xs text-gray-600">
          {legend.map(item => (
            <span key={item.id} className="inline-flex items-center gap-[5px]">
              <span className="w-3 h-3 rounded-[3px]" style={{ background: item.tint }} />
              {item.label}
            </span>
          ))}
          <span className="inline-flex items-center gap-[5px]">
            <span className="w-3 h-3 rounded-[3px] border-[1.5px] border-dashed" style={{ borderColor: PLANNED_RING }} />
            Planned
          </span>
          <span className="inline-flex items-center gap-[5px]">
            <span className="w-3 h-3 rounded-[3px] bg-page border border-gray-200" />
            Off
          </span>
        </div>
      </section>

      {/* The picked day: what it holds and what can be done with it */}
      <section aria-live="polite" className="bg-white border border-hair rounded-card shadow-card px-[22px] pt-6 pb-[22px] flex flex-col gap-6">
        <div className="flex flex-col gap-0.5">
          <h2 className="font-display text-lg font-semibold text-ink">{panel.title}</h2>
          <p className="text-sm text-gray-600">{panel.sub}</p>
        </div>
        {panel.rows.length > 0 && (
          <ul className="flex flex-col gap-3.5">
            {panel.rows.map((row, index) => (
              <li key={index} className="flex items-center gap-3 text-[15px] text-gray-800">
                <span
                  className="w-2.5 h-2.5 rounded-[3px] shrink-0 box-border"
                  style={row.ring ? { border: `2px solid ${row.colour}` } : { background: row.colour }}
                  aria-hidden="true"
                />
                <span className="flex-1 min-w-0 truncate">{row.text}</span>
                {row.value && <span className="font-bold text-ink tabular-nums">{row.value}</span>}
              </li>
            ))}
          </ul>
        )}
        {(panel.primary || panel.secondary) && (
          <div className="flex gap-2.5">
            {panel.secondary && (
              <button type="button" onClick={panel.secondary.onClick} className="flex-1 h-12 rounded-control bg-page hover:bg-gray-200 text-ink text-[15px] font-semibold">
                {panel.secondary.label}
              </button>
            )}
            {panel.primary && (
              <button type="button" onClick={panel.primary.onClick} className="flex-1 h-12 rounded-control bg-blue-600 hover:bg-blue-700 text-white text-[15px] font-semibold">
                {panel.primary.label}
              </button>
            )}
          </div>
        )}
      </section>

      <DayPlanSheet
        date={planningDate}
        records={records}
        settings={settings}
        profile={profile}
        onUpdateSettings={onUpdateSettings}
        onClose={() => setPlanningDate(null)}
      />

      <LogDaySheet
        open={loggingDate !== null}
        onClose={() => setLoggingDate(null)}
        onSave={onSaveRecord}
        onDelete={onDeleteRecord}
        date={loggingDate ?? selected}
        existingRecords={records.filter(record => record.date === (loggingDate ?? selected))}
        activities={activities}
      />
    </div>
  );
};

export default CalendarTab;
