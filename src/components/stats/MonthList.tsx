import React from 'react';
import { ChevronRight } from 'lucide-react';
import { MonthlyStatPoint } from '../../hooks/useStatsData';
import { ReportSubmission } from '../../hooks/useReportSubmissions';
import { formatHoursMinutesShort, formatHoursMinutesTight, getCurrentMonth, getMonthName, parseMonthKey } from '../../utils/dateUtils';

interface MonthListProps {
  data: MonthlyStatPoint[];
  selectedMonth: string;
  onSelectMonth: (monthKey: string) => void;
  getSubmission: (monthKey: string) => ReportSubmission | undefined;
  // Months before this predate the report ledger, so "not sent" says nothing there
  trackingStartMonth: string | null;
}

const CHIP = {
  sent: { text: 'Sent', className: 'bg-green-50 text-green-700' },
  due: { text: 'Not sent', className: 'bg-amber-50 text-amber-800' },
  open: { text: 'Open', className: 'bg-page text-gray-700' }
};

/**
 * Month by month, newest first: the hours, the studies, and the one thing you need to
 * know, whether it's been sent. Each row opens that month's report at the top.
 */
const MonthList: React.FC<MonthListProps> = ({ data, selectedMonth, onSelectMonth, getSubmission, trackingStartMonth }) => {
  const currentMonth = getCurrentMonth();
  const rows = [...data].reverse();
  const spansYears = new Set(data.map(point => parseMonthKey(point.month).year)).size > 1;

  const state = (monthKey: string): keyof typeof CHIP | null => {
    if (getSubmission(monthKey)) return 'sent';
    if (monthKey === currentMonth) return 'open';
    return trackingStartMonth !== null && monthKey >= trackingStartMonth ? 'due' : null;
  };

  return (
    <section aria-labelledby="months-title" className="flex flex-col gap-3">
      <h2 id="months-title" className="px-2 text-[13px] font-bold uppercase tracking-[0.04em] text-gray-600">Month by month</h2>
      <div className="bg-white border border-hair rounded-list overflow-hidden divide-y divide-gray-100">
        {rows.map(point => {
          const chip = state(point.month);
          const name = getMonthName(point.month);
          const { year } = parseMonthKey(point.month);
          const selected = point.month === selectedMonth;
          return (
            <button
              key={point.month}
              type="button"
              onClick={() => onSelectMonth(point.month)}
              aria-current={selected ? 'true' : undefined}
              aria-label={`${name} ${year}: ${formatHoursMinutesShort(point.hours)}, ${point.studies} Bible ${point.studies === 1 ? 'study' : 'studies'}${chip ? `, ${CHIP[chip].text.toLowerCase()}` : ''}`}
              className={`w-full min-h-[64px] pl-5 pr-4 py-3 flex items-center gap-3.5 text-left active:!scale-100 ${selected ? 'bg-blue-50/60' : 'hover:bg-gray-50'}`}
            >
              <span className="w-11 shrink-0 flex flex-col">
                <span className="text-[15px] font-bold text-ink">{name.slice(0, 3)}</span>
                {spansYears && <span className="text-xs text-gray-500">{year}</span>}
              </span>
              <span className="flex-1 min-w-0 flex flex-col gap-px">
                <span className="text-base font-semibold text-ink tabular-nums">{formatHoursMinutesTight(point.hours)}</span>
                <span className="text-[13px] text-gray-600">
                  {point.studies} Bible {point.studies === 1 ? 'study' : 'studies'}
                </span>
              </span>
              {chip && <span className={`h-[26px] px-2.5 rounded-full text-[13px] font-semibold inline-flex items-center ${CHIP[chip].className}`}>{CHIP[chip].text}</span>}
              <ChevronRight size={18} className="shrink-0 text-gray-400" aria-hidden="true" />
            </button>
          );
        })}
      </div>
    </section>
  );
};

export default MonthList;
