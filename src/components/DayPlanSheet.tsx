import React, { useMemo, useRef, useState } from 'react';
import { FieldDayOverride, PreachingActivity, Profile, ServiceRecord, Settings } from '../types';
import { generateFieldServicePlan } from '../utils/calculations';
import { formatHoursMinutesShort, formatHoursMinutesTight } from '../utils/dateUtils';
import { getDayOverride, getFieldDayOn, getUsualFieldDay, withDayOverride } from '../utils/fieldDays';
import { parseLocalDate } from '../utils/people';
import { useToast } from './ui/toast';
import BottomSheet, { SheetBody, SheetFooter, SheetHeader } from './ui/BottomSheet';
import Segmented from './ui/Segmented';
import TimeStepper from './ui/Stepper';
import TypeTiles from './ui/TypeTiles';
import { fieldClass, labelClass } from './ui/Button';
import { getActivityLabel, PREACHING_ACTIVITIES } from '../utils/activityTypes';

interface DayPlanSheetProps {
  // The day being changed, YYYY-MM-DD; null keeps the sheet closed
  date: string | null;
  records: ServiceRecord[];
  settings: Settings;
  profile?: Profile | null;
  onUpdateSettings: (settings: Partial<Settings>) => Promise<void> | void;
  onClose: () => void;
}

type Choice = 'out' | 'off';


/**
 * Change one date without touching the usual week: take a field day off, add a day
 * that is not normally one, or give a day more or less time than usual.
 *
 * The plan is rebuilt with the change before it is saved, so the sheet can say what
 * it does to the month - where a day off's hours go, or that the other days cannot
 * carry them and an extra day is needed.
 */
const DayPlanSheet: React.FC<DayPlanSheetProps> = ({ date, records, settings, profile, onUpdateSettings, onClose }) => {
  const { addToast } = useToast();
  // Closing clears `date`, but the sheet is still sliding away for a moment after -
  // keep showing the day it was opened for until it has gone
  const lastDate = useRef<string | null>(null);
  if (date) lastDate.current = date;
  const day = date ?? lastDate.current;

  const usual = day ? getUsualFieldDay(settings, day) : null;
  const existing = day ? getDayOverride(settings, day) : null;

  const [openedFor, setOpenedFor] = useState<string | null>(null);
  const [choice, setChoice] = useState<Choice>('off');
  const [hours, setHours] = useState(2);
  const [type, setType] = useState<PreachingActivity>('h2h');
  const [note, setNote] = useState('');

  // Reset for each date while rendering rather than in an effect, so the sheet never
  // shows one frame of the previous day's choice before switching
  if (date !== openedFor) {
    setOpenedFor(date);
    if (date) {
      const current = getFieldDayOn(settings, date);
      // Opening a usual field day is nearly always to take it off; opening any other
      // day is nearly always to add it - so each starts on the change it is opened for
      setChoice(existing ? existing.kind : usual ? 'off' : 'out');
      setHours(current?.potentialHours ?? usual?.potentialHours ?? 2);
      setType(current?.type ?? usual?.type ?? 'h2h');
      setNote(existing?.note ?? '');
    }
  }

  const draft: FieldDayOverride | null = useMemo(() => {
    if (!day) return null;
    const trimmed = note.trim() || undefined;
    return choice === 'off'
      ? { date: day, kind: 'off', note: trimmed }
      : { date: day, kind: 'out', type, potentialHours: hours, note: trimmed };
  }, [day, choice, hours, type, note]);

  // What the change does to the month, worked out from the plan before and after
  const effect = useMemo(() => {
    if (!day || !draft) return null;
    const month = day.slice(0, 7);
    const before = generateFieldServicePlan(records, settings, month, profile);
    const after = generateFieldServicePlan(
      records,
      { ...settings, dayOverrides: withDayOverride(settings, day, draft) },
      month,
      profile
    );
    const plannedBefore = before.days.find(planned => planned.date === day)?.plannedHours ?? 0;
    const plannedAfter = after.days.find(planned => planned.date === day)?.plannedHours ?? 0;
    const newShortfall = after.shortfallHours - before.shortfallHours;

    if (choice === 'off') {
      if (plannedBefore <= 0) return { tone: 'neutral' as const, text: 'Your plan was not counting on this day, so nothing else changes.' };
      if (newShortfall > 1e-6) {
        return {
          tone: 'warn' as const,
          text: `Your other days cannot take all of its ${formatHoursMinutesShort(plannedBefore)}: you would end the month ${formatHoursMinutesShort(after.shortfallHours)} short. Add an extra day to make it up.`
        };
      }
      return { tone: 'good' as const, text: `Its ${formatHoursMinutesShort(plannedBefore)} moves onto your other field days.` };
    }

    if (plannedAfter <= 0) return { tone: 'neutral' as const, text: 'Your plan does not need this day at the moment.' };
    if (after.shortfallHours < before.shortfallHours - 1e-6) {
      return {
        tone: 'good' as const,
        text: after.shortfallHours > 1e-6
          ? `Plan ${formatHoursMinutesShort(plannedAfter)} here. You would still be ${formatHoursMinutesShort(after.shortfallHours)} short this month.`
          : `Plan ${formatHoursMinutesShort(plannedAfter)} here - that covers the month.`
      };
    }
    return { tone: 'good' as const, text: `Plan ${formatHoursMinutesShort(plannedAfter)} here, which eases your other days.` };
  }, [day, draft, choice, records, settings, profile]);

  if (!day || !draft) return null;

  const save = async (override: FieldDayOverride | null) => {
    await onUpdateSettings({ dayOverrides: withDayOverride(settings, day, override) });
    addToast({
      type: 'success',
      title: override?.kind === 'off' ? 'Day off saved' : override ? 'Day saved' : 'Back to your usual week',
      description: 'Your plan for the month has been updated',
      duration: 3000
    });
    onClose();
  };

  const dayLabel = parseLocalDate(day).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  const choices: { id: Choice; label: string }[] = usual
    ? [{ id: 'out', label: 'Going out' }, { id: 'off', label: 'Not going out' }]
    : [{ id: 'off', label: 'Not going out' }, { id: 'out', label: 'Going out' }];
  const toneClass = {
    good: 'bg-green-50 text-green-800',
    warn: 'bg-amber-50 text-amber-800',
    neutral: 'bg-page text-gray-700'
  };

  return (
    <BottomSheet open={date !== null} onClose={onClose} labelledBy="day-plan-title">
      <SheetHeader
        id="day-plan-title"
        title={dayLabel}
        detail={usual ? `Usually ${getActivityLabel(usual.type).toLowerCase()} · ${formatHoursMinutesTight(usual.potentialHours)}` : 'Not one of your usual field service days'}
        onClose={onClose}
      />

      <SheetBody className="pt-4 flex flex-col gap-7">
        <Segmented<Choice>
          label="This day"
          value={choice}
          onChange={setChoice}
          options={choices.map(option => ({ value: option.id, label: option.label }))}
        />

        {choice === 'out' && (
          <>
            <div className="flex flex-col gap-3">
              <span className={labelClass}>Type of service</span>
              <TypeTiles<PreachingActivity> label="Type of service" types={PREACHING_ACTIVITIES} value={type} onChange={setType} />
            </div>
            <div className="flex flex-col gap-3.5">
              <span id="day-hours-label" className={labelClass}>Time you have</span>
              <TimeStepper
                value={Math.round(hours * 60)}
                onChange={minutes => setHours(Math.max(15, minutes) / 60)}
                max={16 * 60}
                label="Time you have"
                labelledBy="day-hours-label"
              />
            </div>
          </>
        )}

        <label className="flex flex-col gap-3">
          <span className={labelClass}>
            {choice === 'off' ? 'Why' : 'Note'} <span className="font-normal text-gray-600">(optional)</span>
          </span>
          <input
            id="day-note"
            value={note}
            onChange={e => setNote(e.target.value)}
            placeholder={choice === 'off' ? 'e.g. Wedding, convention' : 'e.g. Making up for Saturday'}
            className={fieldClass(false, 'border-gray-200')}
          />
        </label>

        {effect && (
          <p className={`p-3.5 rounded-control text-sm leading-snug ${toneClass[effect.tone]}`} aria-live="polite">{effect.text}</p>
        )}
      </SheetBody>

      <SheetFooter className="flex flex-col gap-2">
        <button type="button" onClick={() => save(draft)} className="w-full h-[52px] rounded-control bg-blue-600 hover:bg-blue-700 text-white text-base font-semibold">
          {choice === 'off' ? 'Save day off' : 'Save'}
        </button>
        {existing && (
          <button type="button" onClick={() => save(null)} className="w-full h-11 rounded-control text-[15px] font-semibold text-blue-700 hover:bg-blue-50">
            Back to my usual week
          </button>
        )}
      </SheetFooter>
    </BottomSheet>
  );
};

export default DayPlanSheet;
