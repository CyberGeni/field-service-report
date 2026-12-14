import React, { useState } from 'react';
import { Copy, FileText } from 'lucide-react';
import { ServiceRecord } from '../types';
import { formatReportText, useMonthlyReport } from '../hooks/useMonthlyReport';
import { useCopyToClipboard } from '../hooks/useCopyToClipboard';
import { useStudentVisits } from '../hooks/useStudentVisits';
import { ReportSubmission } from '../hooks/useReportSubmissions';
import { formatHoursMinutesTight, parseMonthKey } from '../utils/dateUtils';
import {
  applyReportRounding,
  MINUTES_PER_HOUR,
  ReportRounding
} from '../utils/reportRounding';
import { useToast } from './ui/toast';
import BottomSheet from './ui/BottomSheet';
import Button from './ui/Button';

interface MonthlyReportPromptProps {
  monthKey: string; // the month being reported, YYYY-MM
  records: ServiceRecord[];
  carriedInMinutes: number; // minutes the month before held back for this one
  onCopied: (monthKey: string, submission: Omit<ReportSubmission, 'copiedAt'>) => void;
  onDismiss: () => void;
}

/**
 * The start-of-month nudge to send last month's report.
 *
 * Only copying the report puts the month to rest - dismissing closes the modal for
 * this visit and nothing more, so an unsent report is still waiting next time the app
 * opens. That is the whole point of the prompt, and it is easy to tap past by
 * accident on a phone.
 */
const MonthlyReportPrompt: React.FC<MonthlyReportPromptProps> = ({
  monthKey,
  records,
  carriedInMinutes,
  onCopied,
  onDismiss
}) => {
  const { visits } = useStudentVisits();
  const { copy } = useCopyToClipboard();
  const { addToast } = useToast();

  const { month, year } = parseMonthKey(monthKey);
  const { report } = useMonthlyReport(records, visits, { month, year });

  const loggedMinutes = Math.round(report.hours * MINUTES_PER_HOUR);
  const totalMinutes = loggedMinutes + carriedInMinutes;
  const leftoverMinutes = totalMinutes % MINUTES_PER_HOUR;
  const wholeHours = Math.floor(totalMinutes / MINUTES_PER_HOUR);

  // With the time already landing on a whole hour there is nothing to decide, and
  // every option would submit the same figure.
  const needsRounding = leftoverMinutes > 0;
  // Sending the logged time untouched is the only option that needs no explaining
  // later, so it is where the choice starts.
  const [rounding, setRounding] = useState<ReportRounding>('asIs');
  const chosenRounding: ReportRounding = needsRounding ? rounding : 'asIs';

  const rounded = applyReportRounding(totalMinutes, chosenRounding);
  const nextMonthName = new Date(year, month).toLocaleDateString('en-US', { month: 'long' });

  const options: { value: ReportRounding; label: string; hint: string }[] = [
    { value: 'asIs', label: 'Send as it is', hint: `${wholeHours}h ${leftoverMinutes}m, exactly what you logged` },
    { value: 'carryOver', label: `Carry ${leftoverMinutes}m to ${nextMonthName}`, hint: `Report ${wholeHours}h now` },
    { value: 'roundUp', label: `Round up to ${wholeHours + 1}h`, hint: `${MINUTES_PER_HOUR - leftoverMinutes}m more than you logged` },
    { value: 'roundDown', label: `Round down to ${wholeHours}h`, hint: `Drops the extra ${leftoverMinutes}m` }
  ];

  const handleCopy = async () => {
    const succeeded = await copy(
      formatReportText({ ...report, hours: rounded.reportedMinutes / MINUTES_PER_HOUR })
    );

    if (!succeeded) {
      addToast({
        type: 'error',
        title: 'Couldn’t copy',
        description: 'Your browser blocked the clipboard. Try again, or copy it from Stats.'
      });
      return;
    }

    onCopied(monthKey, {
      rounding: chosenRounding,
      loggedMinutes,
      carriedInMinutes,
      reportedMinutes: rounded.reportedMinutes,
      carryoverMinutes: rounded.carryoverMinutes
    });

    addToast({
      type: 'success',
      title: 'Report copied',
      description: 'Paste it into a message to your group overseer'
    });
  };

  return (
    <BottomSheet open onClose={onDismiss} labelledBy="report-prompt-title">
      <div className="overflow-y-auto overscroll-contain px-5 pt-2 pb-6 flex flex-col gap-6">
        <header className="flex items-start gap-3.5">
          <span className="w-11 h-11 shrink-0 rounded-[14px] bg-blue-50 text-blue-600 flex items-center justify-center" aria-hidden="true">
            <FileText size={22} />
          </span>
          <span className="flex-1 flex flex-col gap-1.5">
            <h2 id="report-prompt-title" className="font-display text-[22px] leading-tight font-bold text-ink">
              Your {report.month} report
            </h2>
            <span className="text-[15px] leading-snug text-gray-600">{report.month} is over. Copy it and send it to your congregation.</span>
          </span>
        </header>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="p-[18px] rounded-2xl bg-gray-50 flex flex-col gap-1">
            <span className="text-[13px] font-semibold text-gray-600">Hours</span>
            <span className="text-2xl font-bold text-ink tabular-nums">{formatHoursMinutesTight(rounded.reportedMinutes / MINUTES_PER_HOUR)}</span>
            {(carriedInMinutes > 0 || rounded.reportedMinutes !== loggedMinutes) && (
              <span className="text-[13px] text-gray-600">
                {formatHoursMinutesTight(report.hours)} logged{carriedInMinutes > 0 ? ` + ${carriedInMinutes}m carried in` : ''}
              </span>
            )}
          </div>
          <div className="p-[18px] rounded-2xl bg-gray-50 flex flex-col gap-1">
            <span className="text-[13px] font-semibold text-gray-600">Bible studies</span>
            <span className="text-2xl font-bold text-ink">{report.studies}</span>
          </div>
        </div>

        {/* Only when there are spare minutes: one grouped choice */}
        {needsRounding && (
          <fieldset className="flex flex-col">
            <legend className="mb-2.5 text-sm font-semibold text-gray-700">{leftoverMinutes} minutes over a whole hour</legend>
            <div className="border border-gray-200 rounded-[18px] overflow-hidden divide-y divide-gray-100">
              {options.map(option => {
                const chosen = rounding === option.value;
                return (
                  <label key={option.value} className={`min-h-[56px] px-3.5 py-2 flex items-center gap-3.5 cursor-pointer transition-colors ${chosen ? 'bg-blue-50' : 'bg-white hover:bg-gray-50'}`}>
                    <input
                      type="radio"
                      name="report-rounding"
                      value={option.value}
                      checked={chosen}
                      onChange={() => setRounding(option.value)}
                      className="w-5 h-5 accent-blue-600"
                    />
                    <span className="flex-1 flex flex-col">
                      <span className="text-[15px] font-semibold text-ink">{option.label}</span>
                      <span className="text-[13px] text-gray-600">{option.hint}</span>
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>
        )}

        <div className="flex flex-col gap-2">
          <Button onClick={handleCopy} className="h-14 rounded-2xl">
            <Copy size={18} aria-hidden="true" />
            Copy report
          </Button>
          <Button variant="text" size="md" onClick={onDismiss} className="text-gray-700">
            Remind me later
          </Button>
        </div>
      </div>
    </BottomSheet>
  );
};

export default MonthlyReportPrompt;
