import React, { useEffect, useState } from 'react';
import { Profile, ServiceActivity, ServiceRecord } from '../types';
import { getAvailableActivities } from '../utils/activityTypes';
import { formatHoursMinutesTight, getDateString, getMonthName } from '../utils/dateUtils';
import { useToast } from './ui/toast';
import BottomSheet, { SheetBody, SheetFooter, SheetHeader } from './ui/BottomSheet';
import TimeStepper from './ui/Stepper';
import DateRow from './ui/DateRow';
import { fieldClass, labelClass } from './ui/Button';

interface CreditSheetProps {
  isOpen: boolean;
  onClose: () => void;
  profile?: Profile | null;
  onSaveRecord: (record: ServiceRecord) => void;
  // The month's hour target, named in the subtitle when there is one
  monthlyTarget?: number;
}

// Each credit's own colours and words: emerald for volunteer, amber for school
const KIND: Record<string, { label: string; sub: string; on: string; subOn: string; placeholder: string; saveAs: string; start: number }> = {
  volunteer: {
    label: 'Volunteer',
    sub: 'Building, relief and similar work',
    on: 'border-2 border-emerald-600 bg-emerald-50 text-emerald-800',
    subOn: 'text-emerald-800',
    placeholder: 'e.g. Kingdom Hall renovation',
    saveAs: 'volunteer work',
    start: 0
  },
  school: {
    label: 'School',
    sub: 'Days at pioneer school',
    on: 'border-2 border-amber-600 bg-amber-50 text-amber-800',
    subOn: 'text-amber-800',
    placeholder: 'e.g. Pioneer school, day 2',
    saveAs: 'pioneer school',
    start: 0
  }
};

/**
 * Log hours that were awarded rather than worked.
 *
 * There is no timer here on purpose: a school credit or a volunteer assignment
 * arrives as a figure someone hands you, so the only things to capture are how many
 * hours and which day they belong to. Only the credits this user can be given are
 * offered - school to regular pioneers, volunteer to those who have said they do it.
 */
const CreditSheet: React.FC<CreditSheetProps> = ({ isOpen, onClose, profile, onSaveRecord, monthlyTarget }) => {
  const { addToast } = useToast();
  // Volunteer first: it is the one logged week to week
  const kinds = getAvailableActivities(profile)
    .filter(activity => !activity.timed)
    .sort((a, b) => (a.id === 'volunteer' ? -1 : b.id === 'volunteer' ? 1 : 0));
  // Set from the start, so the sheet has something to show on its very first frame
  const [kind, setKind] = useState<ServiceActivity | null>(() => kinds[0]?.id ?? null);
  const [minutes, setMinutes] = useState(0);
  const [date, setDate] = useState(() => getDateString(new Date()));
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setKind(kinds[0]?.id ?? null);
    setMinutes(0);
    setDate(getDateString(new Date()));
    setNote('');
    setError('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // Nobody without a credit to log is offered this sheet in the first place
  if (!kind) return null;

  const words = KIND[kind];

  const handleSave = () => {
    if (minutes === 0) {
      setError('Add how much time you were credited');
      return;
    }
    if (!date) {
      setError('Pick the date this credit was given');
      return;
    }
    const hours = Math.floor(minutes / 60);
    onSaveRecord({
      id: crypto.randomUUID(),
      date,
      hours,
      minutes: minutes % 60,
      type: kind,
      notes: note.trim() || undefined
    });
    addToast({
      type: 'success',
      title: `${words.label} time logged`,
      description: `${formatHoursMinutesTight(minutes / 60)} added to ${getMonthName(date.slice(0, 7))}`
    });
    onClose();
  };

  return (
    <BottomSheet open={isOpen} onClose={onClose} labelledBy="credit-title">
      <SheetHeader
        id="credit-title"
        title="Log hour credit"
        detail={monthlyTarget ? `Time that counts toward your ${monthlyTarget}h` : 'Time that counts toward your hours'}
        onClose={onClose}
      />

      <SheetBody className="pt-5 flex flex-col gap-7">
        {kinds.length > 1 && (
          <div role="radiogroup" aria-label="Kind of credit" className="grid grid-cols-2 gap-2.5">
            {kinds.map(({ id }) => {
              const on = kind === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => setKind(id)}
                  className={`min-h-[72px] px-3 py-2.5 rounded-control flex flex-col items-start justify-center gap-0.5 text-left ${
                    on ? KIND[id].on : 'border border-gray-200 bg-white text-ink'
                  }`}
                >
                  <span className="text-base font-semibold">{KIND[id].label}</span>
                  <span className={`text-[13px] leading-snug ${on ? KIND[id].subOn : 'text-gray-600'}`}>{KIND[id].sub}</span>
                </button>
              );
            })}
          </div>
        )}

        <DateRow id="credit-date" label="Date" value={date} onChange={setDate} />

        <div className="flex flex-col gap-3.5">
          <span id="credit-time-label" className={labelClass}>Time</span>
          <TimeStepper value={minutes} onChange={value => { setMinutes(value); setError(''); }} max={999 * 60} label="Time credited" labelledBy="credit-time-label" />
          {error && <p role="alert" className="text-[13px] text-red-700">{error}</p>}
        </div>

        <label className="flex flex-col gap-3">
          <span className={labelClass}>
            Note <span className="font-normal text-gray-600">(optional)</span>
          </span>
          <input value={note} onChange={e => setNote(e.target.value)} placeholder={words.placeholder} className={fieldClass(false, 'border-gray-200')} />
        </label>
      </SheetBody>

      <SheetFooter>
        <button type="button" onClick={handleSave} className="w-full h-[52px] rounded-control bg-blue-600 hover:bg-blue-700 text-white text-base font-semibold">
          {minutes > 0 ? `Save ${formatHoursMinutesTight(minutes / 60)} of ${words.saveAs}` : 'Save'}
        </button>
      </SheetFooter>
    </BottomSheet>
  );
};

export default CreditSheet;
