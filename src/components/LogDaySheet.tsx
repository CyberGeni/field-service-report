import React, { useEffect, useRef, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { PersonStatus, ServiceActivity, ServiceRecord } from '../types';
import { ActivityMeta, getActivityMeta, isCreditActivity } from '../utils/activityTypes';
import { formatHoursMinutesTight } from '../utils/dateUtils';
import { parseLocalDate } from '../utils/people';
import { useStudents } from '../hooks/useStudents';
import { useToast } from './ui/toast';
import BottomSheet, { SheetBody, SheetFooter, SheetHeader } from './ui/BottomSheet';
import TimeStepper from './ui/Stepper';
import TypeTiles from './ui/TypeTiles';
import Segmented from './ui/Segmented';
import NativeSelect from './ui/NativeSelect';
import { fieldClass, labelClass } from './ui/Button';
import { PersonAvatar } from './people/PersonBits';

interface LogDaySheetProps {
  open: boolean;
  onClose: () => void;
  onSave: (record: ServiceRecord) => void | Promise<void>;
  onDelete?: (id: string) => void | Promise<void>;
  // YYYY-MM-DD
  date: string;
  existingRecords: ServiceRecord[];
  // Which kinds of time this user may log - volunteer credit only for volunteers
  activities: ActivityMeta[];
}

interface PersonEntry {
  entryId: string;
  // Set when editing a call already saved for this day
  visitId?: string;
  personId: string;
  placeStopped: string;
  notes: string;
  isNew: boolean;
  newName: string;
  newAddress: string;
  newStatus: PersonStatus;
}

const blankEntry = (): PersonEntry => ({
  entryId: crypto.randomUUID(),
  personId: '',
  placeStopped: '',
  notes: '',
  isNew: false,
  newName: '',
  newAddress: '',
  newStatus: 'study'
});

// An address is there to tell two people with the same name apart, and the start of
// it does that. In full it makes the picker's options run on far past the field.
const ADDRESS_IN_OPTION = 28;
const personOptionLabel = (person: { name: string; address?: string | null }) => {
  const address = (person.address ?? '').trim();
  if (!address) return person.name;
  const short = address.length > ADDRESS_IN_OPTION ? `${address.slice(0, ADDRESS_IN_OPTION).trimEnd()}…` : address;
  return `${person.name} — ${short}`;
};

/**
 * Log or change the time on one day that has already happened, and who was visited.
 *
 * Each kind of time is its own record, so picking a kind loads what that kind already
 * holds for the day; the tiles carry a dot for every kind with time on it. People
 * visited belong to the day, not to one kind, and stay put while switching.
 */
const LogDaySheet: React.FC<LogDaySheetProps> = ({ open, onClose, onSave, onDelete, date, existingRecords, activities }) => {
  const { addToast } = useToast();
  const { students, saveStudent, saveStudentVisit, updateStudentVisit, deleteStudentVisit, loadVisitsByDate } = useStudents();
  const [type, setType] = useState<ServiceActivity>('h2h');
  const [minutes, setMinutes] = useState(0);
  const [notes, setNotes] = useState('');
  const [entries, setEntries] = useState<PersonEntry[]>([]);
  const [removedVisitIds, setRemovedVisitIds] = useState<string[]>([]);
  const [loadingVisits, setLoadingVisits] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [entryErrors, setEntryErrors] = useState<Record<string, string>>({});
  // Closing clears nothing, so the sheet slides away with the day it was showing
  const shownDate = useRef(date);
  if (open) shownDate.current = date;
  const day = shownDate.current;

  const loadType = (next: ServiceActivity) => {
    const existing = existingRecords.find(record => record.type === next);
    setType(next);
    setMinutes(existing ? existing.hours * 60 + existing.minutes : 0);
    setNotes(existing?.notes ?? '');
    setError('');
  };

  useEffect(() => {
    if (!open) return;
    // Open on whichever kind already has time, so a day holding only a credit opens
    // on that credit rather than on an empty field service form
    const logged = activities.find(activity => existingRecords.some(record => record.type === activity.id));
    loadType(logged?.id ?? 'h2h');
    setSaving(false);
    setRemovedVisitIds([]);
    setEntryErrors({});
    setLoadingVisits(true);
    loadVisitsByDate(date)
      .then(visits =>
        setEntries(
          visits.map(visit => ({
            ...blankEntry(),
            visitId: visit.id,
            personId: visit.student_id,
            placeStopped: visit.place_stopped ?? '',
            notes: visit.notes ?? ''
          }))
        )
      )
      .catch(() => setEntries([]))
      .finally(() => setLoadingVisits(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const updateEntry = (entryId: string, updates: Partial<PersonEntry>) => {
    setEntries(prev => prev.map(entry => (entry.entryId === entryId ? { ...entry, ...updates } : entry)));
    setEntryErrors(prev => {
      if (!prev[entryId]) return prev;
      const next = { ...prev };
      delete next[entryId];
      return next;
    });
  };

  const removeEntry = (entryId: string) => {
    const entry = entries.find(candidate => candidate.entryId === entryId);
    if (entry?.visitId) setRemovedVisitIds(ids => [...ids, entry.visitId!]);
    setEntries(prev => prev.filter(candidate => candidate.entryId !== entryId));
  };

  const existingRecord = existingRecords.find(record => record.type === type);
  const credit = isCreditActivity(type);
  const meta = getActivityMeta(type);

  const handleSave = async () => {
    // A credit is not a visit to anyone, so nothing new is recorded against it;
    // removals stay, since those were an explicit action
    const live = credit ? [] : entries.filter(entry => entry.visitId || entry.personId || entry.isNew);

    const problems: Record<string, string> = {};
    for (const entry of live) {
      if (entry.visitId) continue;
      if (entry.isNew && !entry.newName.trim()) problems[entry.entryId] = 'Add their name, or remove this person';
      if (!entry.isNew && !entry.personId) problems[entry.entryId] = 'Pick who you visited, or remove this person';
    }
    if (Object.keys(problems).length > 0) {
      setEntryErrors(problems);
      return;
    }
    // Only a new entry needs time: an existing one may be cleared on purpose to
    // delete it while the day's visits are kept
    if (minutes === 0 && live.some(entry => !entry.visitId) && !existingRecord) {
      setError('Add the time you spent before saving');
      return;
    }

    setSaving(true);
    try {
      if (minutes === 0 && existingRecord && onDelete) {
        await onDelete(existingRecord.id);
      } else if (minutes > 0) {
        await onSave({
          id: existingRecord?.id ?? crypto.randomUUID(),
          date: day,
          hours: Math.floor(minutes / 60),
          minutes: minutes % 60,
          type,
          notes: notes.trim() || undefined
        });
      }

      for (const visitId of removedVisitIds) {
        try {
          await deleteStudentVisit(visitId, { silent: true });
        } catch (err) {
          console.error('Failed to delete visit:', err);
        }
      }

      let added = 0;
      let created = 0;
      for (const entry of live) {
        try {
          let personId = entry.personId;
          if (entry.isNew) {
            const person = await saveStudent(
              {
                name: entry.newName.trim(),
                address: entry.newAddress.trim(),
                date_met: day,
                publication_left: '',
                place_stopped: entry.placeStopped.trim(),
                last_visit_date: day,
                last_study_notes: entry.notes.trim(),
                status: entry.newStatus,
                preferred_days: []
              },
              { silent: true }
            );
            personId = person.id;
            created++;
          }
          if (!personId) continue;
          if (entry.visitId) {
            await updateStudentVisit(
              entry.visitId,
              { place_stopped: entry.placeStopped.trim() || undefined, notes: entry.notes.trim() || undefined },
              { silent: true }
            );
          } else {
            await saveStudentVisit(
              { student_id: personId, visit_date: day, place_stopped: entry.placeStopped.trim() || undefined, notes: entry.notes.trim() || undefined },
              { silent: true }
            );
            added++;
          }
        } catch (err) {
          console.error('Failed to save visit:', err);
        }
      }

      // One message for the whole save, however many things it touched
      const parts: string[] = [];
      if (minutes > 0) parts.push(`${formatHoursMinutesTight(minutes / 60)} of ${meta.label.toLowerCase()}`);
      else if (existingRecord) parts.push(`${meta.label} removed`);
      if (added > 0) parts.push(`${added} visit${added > 1 ? 's' : ''}`);
      if (created > 0) parts.push(`${created} new ${created > 1 ? 'people' : 'person'} added to People`);
      if (removedVisitIds.length > 0) parts.push(`${removedVisitIds.length} visit${removedVisitIds.length > 1 ? 's' : ''} removed`);
      addToast({
        type: 'success',
        title: existingRecord ? 'Day updated' : 'Day logged',
        description: parts.length > 0 ? parts.join(' · ') : 'Nothing changed'
      });
      onClose();
    } catch {
      addToast({ type: 'error', title: 'Could not save', description: 'The day was not saved. Try again.' });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!existingRecord || !onDelete) return;
    setSaving(true);
    try {
      await onDelete(existingRecord.id);
      addToast({ type: 'success', title: `${meta.label} removed`, description: 'Taken off this day' });
      onClose();
    } catch {
      addToast({ type: 'error', title: 'Could not delete', description: 'The entry is still there. Try again.' });
    } finally {
      setSaving(false);
    }
  };

  const preaching = activities.filter(activity => activity.group === 'preaching').map(activity => activity.id);
  const credits = activities.filter(activity => activity.group === 'credit').map(activity => activity.id);
  const logged = existingRecords.map(record => record.type);
  const dayLabel = day ? parseLocalDate(day).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }) : '';
  const summary = existingRecords.length
    ? existingRecords.map(record => `${getActivityMeta(record.type).label} ${formatHoursMinutesTight(record.hours + record.minutes / 60)}`).join(' · ') + ' logged'
    : 'Nothing logged yet';

  return (
    <BottomSheet open={open} onClose={onClose} labelledBy="log-day-title">
      <SheetHeader id="log-day-title" title={dayLabel} detail={summary} onClose={onClose} />

      <SheetBody className="pt-5 flex flex-col gap-7">
        <fieldset className="flex flex-col gap-3" disabled={saving}>
          <legend className={`${labelClass} mb-2.5`}>Type of service</legend>
          <TypeTiles label="Type of service" types={preaching} value={type} onChange={loadType} logged={logged} />
          {credits.length > 0 && (
            <>
              <span className="mt-1.5 text-[13px] font-semibold text-gray-600">Hour credit</span>
              <TypeTiles label="Hour credit" types={credits} value={type} onChange={loadType} logged={logged} />
            </>
          )}
        </fieldset>

        <div className="flex flex-col gap-3.5">
          <span id="log-day-time" className={labelClass}>Time</span>
          {meta.hint && <p className="-mt-2 text-[13px] text-gray-600">{meta.hint}</p>}
          {/* A school credit is 30 hours in one go, so the day's cap only applies to
              time that was actually spent */}
          <TimeStepper
            value={minutes}
            onChange={value => {
              setMinutes(value);
              setError('');
            }}
            max={credit ? 999 * 60 : 24 * 60}
            label="Time"
            labelledBy="log-day-time"
          />
          {error && <p role="alert" className="text-[13px] text-red-700">{error}</p>}
        </div>

        <label className="flex flex-col gap-3">
          <span className={labelClass}>
            Notes <span className="font-normal text-gray-600">(optional)</span>
          </span>
          <textarea
            rows={2}
            value={notes}
            onChange={e => setNotes(e.target.value)}
            disabled={saving}
            placeholder={credit ? `What this ${meta.label.toLowerCase()} was for` : 'Anything to remember about the day'}
            className="w-full px-[18px] py-4 border border-gray-200 rounded-control bg-white text-base text-ink placeholder:text-gray-500 resize-none focus:border-blue-600 focus:ring-4 focus:ring-blue-600/10"
          />
        </label>

        {!credit && (
          <div className="flex flex-col gap-3.5">
            <span className={labelClass}>People visited</span>
            {loadingVisits ? (
              <p className="py-3 text-sm text-gray-600" role="status">Loading visits…</p>
            ) : (
              entries.map(entry => {
                const person = students.find(candidate => candidate.id === entry.personId);
                const problem = entryErrors[entry.entryId];
                return (
                  <div key={entry.entryId} className="border border-gray-200 rounded-[18px] p-[18px] flex flex-col gap-4">
                    {entry.visitId && person ? (
                      <div className="flex items-center gap-3">
                        <PersonAvatar status={person.status} />
                        <span className="flex-1 min-w-0 flex flex-col">
                          <span className="text-base font-semibold text-ink truncate">{person.name}</span>
                          <span className="text-[13px] text-gray-600">{person.status === 'study' ? 'Bible study' : 'Return visit'}</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => removeEntry(entry.entryId)}
                          aria-label={`Remove ${person.name}`}
                          className="w-10 h-10 rounded-full flex items-center justify-center text-gray-500 hover:bg-gray-100"
                        >
                          <X size={18} aria-hidden="true" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-col gap-3">
                        <div className="flex items-center justify-between gap-3">
                          <Segmented<'existing' | 'new'>
                            label="Who"
                            size="sm"
                            className="flex-1"
                            value={entry.isNew ? 'new' : 'existing'}
                            onChange={choice => updateEntry(entry.entryId, { isNew: choice === 'new', personId: '' })}
                            options={[
                              { value: 'existing', label: 'In People' },
                              { value: 'new', label: 'Someone new' }
                            ]}
                          />
                          <button
                            type="button"
                            onClick={() => removeEntry(entry.entryId)}
                            aria-label="Remove this person"
                            className="w-10 h-10 shrink-0 rounded-full flex items-center justify-center text-gray-500 hover:bg-gray-100"
                          >
                            <X size={18} aria-hidden="true" />
                          </button>
                        </div>
                        {entry.isNew ? (
                          <>
                            <Segmented<PersonStatus>
                              label="They are"
                              size="sm"
                              value={entry.newStatus}
                              onChange={status => updateEntry(entry.entryId, { newStatus: status })}
                              activeClassName={entry.newStatus === 'study' ? 'text-purple-700' : 'text-blue-700'}
                              options={[
                                { value: 'return_visit', label: 'Return visit' },
                                { value: 'study', label: 'Bible study' }
                              ]}
                            />
                            <input
                              aria-label="Name"
                              value={entry.newName}
                              placeholder="Name"
                              onChange={e => updateEntry(entry.entryId, { newName: e.target.value })}
                              className={fieldClass(Boolean(problem) && !entry.newName.trim(), 'h-12 border-gray-200')}
                            />
                            <input
                              aria-label="Address (optional)"
                              value={entry.newAddress}
                              placeholder="Address (optional)"
                              onChange={e => updateEntry(entry.entryId, { newAddress: e.target.value })}
                              className={fieldClass(false, 'h-12 border-gray-200')}
                            />
                          </>
                        ) : (
                          <NativeSelect
                            aria-label="Who you visited"
                            value={entry.personId}
                            onChange={e => updateEntry(entry.entryId, { personId: e.target.value })}
                            className={fieldClass(Boolean(problem), 'h-12 border-gray-200')}
                          >
                            <option value="">Pick someone…</option>
                            {students.map(candidate => (
                              <option key={candidate.id} value={candidate.id}>
                                {personOptionLabel(candidate)}
                              </option>
                            ))}
                          </NativeSelect>
                        )}
                        {problem && <p role="alert" className="text-[13px] text-red-700">{problem}</p>}
                      </div>
                    )}
                    <label className="flex flex-col gap-2">
                      <span className="text-[13px] font-semibold text-gray-600">Where you stopped</span>
                      <input
                        value={entry.placeStopped}
                        onChange={e => updateEntry(entry.entryId, { placeStopped: e.target.value })}
                        placeholder="e.g. Lesson 12, point 3"
                        className={fieldClass(false, 'h-12 bg-gray-50 border-gray-200')}
                      />
                    </label>
                    <label className="flex flex-col gap-2">
                      <span className="text-[13px] font-semibold text-gray-600">Visit notes</span>
                      <input
                        value={entry.notes}
                        onChange={e => updateEntry(entry.entryId, { notes: e.target.value })}
                        placeholder="How did it go?"
                        className={fieldClass(false, 'h-12 bg-gray-50 border-gray-200')}
                      />
                    </label>
                  </div>
                );
              })
            )}
            <button
              type="button"
              onClick={() => setEntries(prev => [...prev, blankEntry()])}
              disabled={saving || loadingVisits}
              className="h-12 border border-dashed border-blue-300 rounded-control bg-white text-blue-700 text-[15px] font-semibold flex items-center justify-center gap-2.5 hover:bg-blue-50 disabled:opacity-50"
            >
              <Plus size={18} aria-hidden="true" />
              Add a person
            </button>
          </div>
        )}
      </SheetBody>

      <SheetFooter className="flex gap-3">
        {existingRecord && onDelete && (
          <button
            type="button"
            onClick={handleDelete}
            disabled={saving}
            aria-label={`Delete this day's ${meta.label.toLowerCase()}`}
            className="w-[52px] h-[52px] shrink-0 border border-red-200 rounded-control bg-white text-red-600 flex items-center justify-center hover:bg-red-50 disabled:opacity-50"
          >
            <Trash2 size={20} aria-hidden="true" />
          </button>
        )}
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="flex-1 h-[52px] rounded-control bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white text-base font-semibold flex items-center justify-center"
        >
          {saving ? (
            <span className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" aria-label="Saving" />
          ) : existingRecord ? (
            'Save changes'
          ) : (
            'Save'
          )}
        </button>
      </SheetFooter>
    </BottomSheet>
  );
};

export default LogDaySheet;
