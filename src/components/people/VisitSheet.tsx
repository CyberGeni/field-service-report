import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { Student, StudentVisit } from '../../types';
import { useStudents } from '../../hooks/useStudents';
import { getDateString } from '../../utils/dateUtils';
import BottomSheet from '../ui/BottomSheet';

interface VisitSheetProps {
  isOpen: boolean;
  onClose: () => void;
  person: Student;
  visit?: StudentVisit | null;
  // Opened from a quick "Visit" tap: offers saving the call with no details at all,
  // so a call at the door stays one tap more than it used to and no further
  quick?: boolean;
}

/**
 * Record a call on someone, or edit one: what was covered (or where a study stopped),
 * notes, and when to go back. Shared by a person's page and the Visit today card.
 */

const VisitSheet: React.FC<VisitSheetProps> = ({ isOpen, onClose, person, visit, quick }) => {
  const { saveStudentVisit, updateStudentVisit, deleteStudentVisit, updateStudent } = useStudents();
  const today = getDateString(new Date());
  const [visitDate, setVisitDate] = useState(today);
  const [placeStopped, setPlaceStopped] = useState('');
  const [notes, setNotes] = useState('');
  const [nextVisit, setNextVisit] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setVisitDate(visit?.visit_date ?? today);
    setPlaceStopped(visit?.place_stopped ?? '');
    setNotes(visit?.notes ?? '');
    // A date they asked for that this call has now met is spent; offer a fresh one
    setNextVisit(person.next_visit_date && person.next_visit_date > today ? person.next_visit_date : '');
    setError('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, visit?.id]);

  const isStudy = visit ? visit.is_study : person.status === 'study';

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!visitDate) {
      setError('Pick the day of the visit');
      return;
    }
    try {
      if (visit) {
        await updateStudentVisit(visit.id, { visit_date: visitDate, place_stopped: placeStopped, notes });
      } else {
        await saveStudentVisit({ student_id: person.id, visit_date: visitDate, place_stopped: placeStopped, notes });
      }
      if ((nextVisit || '') !== (person.next_visit_date ?? '')) {
        await updateStudent(person.id, { next_visit_date: nextVisit }, { silent: true });
      }
      onClose();
    } catch (err) {
      console.error('Could not save visit:', err);
      setError('Could not save the visit. Please try again.');
    }
  };

  // Just the call: no place, notes or new date
  const handleSkipDetails = async () => {
    try {
      await saveStudentVisit({ student_id: person.id, visit_date: visitDate || today }, { silent: true });
      onClose();
    } catch (err) {
      console.error('Could not save visit:', err);
      setError('Could not save the visit. Please try again.');
    }
  };

  const handleDelete = async () => {
    if (!visit || !window.confirm('Delete this visit?')) return;
    await deleteStudentVisit(visit.id);
    onClose();
  };

  // Dates sized by padding around one line, so iOS centres the value (see dateFieldClass)
  const dateInputClass = (cls: string) => `${cls} py-[11px] leading-6`;
  const inputClass =
    'w-full h-12 px-3.5 bg-gray-50 rounded-xl border border-gray-300 text-base text-gray-800 placeholder:text-gray-500 focus:ring-2 focus:ring-blue-500 focus:border-transparent';

  return (
    <BottomSheet open={isOpen} onClose={onClose} labelledBy="visit-modal-title">
        <div className="flex items-start justify-between pl-5 pr-3 pt-1">
          <div>
            <h2 id="visit-modal-title" className="text-xl font-bold text-gray-800 font-libre-franklin">
              {visit ? 'Edit visit' : 'Record visit'}
            </h2>
            <p className="text-sm text-gray-600 mt-0.5">
              {person.name} · {isStudy ? 'counts as a Bible study' : 'return visit'}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="w-11 h-11 flex items-center justify-center rounded-xl text-gray-600 hover:bg-gray-100">
            <X size={22} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col min-h-0 flex-1">
          <div className="overflow-y-auto px-5 pt-4 pb-4 space-y-4">
            {error && <div role="alert" className="bg-red-50 border border-red-200 rounded-xl p-3 text-sm text-red-700">{error}</div>}
            <div className="space-y-1.5">
              <label htmlFor="visit-date" className="block text-sm font-semibold text-gray-800">Visit date</label>
              <input id="visit-date" type="date" value={visitDate} max={today} onChange={e => setVisitDate(e.target.value)} className={dateInputClass(inputClass)} required />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="visit-place" className="block text-sm font-semibold text-gray-800">
                {isStudy ? 'Where you stopped' : 'What you covered'}
              </label>
              <input
                id="visit-place"
                value={placeStopped}
                onChange={e => setPlaceStopped(e.target.value)}
                className={inputClass}
                placeholder={isStudy ? 'e.g. Lesson 12, point 3' : 'e.g. Read Psalm 37:29'}
              />
              {!visit && person.place_stopped && (
                <p className="text-sm text-gray-600">Last time: {person.place_stopped}</p>
              )}
            </div>
            <div className="space-y-1.5">
              <label htmlFor="visit-notes" className="block text-sm font-semibold text-gray-800">Notes</label>
              <textarea
                id="visit-notes"
                value={notes}
                onChange={e => setNotes(e.target.value)}
                rows={3}
                className="w-full px-3.5 py-3 bg-gray-50 rounded-xl border border-gray-300 text-base text-gray-800 placeholder:text-gray-500 focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none"
                placeholder="What you discussed, what to bring next time"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="visit-next" className="block text-sm font-semibold text-gray-800">Next visit (optional)</label>
              <input id="visit-next" type="date" value={nextVisit} min={today} onChange={e => setNextVisit(e.target.value)} className={dateInputClass(inputClass)} />
            </div>
          </div>
          <div className="px-5 pt-3 pb-6 border-t border-gray-100 space-y-2">
            <button type="submit" className="w-full h-[54px] rounded-2xl bg-blue-600 hover:bg-blue-700 text-white text-[17px] font-semibold">
              {visit ? 'Save visit' : 'Record visit'}
            </button>
            {quick && !visit && (
              <button type="button" onClick={handleSkipDetails} className="w-full h-11 rounded-xl text-[15px] font-semibold text-gray-700 hover:bg-gray-100">
                Skip details
              </button>
            )}
            {visit && (
              <button type="button" onClick={handleDelete} className="w-full h-11 rounded-xl text-[15px] font-semibold text-red-600 hover:bg-red-50">
                Delete this visit
              </button>
            )}
          </div>
        </form>
    </BottomSheet>
  );
};

export default VisitSheet;
