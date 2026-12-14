import React, { useEffect, useState } from 'react';
import { useNotifyPrefs } from '../../hooks/useNotifyPrefs';
import { Bell, ChevronLeft, ChevronRight } from 'lucide-react';
import Switch from '../ui/Switch';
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

const GROUPS: { title: string; rows: { key: PrefKey; title: string; detail: string }[] }[] = [
  {
    title: 'Your day',
    rows: [
      { key: 'fieldDay', title: 'Field day reminder', detail: 'At 8:00 am on field days, with today’s plan' },
      { key: 'timer', title: 'Timer still running', detail: 'If it’s been going for 6 hours' }
    ]
  },
  {
    title: 'People',
    rows: [
      { key: 'visits', title: 'Return visits due', detail: 'The morning of the day they’re due' },
      { key: 'studies', title: 'Bible studies', detail: 'An hour before the usual time' }
    ]
  },
  {
    title: 'Your month',
    rows: [
      { key: 'behind', title: 'Falling behind', detail: 'Sunday evening, only when you’re behind' },
      { key: 'report', title: 'Report reminder', detail: 'On the 1st, until you mark it sent' }
    ]
  }
];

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
    <div className="flex flex-col gap-8">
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
        <section key={group.title} className="flex flex-col gap-3">
          <h2 className="px-2 text-[13px] font-bold uppercase tracking-[0.04em] text-gray-600">{group.title}</h2>
          <div className="bg-white border border-hair rounded-list overflow-hidden divide-y divide-gray-100">
            {group.rows.map(row => (
              <div key={row.key} className="min-h-[72px] pl-5 pr-4 py-3.5 flex items-center gap-3.5">
                <span className="flex-1 flex flex-col gap-0.5">
                  <span id={`notify-${row.key}`} className="text-base font-semibold text-ink">{row.title}</span>
                  <span className="text-sm leading-snug text-gray-600">{row.detail}</span>
                </span>
                <Switch checked={on && prefs[row.key]} onChange={value => set({ [row.key]: value })} labelledBy={`notify-${row.key}`} disabled={!on} />
              </div>
            ))}
          </div>
        </section>
      ))}

      <section className="flex flex-col gap-3">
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
