import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  BookOpen,
  CalendarClock,
  ChevronRight,
  Clock,
  GraduationCap,
  Map as MapIcon,
  MapPin,
  Move,
  NotebookPen,
  Pencil,
  Plus,
  Search,
  Trash2,
  Users
} from 'lucide-react';
import { PersonStatus, Student, StudentVisit } from '../types';
import { useStudents } from '../hooks/useStudents';
import { getDateString } from '../utils/dateUtils';
import {
  formatPreferredDays,
  formatShortDate,
  getDueReason,
  getPersonStatus,
  parseLocalDate,
  statusToneClass,
  timeSince
} from '../utils/people';
import PersonSheet from './people/PersonSheet';
import VisitSheet from './people/VisitSheet';
import { PersonAvatar, PersonPhoto, PhotoField } from './people/PersonBits';
import { useToast } from './ui/toast';
import Dialog from './ui/Dialog';
import Segmented from './ui/Segmented';
import PinMap from './ui/PinMap';
import { directionsUrl, dropPinHere, PinError, PIN_ERROR_TEXT } from '../utils/location';
import { dur, ease, spring } from '../lib/motion';
import { PageHeader } from './ui/Card';

// Read as local calendar days: `new Date('2026-11-26')` is UTC midnight, which west
// of UTC is still the 25th and would print as the day before
const formatDayMonth = (date: string) =>
  parseLocalDate(date).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });

const formatVisitDate = (date: string) =>
  parseLocalDate(date).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

const kindLabel = (status: PersonStatus) => (status === 'study' ? 'Bible study' : 'Return visit');

/** "Wed & Sat · evening", or null when they gave no days or time. */
const describeAvailability = (person: Student): string | null => {
  const days = formatPreferredDays(person.preferred_days);
  const time = person.preferred_time?.toLowerCase();
  if (days && time) return `${days} · ${time}`;
  return days ?? (time ? `Best in the ${time}` : null);
};

// ── Delete ───────────────────────────────────────────────────────────────────

const DeleteConfirmModal: React.FC<{ person: Student | null; onClose: () => void; onConfirm: () => void }> = ({
  person,
  onClose,
  onConfirm
}) => {
  // Shown until the dialog has finished fading out, after `person` is cleared
  const last = useRef(person);
  if (person) last.current = person;
  const shown = person ?? last.current;
  return (
    <Dialog open={person !== null} onClose={onClose} role="alertdialog" labelledBy="delete-title" className="max-w-sm p-6">
      {shown && (
        <>
        <h3 id="delete-title" className="font-display text-xl font-bold text-ink mb-2">Delete {shown.name}?</h3>
        <p className="text-[15px] text-gray-600 mb-6 leading-snug">
          Their details, pin and every visit recorded with them go too. This can’t be undone.
        </p>
        <div className="flex gap-3">
          <button onClick={onClose} className="flex-1 bg-page hover:bg-gray-200 text-ink h-12 rounded-control font-semibold">Cancel</button>
          <button onClick={onConfirm} className="flex-1 bg-red-600 hover:bg-red-700 text-white h-12 rounded-control font-semibold">Delete</button>
        </div>
        </>
      )}
    </Dialog>
  );
};

// ── One person ───────────────────────────────────────────────────────────────

interface PersonDetailsProps {
  person: Student;
  onBack: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onRecordVisit: () => void;
  onEditVisit: (visit: StudentVisit) => void;
}

const InfoRow: React.FC<{ icon: React.ReactNode; label: string; children: React.ReactNode }> = ({ icon, label, children }) => (
  <div className="min-h-[56px] px-[18px] py-3.5 flex items-center gap-3.5">
    <span className="w-9 h-9 shrink-0 rounded-chip bg-page text-gray-600 flex items-center justify-center" aria-hidden="true">{icon}</span>
    <span className="flex-1 min-w-0 flex flex-col gap-px">
      <span className="text-[13px] text-gray-600">{label}</span>
      <span className="text-base text-ink leading-snug break-words whitespace-pre-line">{children}</span>
    </span>
  </div>
);

const PersonDetails: React.FC<PersonDetailsProps> = ({ person, onBack, onEdit, onDelete, onRecordVisit, onEditVisit }) => {
  const { visits, updateStudent, setPhoto, removePhoto } = useStudents();
  const { addToast } = useToast();
  const today = getDateString(new Date());
  const isStudy = person.status === 'study';
  const theirVisits = useMemo(
    () =>
      visits
        .filter(visit => visit.student_id === person.id)
        .sort((a, b) => b.visit_date.localeCompare(a.visit_date) || b.created_at.localeCompare(a.created_at)),
    [visits, person.id]
  );

  const reason = getDueReason(person, today);
  const availability = describeAvailability(person);
  const since = timeSince(person.last_visit_date, today);

  // The box at the top says whether to go today, and why - or when they are next due
  const dueBox =
    reason === 'overdue'
      ? { tone: 'bg-amber-50 text-amber-800', text: `Overdue · was due ${formatShortDate(person.next_visit_date!)}` }
      : reason === 'promised'
        ? { tone: 'bg-blue-50 text-blue-800', text: 'Due today · they asked you to come back today' }
        : reason === 'usualDay'
          ? { tone: 'bg-blue-50 text-blue-800', text: `Due today · usually home today${person.preferred_time ? `, ${person.preferred_time.toLowerCase()}` : ''}` }
          : person.next_visit_date && person.next_visit_date > today
            ? { tone: 'bg-gray-50 text-gray-700', text: `Next visit ${formatShortDate(person.next_visit_date)}` }
            : null;

  const startStudy = async () => {
    await updateStudent(person.id, { status: 'study' }, { silent: true });
    addToast({ type: 'success', title: 'Study started', description: `${person.name} is now one of your Bible studies` });
  };

  const takePhoto = async (file: File) => {
    try {
      await setPhoto(person.id, file);
    } catch (err) {
      console.error('Could not save photo:', err);
      addToast({ type: 'error', title: 'Photo not saved', description: 'That photo could not be used. Please try another.' });
    }
  };

  // Moving the pin: drag the map, then keep or cancel; or drop a new one from here
  const [moving, setMoving] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const pin = person.location ?? null;
  const savePin = async (next: Student['location']) => {
    await updateStudent(person.id, { location: next }, { silent: true });
    setMoving(null);
  };
  const dropPin = async () => {
    setLocating(true);
    try {
      await savePin(await dropPinHere());
      addToast({ type: 'success', title: 'Pin dropped', description: `${person.name}’s door is on the map` });
    } catch (reason) {
      addToast({ type: 'error', title: 'No pin dropped', description: PIN_ERROR_TEXT[(reason as PinError) in PIN_ERROR_TEXT ? (reason as PinError) : 'unavailable'] });
    } finally {
      setLocating(false);
    }
  };

  const lastVisitNote = theirVisits[0];

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between -mx-2 pt-1">
        <button onClick={onBack} aria-label="Back to people" className="w-11 h-11 flex items-center justify-center rounded-full text-gray-700 hover:bg-gray-200">
          <ArrowLeft size={22} />
        </button>
        <button onClick={onDelete} aria-label={`Delete ${person.name}`} className="w-11 h-11 flex items-center justify-center rounded-full text-red-600 hover:bg-red-50">
          <Trash2 size={20} />
        </button>
      </div>

      <div className="flex items-start gap-3.5 px-1 -mt-2">
        <PersonAvatar status={person.status} size="lg" />
        <div className="min-w-0 flex flex-col gap-0.5 pt-1">
          <h1 className="font-display text-[26px] leading-tight font-bold tracking-[-0.02em] text-ink break-words">{person.name}</h1>
          <span className="text-sm text-gray-600">
            {kindLabel(person.status)} · met {formatDayMonth(person.date_met)}
            {since && ` · last seen ${since}`}
          </span>
        </div>
      </div>

      {/* What to do and when, first */}
      {dueBox && (
        <p className={`min-h-[44px] px-3 py-2.5 rounded-xl flex items-center gap-3 text-[15px] font-semibold ${dueBox.tone}`}>
          <CalendarClock size={18} className="shrink-0" aria-hidden="true" />
          {dueBox.text}
        </p>
      )}

      <div className="grid grid-cols-[104px_1fr] gap-3">
        <button onClick={onEdit} className="h-[52px] rounded-control border border-gray-300 bg-white text-gray-800 font-semibold flex items-center justify-center gap-1.5 hover:bg-gray-50">
          <Pencil size={18} aria-hidden="true" />
          Edit
        </button>
        <button onClick={onRecordVisit} className="h-[52px] rounded-control bg-blue-600 hover:bg-blue-700 text-white font-semibold flex items-center justify-center gap-2.5">
          <Plus size={20} aria-hidden="true" />
          Log a visit
        </button>
      </div>

      {/* The details, one row each; the building photo and the pin sit with the address they help you find */}
      <section aria-label="Details" className="bg-white border border-hair rounded-list shadow-card overflow-hidden divide-y divide-gray-100">
        <div>
          <div className="min-h-[72px] pl-[18px] pr-3 py-3.5 flex items-center gap-3.5">
            <span className="w-9 h-9 shrink-0 rounded-chip bg-page text-gray-600 flex items-center justify-center" aria-hidden="true">
              <MapPin size={18} />
            </span>
            <span className="flex-1 min-w-0 flex flex-col gap-px">
              <span className="text-base font-semibold text-ink break-words">{person.address || (pin ? 'Pinned on the map' : 'No address yet')}</span>
              {availability && <span className="text-sm text-gray-600">{availability}</span>}
            </span>
            {person.photo_path && <PersonPhoto path={person.photo_path} className="w-[52px] h-[52px] rounded-xl shrink-0" />}
          </div>

          <div className="pl-[18px] pr-3 pb-3.5 flex flex-col gap-2.5">
            {pin ? (
              <>
                {moving ? (
                  <PinMap location={moving} height={168} onMove={setMoving} badge="Drag the map to move the pin" className="rounded-control border border-gray-200" />
                ) : (
                  <PinMap
                    location={pin}
                    height={128}
                    badge={`Pinned ${new Date(pin.pinned_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}`}
                    badgePosition="bottom"
                    className="rounded-control border border-gray-200"
                  />
                )}
                {moving ? (
                  <div className="grid grid-cols-2 gap-2.5">
                    <button type="button" onClick={() => setMoving(null)} className="h-11 rounded-xl bg-page hover:bg-gray-200 text-ink text-[15px] font-semibold">
                      Cancel
                    </button>
                    <button type="button" onClick={() => savePin({ ...pin, ...moving, accuracy: undefined })} className="h-11 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[15px] font-semibold">
                      Save pin
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2.5">
                    <a
                      href={directionsUrl(pin)}
                      target="_blank"
                      rel="noreferrer"
                      className="h-11 rounded-xl border border-gray-300 bg-white text-gray-800 text-[15px] font-semibold flex items-center justify-center gap-2 hover:bg-gray-50"
                    >
                      <MapIcon size={18} aria-hidden="true" />
                      Directions
                    </a>
                    <button
                      type="button"
                      onClick={() => setMoving({ lat: pin.lat, lng: pin.lng })}
                      className="h-11 rounded-xl border border-gray-300 bg-white text-gray-800 text-[15px] font-semibold flex items-center justify-center gap-2 hover:bg-gray-50"
                    >
                      <Move size={18} aria-hidden="true" />
                      Move pin
                    </button>
                  </div>
                )}
              </>
            ) : (
              <button
                type="button"
                onClick={dropPin}
                disabled={locating}
                className="h-11 rounded-xl border border-dashed border-blue-300 bg-blue-50 text-blue-700 text-[15px] font-semibold flex items-center justify-center gap-2 disabled:cursor-wait"
              >
                <MapPin size={18} aria-hidden="true" />
                {locating ? 'Finding where you are…' : 'Drop a pin where I am'}
              </button>
            )}
            <PhotoField
              path={person.photo_path}
              pending={null}
              variant={person.photo_path ? 'actions' : 'full'}
              onPick={takePhoto}
              onRemove={() => removePhoto(person.id)}
            />
          </div>
        </div>

        {person.publication_left && (
          <InfoRow icon={<BookOpen size={18} />} label={isStudy ? 'Studying' : 'Left with them'}>
            {person.publication_left}
          </InfoRow>
        )}
        {person.place_stopped && (
          <InfoRow icon={<BookOpen size={18} />} label={isStudy ? 'Up to' : 'Last covered'}>{person.place_stopped}</InfoRow>
        )}
        {!availability && person.preferred_time && (
          <InfoRow icon={<Clock size={18} />} label="Best time">{person.preferred_time}</InfoRow>
        )}
        {person.last_study_notes && (
          <InfoRow icon={<NotebookPen size={18} />} label="Notes">{person.last_study_notes}</InfoRow>
        )}
      </section>

      {/* Every visit, newest first */}
      <section aria-labelledby="visits-title" className="flex flex-col gap-3.5 px-1">
        <h2 id="visits-title" className="text-[13px] font-bold uppercase tracking-[0.04em] text-gray-600">Visits</h2>
        <ol className="flex flex-col">
          {theirVisits.map(visit => (
            <li key={visit.id}>
              <button onClick={() => onEditVisit(visit)} className="w-full text-left flex gap-3.5 pb-3.5 rounded-lg hover:bg-white/60 active:!scale-100">
                <span className="flex flex-col items-center self-stretch" aria-hidden="true">
                  <span className={`w-2.5 h-2.5 mt-1.5 rounded-full ${visit === lastVisitNote ? 'bg-blue-600' : 'bg-blue-300'}`} />
                  <span className="flex-1 w-0.5 mt-1 bg-gray-200" />
                </span>
                <span className="flex-1 min-w-0 flex flex-col gap-0.5">
                  <span className="text-[15px] font-semibold text-ink">
                    {formatVisitDate(visit.visit_date)}
                    {visit.is_study !== isStudy && <span className="font-normal text-gray-600"> · {visit.is_study ? 'Bible study' : 'return visit'}</span>}
                  </span>
                  {(visit.place_stopped || visit.notes) && (
                    <span className="text-sm leading-snug text-gray-600 whitespace-pre-line">{[visit.place_stopped, visit.notes].filter(Boolean).join(' · ')}</span>
                  )}
                </span>
              </button>
            </li>
          ))}
          <li className="flex gap-3.5">
            <span className="w-2.5 h-2.5 mt-1.5 rounded-full bg-blue-300 shrink-0" aria-hidden="true" />
            <span className="text-[15px] font-semibold text-ink">{formatVisitDate(person.date_met)} · first met</span>
          </li>
        </ol>
      </section>

      {/* The step this whole feature exists for: a return visit who starts studying
          keeps their history rather than being re-entered */}
      {!isStudy && (
        <button onClick={startStudy} className="h-11 text-[15px] font-semibold text-purple-700 flex items-center justify-center gap-2.5">
          <GraduationCap size={18} aria-hidden="true" />
          Start a Bible study
        </button>
      )}
    </div>
  );
};

// ── The tab ──────────────────────────────────────────────────────────────────

interface PeopleTabProps {
  // A person to open straight away, e.g. tapped on today's visit list
  openPersonId?: string | null;
  onOpenPersonHandled?: () => void;
}

const PeopleTab: React.FC<PeopleTabProps> = ({ openPersonId, onOpenPersonHandled }) => {
  const { students, loading, deleteStudent } = useStudents();
  const today = getDateString(new Date());
  const returnVisits = students.filter(person => person.status === 'return_visit');
  const studies = students.filter(person => person.status === 'study');

  // Open on return visits once there are any - they are what gets added most
  const [segment, setSegment] = useState<PersonStatus>(() =>
    returnVisits.length > 0 || studies.length === 0 ? 'return_visit' : 'study'
  );
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [sheet, setSheet] = useState<{ person: Student | null } | null>(null);
  const [visitModal, setVisitModal] = useState<{ visit: StudentVisit | null } | null>(null);
  const [toDelete, setToDelete] = useState<Student | null>(null);

  useEffect(() => {
    if (!openPersonId) return;
    const person = students.find(candidate => candidate.id === openPersonId);
    // Hold on to the request until the list has loaded enough to answer it
    if (!person && loading) return;
    if (person) {
      setSegment(person.status);
      setSelectedId(person.id);
    }
    onOpenPersonHandled?.();
  }, [openPersonId, students, loading, onOpenPersonHandled]);

  const selected = selectedId ? students.find(person => person.id === selectedId) ?? null : null;

  // Whoever needs a call soonest first: overdue, due today, then by the date they
  // gave, and everyone with no date in name order after them
  const urgency = (person: Student): string => {
    const reason = getDueReason(person, today);
    if (reason === 'overdue') return `0${person.next_visit_date}`;
    if (reason) return '1';
    return person.next_visit_date && person.next_visit_date > today ? `2${person.next_visit_date}` : '3';
  };
  const query = search.trim().toLowerCase();
  const shown = (segment === 'study' ? studies : returnVisits)
    .filter(person =>
      !query ||
      [person.name, person.address, person.publication_left, person.place_stopped, person.last_study_notes]
        .some(field => field?.toLowerCase().includes(query))
    )
    .sort((a, b) => urgency(a).localeCompare(urgency(b)) || a.name.localeCompare(b.name));

  // Grouped by what to do next: who's due first, the rest after
  const isDue = (person: Student) => Boolean(getDueReason(person, today));
  const groups = [
    { title: segment === 'study' ? 'Due' : 'To visit', people: shown.filter(isDue) },
    { title: shown.some(isDue) ? 'Later' : segment === 'study' ? 'Bible studies' : 'Return visits', people: shown.filter(person => !isDue(person)) }
  ].filter(group => group.people.length > 0);

  const confirmDelete = async () => {
    if (!toDelete) return;
    await deleteStudent(toDelete.id);
    if (selectedId === toDelete.id) setSelectedId(null);
    setToDelete(null);
  };

  if (loading) {
    return (
      <div className="text-center py-16" role="status">
        <div className="w-10 h-10 border-[3px] border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-4" aria-hidden="true" />
        <p className="text-gray-600">Loading people…</p>
      </div>
    );
  }

  const lastLine = (person: Student) => {
    const since = timeSince(person.last_visit_date, today);
    if (since) return `Last ${person.status === 'study' ? 'study' : 'visit'} ${since}`;
    const met = timeSince(person.date_met, today);
    return met === 'today' ? 'Met today' : `Met ${met}`;
  };

  return (
    <div>
      {selected ? (
        <motion.div key={`person-${selected.id}`} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: dur.slow, ease }}>
        <PersonDetails
          person={selected}
          onBack={() => setSelectedId(null)}
          onEdit={() => setSheet({ person: selected })}
          onDelete={() => setToDelete(selected)}
          onRecordVisit={() => setVisitModal({ visit: null })}
          onEditVisit={visit => setVisitModal({ visit })}
        />
        </motion.div>
      ) : (
        <motion.div key="people-list" className="flex flex-col gap-6" initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: dur.slow, ease }}>
          <PageHeader
            eyebrow="Return visits and studies"
            title="People"
            className="items-end"
            action={
              <button
                onClick={() => setSheet({ person: null })}
                className="h-11 pl-3 pr-4 rounded-control bg-blue-600 hover:bg-blue-700 text-white text-[15px] font-semibold flex items-center gap-1.5"
              >
                <Plus size={20} aria-hidden="true" />
                Add
              </button>
            }
          />

          <Segmented<PersonStatus>
            label="Show"
            value={segment}
            onChange={setSegment}
            trackClassName="bg-gray-200"
            options={(['return_visit', 'study'] as PersonStatus[]).map(status => ({
              value: status,
              label: (
                <>
                  {status === 'study' ? 'Bible studies' : 'Return visits'}
                  {/* In its own pill, so the count never reads as part of the label */}
                  <span
                    className={`min-w-[22px] h-[22px] px-1.5 rounded-full text-xs font-bold inline-flex items-center justify-center tabular-nums transition-colors ${
                      segment === status ? 'bg-blue-100 text-blue-700' : 'bg-gray-300 text-gray-700'
                    }`}
                  >
                    {status === 'study' ? studies.length : returnVisits.length}
                  </span>
                </>
              )
            }))}
          />

          <label className="relative block">
            <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-500" aria-hidden="true" />
            <input
              type="search"
              aria-label="Search people"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search names, places or notes"
              className="w-full h-12 pl-[42px] pr-3.5 bg-white rounded-control border border-gray-200 text-base text-ink placeholder:text-gray-500 focus:border-blue-600 focus:ring-4 focus:ring-blue-600/10"
            />
          </label>

          {shown.length > 0 ? (
            groups.map(group => (
              <section key={group.title} className="flex flex-col gap-3">
                <h2 className="px-2 text-[13px] font-bold uppercase tracking-[0.04em] text-gray-600">{group.title}</h2>
                <ul className="bg-white border border-hair rounded-list overflow-hidden divide-y divide-gray-100">
                  <AnimatePresence initial={false} mode="popLayout">
                    {group.people.map(person => {
                      const status = getPersonStatus(person, today);
                      const meta = [person.address, person.status === 'study' ? person.place_stopped : person.publication_left && `left ${person.publication_left.toLowerCase()}`]
                        .filter(Boolean)
                        .join(' · ') || lastLine(person);
                      return (
                        <motion.li
                          key={person.id}
                          layout
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          exit={{ opacity: 0, transition: { duration: dur.fast } }}
                          transition={spring}
                        >
                          <button
                            onClick={() => setSelectedId(person.id)}
                            className="w-full min-h-[84px] pl-[18px] pr-4 py-3.5 flex items-center gap-3.5 text-left hover:bg-gray-50 active:!scale-100"
                          >
                            <PersonAvatar status={person.status} />
                            <span className="flex-1 min-w-0 flex flex-col gap-0.5">
                              <span className="text-base font-semibold text-ink truncate">{person.name}</span>
                              <span className={`text-sm truncate ${statusToneClass(status.tone)}`}>{status.text}</span>
                              <span className="text-[13px] text-gray-600 truncate">{meta}</span>
                            </span>
                            {person.location && <MapPin size={16} className="shrink-0 text-gray-400" aria-label="Has a pin" />}
                            <ChevronRight size={18} className="shrink-0 text-gray-400" aria-hidden="true" />
                          </button>
                        </motion.li>
                      );
                    })}
                  </AnimatePresence>
                </ul>
              </section>
            ))
          ) : (
            <div className="bg-white border border-hair rounded-card shadow-card p-8 text-center">
              <Users size={40} className="mx-auto mb-4 text-gray-400" aria-hidden="true" />
              {query ? (
                <>
                  <h3 className="text-lg font-semibold text-ink mb-2">Nobody matches “{search}”</h3>
                  <button onClick={() => setSearch('')} className="h-11 text-blue-700 font-semibold">Clear search</button>
                </>
              ) : segment === 'study' ? (
                <>
                  <h3 className="text-lg font-semibold text-ink mb-2">No Bible studies yet</h3>
                  <p className="text-gray-600">Add one here, or open a return visit and tap “Start a Bible study”.</p>
                </>
              ) : (
                <>
                  <h3 className="text-lg font-semibold text-ink mb-2">No return visits yet</h3>
                  <p className="text-gray-600 mb-5">Add people you meet in the ministry who you want to see again.</p>
                  <button onClick={() => setSheet({ person: null })} className="bg-blue-600 hover:bg-blue-700 text-white px-6 h-12 rounded-control font-semibold">
                    Add a return visit
                  </button>
                </>
              )}
            </div>
          )}
        </motion.div>
      )}

      <PersonSheet isOpen={sheet !== null} person={sheet?.person} defaultStatus={segment} onClose={() => setSheet(null)} />

      {selected && (
        <VisitSheet isOpen={visitModal !== null} person={selected} visit={visitModal?.visit} onClose={() => setVisitModal(null)} />
      )}

      <DeleteConfirmModal person={toDelete} onClose={() => setToDelete(null)} onConfirm={confirmDelete} />
    </div>
  );
};

export default PeopleTab;
