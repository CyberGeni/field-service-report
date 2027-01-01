import React, { useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Copy } from 'lucide-react';
import { ServiceActivity } from '../../types';
import { kindColour, kindLabel, STAT_KINDS } from './kinds';
import { formatReportText, MonthlyReport } from '../../hooks/useMonthlyReport';
import { useCopyToClipboard } from '../../hooks/useCopyToClipboard';
import { ReportSubmission } from '../../hooks/useReportSubmissions';
import { formatHoursMinutesTight, getCurrentMonth } from '../../utils/dateUtils';
import { getReportStatus, ReportStatusTone } from '../../utils/reportReconciliation';
import { MINUTES_PER_HOUR } from '../../utils/reportRounding';
import { useToast } from '../ui/toast';
import MonthPicker from '../MonthPicker';

interface ReportCardProps {
  report: MonthlyReport;
  monthlyTarget: number;
  // The month's hours by kind, for the split bar
  byType: Record<ServiceActivity, number>;
  canGoPrevious: boolean;
  canGoNext: boolean;
  onPreviousMonth: () => void;
  onNextMonth: () => void;
  onSelectMonth: (month: number, year: number) => void;
  // The earliest month with anything logged - nothing before it is worth showing
  earliestMonth: string;
  // Minutes the previous month held back for this one
  carriedInMinutes: number;
  submission?: ReportSubmission;
  // Months before this one predate the ledger and are left unjudged; null while it loads
  trackingStartMonth: string | null;
  onMarkReported: (monthKey: string, submission: Omit<ReportSubmission, 'copiedAt'>) => void;
  onUnmarkReported: (monthKey: string) => void;
  loading?: boolean;
}

const STATUS_STYLE: Record<ReportStatusTone, { box: string; dot: string }> = {
  pending: { box: 'bg-page text-gray-700', dot: 'bg-gray-400' },
  balanced: { box: 'bg-green-50 text-green-700', dot: 'bg-green-600' },
  warning: { box: 'bg-amber-50 text-amber-800', dot: 'bg-amber-600' }
};

/**
 * One month's report: the two numbers that go on it, whether it has been sent, and
 * the buttons to send it. It is what the Stats page is opened for, so it comes first.
 */
const ReportCard: React.FC<ReportCardProps> = ({
  report,
  monthlyTarget,
  byType,
  canGoPrevious,
  canGoNext,
  onPreviousMonth,
  onNextMonth,
  onSelectMonth,
  earliestMonth,
  carriedInMinutes,
  submission,
  trackingStartMonth,
  onMarkReported,
  onUnmarkReported,
  loading = false
}) => {
  const { copy, copied } = useCopyToClipboard();
  const { addToast } = useToast();
  const [pickingMonth, setPickingMonth] = useState(false);

  const loggedMinutes = Math.round(report.hours * MINUTES_PER_HOUR);
  // Copying from here sends the time exactly as logged; the start-of-month prompt is
  // where rounding and carrying over are offered
  const reportedMinutes = loggedMinutes + carriedInMinutes;
  const status = getReportStatus(report.monthKey, loggedMinutes, carriedInMinutes, submission);
  // Whatever happened with a month the ledger never saw is between the user and their
  // records - only say something once there is something to say
  const showStatus = Boolean(submission) || (trackingStartMonth !== null && report.monthKey >= trackingStartMonth);
  const inProgress = report.monthKey === getCurrentMonth();
  // A month from before tracking began still gets the button: reports handed in back
  // then can be recorded here. Only the "not reported" warning is held back for them.
  const showMarkButton = showStatus || !inProgress;

  const handleCopy = async () => {
    const succeeded = await copy(formatReportText({ ...report, hours: reportedMinutes / MINUTES_PER_HOUR }));
    addToast(
      succeeded
        ? { type: 'success', title: 'Report copied', description: 'Ready to paste and send to your group overseer' }
        : { type: 'error', title: 'Copy failed', description: 'Your browser blocked clipboard access' }
    );
  };

  // Settling a month is its own decision, never a side effect of copying - a report is
  // copied to show someone as often as it is to hand in
  const handleMarkReported = () => {
    onMarkReported(report.monthKey, {
      rounding: 'asIs',
      loggedMinutes,
      carriedInMinutes,
      reportedMinutes,
      carryoverMinutes: 0
    });
    addToast({ type: 'success', title: 'Marked as sent', description: `${report.month} ${report.year} is settled` });
  };

  const parts = STAT_KINDS.filter(kind => byType[kind] > 0);
  // Not yet sent, and the month is over: the one state that needs doing something about
  const statusText = status.tone === 'pending' && inProgress ? 'Month still open · send it from the 1st' : status.headline;

  return (
    <section aria-label="Monthly report" className="bg-white border border-hair rounded-card shadow-card px-4 pt-4 pb-[22px] flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <button type="button" onClick={onPreviousMonth} disabled={!canGoPrevious} aria-label="Previous month" className="w-11 h-11 rounded-full flex items-center justify-center text-gray-700 hover:bg-gray-100 disabled:text-gray-300">
          <ChevronLeft size={22} />
        </button>
        <button type="button" onClick={() => setPickingMonth(true)} className="h-11 px-3 rounded-xl font-display text-lg font-semibold text-ink hover:bg-gray-50" aria-label={`Report for ${report.month} ${report.year}. Pick another month`}>
          {report.month} {report.year}
        </button>
        <button type="button" onClick={onNextMonth} disabled={!canGoNext} aria-label="Next month" className="w-11 h-11 rounded-full flex items-center justify-center text-gray-700 hover:bg-gray-100 disabled:text-gray-300">
          <ChevronRight size={22} />
        </button>
      </div>

      <MonthPicker isOpen={pickingMonth} onClose={() => setPickingMonth(false)} monthKey={report.monthKey} earliestMonth={earliestMonth} onSelect={onSelectMonth} />

      {/* The two numbers that go on the report; held while a month loads rather than flashing to empty */}
      <div className={`grid grid-cols-2 px-1.5 transition-opacity duration-200 ${loading ? 'opacity-50' : ''}`}>
        <div className="pr-3 border-r border-gray-100 flex flex-col gap-0.5">
          <span className="text-sm font-semibold text-gray-600">Hours</span>
          <span className="font-display text-[32px] leading-tight font-bold tracking-[-0.02em] text-ink tabular-nums whitespace-nowrap">{formatHoursMinutesTight(report.hours)}</span>
          <span className="text-[13px] text-gray-600">
            {monthlyTarget > 0
              ? inProgress
                ? `So far, of ${formatHoursMinutesTight(monthlyTarget)}`
                : report.hours >= monthlyTarget
                  ? `Reached ${formatHoursMinutesTight(monthlyTarget)}`
                  : `Of ${formatHoursMinutesTight(monthlyTarget)}`
              : inProgress
                ? 'So far this month'
                : 'For the month'}
          </span>
        </div>
        <div className="pl-4 flex flex-col gap-0.5">
          <span className="text-sm font-semibold text-gray-600">Bible studies</span>
          <span className="font-display text-[32px] leading-tight font-bold tracking-[-0.02em] text-ink">{report.studies}</span>
          <span className="text-[13px] text-gray-600">Different people</span>
        </div>
      </div>

      {/* Where the month's time went: one bar split by kind, then the figures */}
      {parts.length > 0 && (
        <div className="flex flex-col gap-3.5 px-1.5 pt-0.5">
          <div className="h-2 rounded-full overflow-hidden flex gap-0.5 bg-page" aria-hidden="true">
            {parts.map(kind => (
              <span key={kind} className="block h-full" style={{ flex: `${byType[kind]} 0 0`, background: kindColour(kind) }} />
            ))}
          </div>
          <div className="flex flex-wrap gap-x-3.5 gap-y-1.5">
            {parts.map(kind => (
              <span key={kind} className="inline-flex items-center gap-1.5 text-[13px] text-gray-600">
                <span className="w-2 h-2 rounded-full" style={{ background: kindColour(kind) }} aria-hidden="true" />
                {kindLabel(kind)} <span className="font-bold text-ink">{formatHoursMinutesTight(byType[kind])}</span>
              </span>
            ))}
          </div>
          {carriedInMinutes > 0 && <p className="text-[13px] text-gray-600">Plus {carriedInMinutes} min carried over from last month</p>}
        </div>
      )}

      {showStatus && (
        <div className={`mx-1 min-h-[40px] px-3 py-2 rounded-xl flex items-center gap-2.5 text-sm ${STATUS_STYLE[status.tone].box}`}>
          <span className={`w-2 h-2 shrink-0 rounded-full ${STATUS_STYLE[status.tone].dot}`} aria-hidden="true" />
          <span className="flex-1">
            <span className="block font-semibold">{statusText}</span>
            {status.detail && status.tone !== 'pending' && <span className="block text-[13px] opacity-90 mt-0.5">{status.detail}</span>}
          </span>
        </div>
      )}

      <div className={`grid gap-2.5 px-1 ${showMarkButton ? 'grid-cols-2' : 'grid-cols-1'}`}>
        <button type="button" onClick={handleCopy} disabled={loading} className="h-12 rounded-control bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-[15px] font-semibold flex items-center justify-center gap-2.5">
          {copied ? <Check size={18} aria-hidden="true" /> : <Copy size={18} aria-hidden="true" />}
          {copied ? 'Copied' : 'Copy report'}
        </button>
        {showMarkButton &&
          (submission ? (
            <button type="button" onClick={() => onUnmarkReported(report.monthKey)} className="h-12 rounded-control border border-gray-300 bg-white hover:bg-gray-50 text-gray-800 text-[15px] font-semibold">
              Undo sent
            </button>
          ) : (
            <button type="button" onClick={handleMarkReported} disabled={loading} className="h-12 rounded-control border border-gray-300 bg-white hover:bg-gray-50 disabled:opacity-50 text-gray-800 text-[15px] font-semibold">
              Mark as sent
            </button>
          ))}
      </div>
    </section>
  );
};

export default ReportCard;
