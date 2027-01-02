import React, { useMemo, useRef, useState } from 'react';
import { AlertCircle, ChevronLeft, ChevronRight } from 'lucide-react';
import { ServiceRecord, Profile, Settings } from '../types';
import { getMonthTarget, hoursByType } from '../utils/calculations';
import { getServiceTypeTargets, hasHourRequirement } from '../utils/serviceTypes';
import { formatHoursMinutesTight, getCurrentMonth, getMonthName, parseMonthKey } from '../utils/dateUtils';
import { getStatsYearOptions, isYearScopedPeriod, StatsPeriod, useStatsData } from '../hooks/useStatsData';
import { useMonthlyReport } from '../hooks/useMonthlyReport';
import { useStudentVisits } from '../hooks/useStudentVisits';
import { useReportSubmissions } from '../hooks/useReportSubmissions';
import Segmented from './ui/Segmented';
import ReportCard from './stats/ReportCard';
import MonthChart from './stats/MonthChart';
import MonthList from './stats/MonthList';
import { PageHeader } from './ui/Card';

interface StatsPageProps {
  records: ServiceRecord[];
  settings: Settings;
  profile?: Profile | null;
  userId?: string;
}

const PERIODS: { value: StatsPeriod; label: string }[] = [
  { value: 'serviceYear', label: 'Service year' },
  { value: 'calendarYear', label: 'Year' },
  { value: 'lastQuarter', label: '3 months' },
  { value: 'allTime', label: 'All' }
];

/**
 * The month's report first - it is what this page is opened for - then how the
 * chosen period is going: four headline figures, hours by month against the target,
 * and every month as a tile. A tile opens that month's report; a column of the chart
 * shows the month's figures under the chart, with a link up to its report.
 */
const StatsPage: React.FC<StatsPageProps> = ({ records, settings, profile, userId }) => {
  const [period, setPeriod] = useState<StatsPeriod>('serviceYear');
  const [selectedYear, setSelectedYear] = useState<number>(() => new Date().getFullYear());

  // Service records are already loaded app-wide; study visits come from the people
  // store - so every period change and month step after that is local
  const { visits, loading, error } = useStudentVisits();

  const usesRequirement = Boolean(profile?.service_type && hasHourRequirement(profile.service_type));
  const monthlyTarget = usesRequirement ? getServiceTypeTargets(profile!.service_type).monthlyTarget : settings.monthlyTarget;
  const yearlyTarget = usesRequirement ? getServiceTypeTargets(profile!.service_type).yearlyTarget : settings.yearlyTarget;

  const yearOptions = useMemo(() => getStatsYearOptions(records, visits, period), [records, visits, period]);
  // Switching period can put the chosen year out of range, so fall back to the most
  // recent one on offer rather than charting a year that cannot be picked
  const yearIndex = Math.max(0, yearOptions.findIndex(option => option.value === selectedYear));
  const year = yearOptions[yearIndex]?.value ?? selectedYear;

  const data = useStatsData(records, visits, period, year);

  const { markSubmitted, clearSubmission, getSubmission, getCarryoverInto, trackingStartMonth } = useReportSubmissions(userId);
  const { report, earliestMonth, canGoPrevious, canGoNext, goToPreviousMonth, goToNextMonth, goToMonth } =
    useMonthlyReport(records, visits);

  // A month tapped lower down opens in the report card at the top: glide up to it,
  // or the change happens out of sight
  const reportRef = useRef<HTMLDivElement>(null);
  const openMonth = (monthKey: string) => {
    const { year: y, month } = parseMonthKey(monthKey);
    goToMonth(month, y);
    const card = reportRef.current;
    if (card && card.getBoundingClientRect().top < 0) {
      card.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const reportByType = useMemo(
    () => hoursByType(records.filter(record => record.date.startsWith(report.monthKey))),
    [records, report.monthKey]
  );

  // ── The period at a glance ──
  const currentMonth = getCurrentMonth();
  const finished = data.filter(point => point.month < currentMonth);
  const total = data.reduce((sum, point) => sum + point.hours, 0);
  const goal = period === 'serviceYear' ? yearlyTarget : monthlyTarget * data.length;
  const average = finished.length ? finished.reduce((sum, point) => sum + point.hours, 0) / finished.length : null;
  const onTarget = finished.filter(point => monthlyTarget > 0 && point.hours >= monthlyTarget).length;
  const mostStudies = data.reduce((most, point) => Math.max(most, point.studies), 0);

  const onTargetNames = finished.filter(point => monthlyTarget > 0 && point.hours >= monthlyTarget).map(point => getMonthName(point.month).slice(0, 3));

  const figures = [
    {
      label: 'Total',
      value: formatHoursMinutesTight(total),
      meter: goal > 0 ? Math.min(100, (total / goal) * 100) : null,
      sub: goal > 0 ? `of ${goal}h` : `${data.length} ${data.length === 1 ? 'month' : 'months'}`
    },
    { label: 'Monthly average', value: average === null ? '–' : formatHoursMinutesTight(average), meter: null, sub: 'Finished months only' },
    {
      label: monthlyTarget > 0 ? `Months at ${monthlyTarget}h` : 'Months',
      value: monthlyTarget > 0 ? (finished.length ? `${onTarget} of ${finished.length}` : '–') : String(data.length),
      meter: null,
      sub: monthlyTarget > 0 ? (onTargetNames.length ? onTargetNames.slice(-3).join(', ') : 'None yet') : 'No monthly target set'
    },
    { label: 'Bible studies', value: String(mostStudies), meter: null, sub: 'Most in one month' }
  ];

  return (
    <div className="flex flex-col gap-5">
      <PageHeader eyebrow="Stats" title="Your report" />

      {error && (
        <div className="bg-red-50 rounded-xl p-4 flex items-start gap-3">
          <AlertCircle size={20} className="text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <p className="text-sm font-semibold text-red-800">Couldn’t load your study visits</p>
            <p className="text-sm text-red-700 mt-1">{error}</p>
          </div>
        </div>
      )}

      <div ref={reportRef} className="scroll-mt-4">
        <ReportCard
          report={report}
          monthlyTarget={getMonthTarget(records, settings, report.monthKey, profile)}
          byType={reportByType}
          canGoPrevious={canGoPrevious}
          canGoNext={canGoNext}
          onPreviousMonth={goToPreviousMonth}
          onNextMonth={goToNextMonth}
          onSelectMonth={goToMonth}
          earliestMonth={earliestMonth}
          carriedInMinutes={getCarryoverInto(report.monthKey)}
          submission={getSubmission(report.monthKey)}
          trackingStartMonth={trackingStartMonth}
          onMarkReported={markSubmitted}
          onUnmarkReported={clearSubmission}
          loading={loading}
        />
      </div>

      {/* The range for everything below: a plain control on the page, no sticky band */}
      <div className="flex flex-col gap-2">
        <Segmented<StatsPeriod> label="Range" value={period} onChange={setPeriod} options={PERIODS} trackClassName="bg-gray-200" size="sm" columns="1.5fr 0.9fr 1.15fr 0.75fr" />
        {isYearScopedPeriod(period) && (
          <div className="flex items-center justify-center gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedYear(yearOptions[yearIndex + 1].value)}
              disabled={yearIndex >= yearOptions.length - 1}
              aria-label="Previous year"
              className="w-11 h-11 rounded-full flex items-center justify-center text-gray-700 hover:bg-gray-200 disabled:text-gray-300"
            >
              <ChevronLeft size={20} />
            </button>
            <span className="min-w-[120px] text-center text-base font-semibold text-ink" aria-live="polite">
              {yearOptions[yearIndex]?.label ?? year}
            </span>
            <button
              type="button"
              onClick={() => setSelectedYear(yearOptions[yearIndex - 1].value)}
              disabled={yearIndex <= 0}
              aria-label="Next year"
              className="w-11 h-11 rounded-full flex items-center justify-center text-gray-700 hover:bg-gray-200 disabled:text-gray-300"
            >
              <ChevronRight size={20} />
            </button>
          </div>
        )}
      </div>

      {/* Four numbers in one card, split by hairlines */}
      <section aria-label="Summary" className={`bg-white border border-hair rounded-card shadow-card grid grid-cols-2 transition-opacity duration-200 ${loading ? 'opacity-50' : ''}`}>
        {figures.map((figure, index) => (
          <div key={figure.label} className={`p-5 flex flex-col gap-1.5 ${index % 2 === 0 ? 'border-r border-gray-100' : ''} ${index < 2 ? 'border-b border-gray-100' : ''}`}>
            <span className="text-[13px] font-semibold text-gray-600">{figure.label}</span>
            <span className="text-[22px] leading-tight font-bold text-ink tabular-nums whitespace-nowrap">{figure.value}</span>
            {figure.meter !== null && (
              <span className="block h-1.5 mt-1 rounded-full bg-blue-50 overflow-hidden" aria-hidden="true">
                <span className="block h-full rounded-full bg-blue-600 transition-[width] duration-500 ease-out" style={{ width: `${figure.meter}%` }} />
              </span>
            )}
            <span className="text-[13px] text-gray-600">{figure.sub}</span>
          </div>
        ))}
      </section>

      <section aria-labelledby="chart-title" className="bg-white border border-hair rounded-card shadow-card px-5 pt-6 pb-5 flex flex-col gap-6">
        <div className="flex items-baseline justify-between gap-2.5">
          <h2 id="chart-title" className="font-display text-lg font-semibold text-ink">Hours by month</h2>
          <span className="text-[13px] text-gray-600">Tap a month for its hours</span>
        </div>
        <MonthChart data={data} selectedMonth={report.monthKey} onOpenReport={openMonth} monthlyTarget={monthlyTarget} />
      </section>

      {data.length > 0 && (
        <MonthList
          data={data}
          selectedMonth={report.monthKey}
          onSelectMonth={openMonth}
          getSubmission={getSubmission}
          trackingStartMonth={trackingStartMonth}
        />
      )}
    </div>
  );
};

export default StatsPage;
