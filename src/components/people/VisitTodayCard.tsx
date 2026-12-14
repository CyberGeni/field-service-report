import React, { useMemo, useState } from 'react';
import { Check } from 'lucide-react';
import { motion } from 'motion/react';
import { spring } from '../../lib/motion';
import { useStudents } from '../../hooks/useStudents';
import { usePlanClock } from '../../hooks/usePlanClock';
import { getDateString } from '../../utils/dateUtils';
import { DueVisit, formatShortDate, getVisitsDueOn, parseLocalDate, WEEKDAY_SHORT } from '../../utils/people';
import { PersonAvatar } from './PersonBits';
import VisitSheet from './VisitSheet';
import { Student } from '../../types';

interface VisitTodayCardProps {
  // Opens a person's page; left out, the cards are not tappable
  onOpenPerson?: (personId: string) => void;
}

/** "Study · usually 11am", "Return visit · asked for today", "Return visit · overdue since Mon". */
const statusLine = (due: DueVisit, today: string): string => {
  const { person, reason } = due;
  const kind = person.status === 'study' ? 'Study' : 'Return visit';
  if (reason === 'overdue') {
    const days = Math.round((parseLocalDate(today).getTime() - parseLocalDate(person.next_visit_date!).getTime()) / 86400000);
    const since = days <= 6 ? WEEKDAY_SHORT[parseLocalDate(person.next_visit_date!).getDay()] : formatShortDate(person.next_visit_date!);
    return `${kind} · overdue since ${since}`;
  }
  if (reason === 'promised') return `${kind} · asked for today`;
  return `${kind} · ${person.preferred_time ? `usually ${person.preferred_time.toLowerCase()}` : 'usually home today'}`;
};

/**
 * The people to call on today: anyone whose usual day it is, who asked for today, or
 * who was promised a day that has slipped by.
 *
 * Shown on any day someone is due, whether or not it is one of the user's field
 * service days - a study who is only free on Tuesdays is still due on Tuesdays.
 */
const VisitTodayCard: React.FC<VisitTodayCardProps> = ({ onOpenPerson }) => {
  // Re-read at midnight, so a screen left open moves on to the new day's list
  usePlanClock();
  const today = getDateString(new Date());
  const { students, visits, deleteStudentVisit } = useStudents();
  // Who a "Visit" tap is recording a call for: the sheet asks what was covered, notes
  // and the next visit, or saves just the call. Kept after closing so the sheet can
  // animate away with its content still in it.
  const [recording, setRecording] = useState<Student | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);

  const due = useMemo(() => getVisitsDueOn(students, today), [students, today]);
  if (due.length === 0) return null;

  const doneCount = due.filter(item => item.visitedToday).length;

  // A "visited" tap is undoable only while it is still just that: once a call today
  // has notes or a place against it, taking it back here would lose them
  const undoableVisit = (personId: string) =>
    visits
      .filter(visit => visit.student_id === personId && visit.visit_date === today)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .find(visit => !visit.notes && !visit.place_stopped);


  return (
    <section aria-labelledby="visit-today-title" className="bg-white border border-hair rounded-card shadow-card px-5 pt-6 pb-3 flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between px-1 pb-1.5">
        <h2 id="visit-today-title" className="font-display text-lg font-semibold text-ink">Visit today</h2>
        <span className="text-sm text-gray-600">
          {doneCount} of {due.length} done
        </span>
      </div>

      <ul className="divide-y divide-gray-100">
        {due.map(item => {
          const { person, visitedToday } = item;
          const undoable = visitedToday ? undoableVisit(person.id) : undefined;
          const where = [person.address, person.preferred_time?.toLowerCase()].filter(Boolean).join(' · ');

          return (
            <motion.li key={person.id} layout transition={spring} className="flex items-center gap-3.5 px-1 py-4">
              <button
                type="button"
                onClick={onOpenPerson ? () => onOpenPerson(person.id) : undefined}
                disabled={!onOpenPerson}
                className="flex-1 min-w-0 flex items-center gap-3.5 text-left disabled:cursor-default active:!scale-100"
              >
                <PersonAvatar status={person.status} />
                <span className="min-w-0 flex flex-col gap-0.5">
                  <span className={`text-base font-semibold truncate transition-colors ${visitedToday ? 'text-gray-500 line-through' : 'text-ink'}`}>
                    {person.name}
                  </span>
                  <span className={`text-sm leading-5 line-clamp-2 ${item.reason === 'overdue' && !visitedToday ? 'text-amber-800 font-semibold' : 'text-gray-600'}`}>
                    {visitedToday && where ? where : statusLine(item, today)}
                  </span>
                </span>
              </button>

              {/* Both states share one size, so ticking someone off never shifts the row */}
              {visitedToday ? (
                <button
                  type="button"
                  onClick={undoable ? () => deleteStudentVisit(undoable.id, { silent: true }) : undefined}
                  disabled={!undoable}
                  aria-label={undoable ? `Undo: mark ${person.name} as not visited` : `${person.name} visited today`}
                  className="shrink-0 h-10 px-3 rounded-xl bg-green-50 text-green-700 text-sm font-semibold flex items-center gap-1.5 disabled:cursor-default"
                >
                  <Check size={16} strokeWidth={2.5} aria-hidden="true" />
                  Done
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => { setRecording(person); setSheetOpen(true); }}
                  aria-label={`Mark ${person.name} as visited`}
                  className="shrink-0 h-10 px-3.5 rounded-xl border border-gray-300 bg-white text-gray-800 text-sm font-semibold flex items-center gap-1.5 hover:bg-gray-50"
                >
                  <Check size={16} strokeWidth={2.5} aria-hidden="true" />
                  Visit
                </button>
              )}
            </motion.li>
          );
        })}
      </ul>

      {recording && (
        <VisitSheet isOpen={sheetOpen} person={recording} quick onClose={() => setSheetOpen(false)} />
      )}
    </section>
  );
};

export default VisitTodayCard;
