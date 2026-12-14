import React, { useEffect, useState } from 'react';
import { useNotifyPrefs } from '../../hooks/useNotifyPrefs';
import { Bell, ChevronLeft, ChevronRight } from 'lucide-react';
import Switch from '../ui/Switch';
import TimeStepper from '../ui/Stepper';
import BottomSheet, { SheetBody, SheetFooter, SheetHeader } from '../ui/BottomSheet';
import Button, { dateFieldClass, labelClass } from '../ui/Button';
import { useToast } from '../ui/toast';
import {
  formatClock,
  NotifyPrefs,
  notifySupport,
  permissionState,
  saveNotifyPrefs,
  turnOffNotifications,
  turnOnNotifications
} from '../../utils/notifications';

type PrefKey = 'fieldDay' | 'timer' | 'visits' | 'studies' | 'behind' | 'report';

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

// The two reminders with a setting of their own: when it comes, and how long the timer runs
type Setting = 'fieldDayTime' | 'timerHours';

const GROUPS: { title: string; rows: { key: PrefKey; title: string; detail: (prefs: NotifyPrefs) => string; setting?: Setting }[] }[] = [
  {
    title: 'Your day',
    rows: [
      {
        key: 'fieldDay',
        title: 'Field day reminder',
        detail: prefs => `At ${formatClock(prefs.fieldDayTime)} on field days, with today’s plan`,
        setting: 'fieldDayTime'
      },
      {
        key: 'timer',
        title: 'Timer still running',
        detail: prefs => `If it’s been going for ${plural(prefs.timerHours, 'hour')}`,
        setting: 'timerHours'
      }
    ]
  },
  {
    title: 'People',
    rows: [
      { key: 'visits', title: 'Return visits due', detail: prefs => `At ${formatClock(prefs.fieldDayTime)} on the day they’re due` },
      { key: 'studies', title: 'Bible studies', detail: () => 'An hour before the usual time' }
    ]
  },
  {
    title: 'Your month',
    rows: [
      { key: 'behind', title: 'Falling behind', detail: () => 'Sunday evening, only when you’re behind' },
      { key: 'report', title: 'Report reminder', detail: () => 'On the 1st, until you mark it sent' }
    ]
  }
];

const SETTING_ROW: Record<Setting, { label: string; value: (prefs: NotifyPrefs) => string }> = {
  fieldDayTime: { label: 'Remind me at', value: prefs => formatClock(prefs.fieldDayTime) },
  timerHours: { label: 'Remind me after', value: prefs => plural(prefs.timerHours, 'hour') }
};

/** When the field day reminder comes. Visits due that day come in the same reminder. */
const ReminderTimeSheet: React.FC<{ open: boolean; value: string; onClose: () => void; onSave: (time: string) => void }> = ({
  open,
  value,
  onClose,
  onSave
}) => {
  const [time, setTime] = useState(value);
  useEffect(() => {
    if (open) setTime(value);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  return (
    <BottomSheet open={open} onClose={onClose} labelledBy="reminder-time-title">
      <SheetHeader id="reminder-time-title" title="Field day reminder" detail="Return visits due that day come with it" onClose={onClose} />
      <SheetBody>
        <label className="flex flex-col gap-2">
          <span className={labelClass}>Remind me at</span>
          <input type="time" value={time} onChange={e => setTime(e.target.value)} className={dateFieldClass()} />
        </label>
      </SheetBody>
      <SheetFooter>
        <Button className="w-full" disabled={!time} onClick={() => onSave(time)}>
          Save
        </Button>
      </SheetFooter>
    </BottomSheet>
  );
};

/** How long the timer runs before the reminder that it is still going */
const TimerHoursSheet: React.FC<{ open: boolean; value: number; onClose: () => void; onSave: (hours: number) => void }> = ({
  open,
  value,
  onClose,
  onSave
}) => {
  const [minutes, setMinutes] = useState(value * 60);
  useEffect(() => {
    if (open) setMinutes(value * 60);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const hours = Math.round(minutes / 60);

  return (
    <BottomSheet open={open} onClose={onClose} labelledBy="timer-hours-title">
      <SheetHeader id="timer-hours-title" title="Timer still running" detail="How long it runs before you get a nudge" onClose={onClose} />
      <SheetBody className="flex flex-col gap-2">
        <span id="timer-hours-label" className={labelClass}>Remind me after</span>
        <TimeStepper value={minutes} onChange={setMinutes} max={12 * 60} hoursOnly label="Hours before the reminder" labelledBy="timer-hours-label" />
      </SheetBody>
      <SheetFooter>
        <Button className="w-full" disabled={hours < 1} onClick={() => onSave(hours)}>
          {hours < 1 ? 'At least 1 hour' : 'Save'}
        </Button>
      </SheetFooter>
    </BottomSheet>
  );
};

const QuietHoursSheet: React.FC<{ open: boolean; prefs: NotifyPrefs; onClose: () => void; onSave: (start: string, end: string) => void }> = ({
  open,
  prefs,
  onClose,
  onSave
}) => {
  const [start, setStart] = useState(prefs.quietStart);
  const [end, setEnd] = useState(prefs.quietEnd);
  useEffect(() => {
    if (open) {
      setStart(prefs.quietStart);
      setEnd(prefs.quietEnd);
    }
    // Only when it opens: a preference saved elsewhere mid-edit shouldn't wipe what's typed
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  return (
    <BottomSheet open={open} onClose={onClose} labelledBy="quiet-title">
      <SheetHeader id="quiet-title" title="Quiet hours" detail="Nothing arrives between these times" onClose={onClose} />
      <SheetBody className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-2">
          <span className={labelClass}>From</span>
          <input type="time" value={start} onChange={e => setStart(e.target.value)} className={dateFieldClass()} />
        </label>
        <label className="flex flex-col gap-2">
          <span className={labelClass}>Until</span>
          <input type="time" value={end} onChange={e => setEnd(e.target.value)} className={dateFieldClass()} />
        </label>
      </SheetBody>
      <SheetFooter>
        <Button className="w-full" disabled={!start || !end} onClick={() => onSave(start, end)}>
          Save
        </Button>
      </SheetFooter>
    </BottomSheet>
  );
};

const NotifySettings: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  const prefs = useNotifyPrefs();
  const [busy, setBusy] = useState(false);
  const [quietOpen, setQuietOpen] = useState(false);
  const [editing, setEditing] = useState<Setting | null>(null);
  const { addToast } = useToast();

  const support = notifySupport();
  const permission = permissionState();
  const blocked = permission === 'denied';
  const on = prefs.enabled && permission === 'granted';

  const flipAll = async (next: boolean) => {
    if (!next) {
      await turnOffNotifications();
      return;
    }
    setBusy(true);
    const result = await turnOnNotifications();
    setBusy(false);
    if (result === 'denied') {
      addToast({ type: 'info', title: 'Reminders are blocked', description: 'Allow notifications for trackah in your browser settings, then try again' });
    }
  };

  const set = (patch: Partial<NotifyPrefs>) => saveNotifyPrefs({ ...prefs, ...patch });

  const note =
    support === 'install-first'
      ? 'On iPhone, reminders work once trackah is on your Home Screen: tap Share, then Add to Home Screen, and open it from there.'
      : support === 'unsupported'
        ? 'This browser can’t show reminders.'
        : blocked
          ? 'Notifications are blocked for trackah. Allow them in your browser or phone settings to turn reminders on.'
          : null;

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-col gap-2 -ml-1 pt-1">
        <button onClick={onBack} className="self-start h-11 pr-3 flex items-center gap-0.5 text-blue-700 text-base font-semibold">
          <ChevronLeft size={22} aria-hidden="true" />
          Settings
        </button>
        <h1 className="px-2 font-display text-[28px] leading-tight font-bold tracking-[-0.02em] text-ink">Notifications</h1>
      </header>

      <div className="bg-white border border-hair rounded-card shadow-card">
        <div className="min-h-[76px] pl-5 pr-4 py-3.5 flex items-center gap-3.5">
          <span className="w-10 h-10 shrink-0 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center" aria-hidden="true">
            <Bell size={20} />
          </span>
          <span className="flex-1 flex flex-col gap-0.5">
            <span id="notify-all" className="text-base font-semibold text-ink">Allow notifications</span>
            <span className="text-sm text-gray-600">{busy ? 'Asking your phone…' : on ? 'On for this phone' : 'Off. You won’t get any reminders.'}</span>
          </span>
          <Switch checked={on} onChange={flipAll} labelledBy="notify-all" disabled={busy || support !== 'supported' || blocked} />
        </div>
        {note && <p className="mx-5 mb-4 -mt-1 px-3 py-2.5 rounded-xl bg-amber-50 text-sm leading-snug text-amber-900">{note}</p>}
      </div>

      {GROUPS.map(group => (
        <section key={group.title} className="flex flex-col gap-2.5">
          <h2 className="px-2 text-[13px] font-bold uppercase tracking-[0.04em] text-gray-600">{group.title}</h2>
          <div className="bg-white border border-hair rounded-list overflow-hidden divide-y divide-gray-100">
            {group.rows.map(row => (
              <React.Fragment key={row.key}>
                <div className="min-h-[72px] pl-5 pr-4 py-3.5 flex items-center gap-3.5">
                  <span className="flex-1 flex flex-col gap-0.5">
                    <span id={`notify-${row.key}`} className="text-base font-semibold text-ink">{row.title}</span>
                    <span className="text-sm leading-snug text-gray-600">{row.detail(prefs)}</span>
                  </span>
                  <Switch checked={on && prefs[row.key]} onChange={value => set({ [row.key]: value })} labelledBy={`notify-${row.key}`} disabled={!on} />
                </div>
                {row.setting && on && prefs[row.key] && (
                  <button
                    onClick={() => setEditing(row.setting!)}
                    className="w-full min-h-[56px] pl-5 pr-4 py-3 flex items-center gap-3.5 text-left hover:bg-gray-50 active:!scale-100"
                  >
                    <span className="flex-1 text-[15px] text-gray-700">{SETTING_ROW[row.setting].label}</span>
                    <span className="text-[15px] font-semibold text-blue-700 tabular-nums">{SETTING_ROW[row.setting].value(prefs)}</span>
                    <ChevronRight size={18} className="text-gray-400" aria-hidden="true" />
                  </button>
                )}
              </React.Fragment>
            ))}
          </div>
        </section>
      ))}

      <section className="flex flex-col gap-2.5">
        <h2 className="px-2 text-[13px] font-bold uppercase tracking-[0.04em] text-gray-600">Quiet hours</h2>
        <button
          onClick={() => setQuietOpen(true)}
          className="min-h-[64px] pl-5 pr-4 py-3 bg-white border border-hair rounded-list flex items-center gap-3.5 text-left hover:bg-gray-50 active:!scale-100"
        >
          <span className="flex-1 text-base font-semibold text-ink">No notifications</span>
          <span className="text-[15px] text-gray-600 tabular-nums">
            {formatClock(prefs.quietStart)} – {formatClock(prefs.quietEnd)}
          </span>
          <ChevronRight size={18} className="text-gray-400" aria-hidden="true" />
        </button>
      </section>

      <ReminderTimeSheet
        open={editing === 'fieldDayTime'}
        value={prefs.fieldDayTime}
        onClose={() => setEditing(null)}
        onSave={fieldDayTime => {
          set({ fieldDayTime });
          setEditing(null);
        }}
      />
      <TimerHoursSheet
        open={editing === 'timerHours'}
        value={prefs.timerHours}
        onClose={() => setEditing(null)}
        onSave={timerHours => {
          set({ timerHours });
          setEditing(null);
        }}
      />

      <QuietHoursSheet
        open={quietOpen}
        prefs={prefs}
        onClose={() => setQuietOpen(false)}
        onSave={(quietStart, quietEnd) => {
          set({ quietStart, quietEnd });
          setQuietOpen(false);
        }}
      />
    </div>
  );
};

export default NotifySettings;
