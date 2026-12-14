import React, { useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { MonthlyStatPoint } from '../../hooks/useStatsData';
import { formatHoursMinutesShort, formatHoursMinutesTight, getMonthName, parseMonthKey } from '../../utils/dateUtils';
import { ease } from '../../lib/motion';
import { kindColour, kindLabel, STAT_KINDS } from './kinds';

interface MonthChartProps {
  data: MonthlyStatPoint[];
  // The month open in the report: drawn in full colour, the rest held back
  selectedMonth: string;
  onSelectMonth: (monthKey: string) => void;
  monthlyTarget: number;
}

const PLOT = 146;
const MIN_SLOT = 24;

/**
 * Hours for each month of the period, stacked by kind, against a dashed target line.
 * Tapping a column opens that month's report. The key under it doubles as the
 * period's totals, so it answers "where did my time go".
 */
const MonthChart: React.FC<MonthChartProps> = ({ data, selectedMonth, onSelectMonth, monthlyTarget }) => {
  const scroller = useRef<HTMLDivElement>(null);

  const top = Math.max(monthlyTarget * 1.2, ...data.map(point => point.hours), 1);
  const toPx = (hours: number) => Math.round((hours / top) * PLOT);
  const compact = data.length > 6;
  const spansYears = new Set(data.map(point => parseMonthKey(point.month).year)).size > 1;

  // A long history scrolls sideways; start on the month the report is showing
  useEffect(() => {
    const box = scroller.current;
    const selected = box?.querySelector<HTMLElement>('[data-selected="true"]');
    if (box && selected) box.scrollLeft = selected.offsetLeft - box.clientWidth / 2;
  }, [data.length, selectedMonth]);

  if (data.length === 0) {
    return <p className="text-sm text-gray-600 text-center py-10">Nothing logged in this period yet.</p>;
  }

  const totals = STAT_KINDS.map(kind => ({ kind, hours: data.reduce((sum, point) => sum + point.byType[kind], 0) })).filter(row => row.hours > 0);
  const grand = totals.reduce((sum, row) => sum + row.hours, 0);

  return (
    <div className="flex flex-col gap-6">
      <div ref={scroller} className="overflow-x-auto -mx-1 px-1" style={{ scrollbarWidth: 'none' }}>
        <div className="relative pt-2" style={{ minWidth: data.length * MIN_SLOT, height: PLOT + 30 }}>
          {monthlyTarget > 0 && (
            <>
              <span className="absolute left-0 right-0 border-t-[1.5px] border-dashed border-gray-400 pointer-events-none" style={{ bottom: 22 + toPx(monthlyTarget) }} aria-hidden="true" />
              <span className="absolute right-0 pl-1 bg-white text-[11px] font-semibold text-gray-600 pointer-events-none" style={{ bottom: 26 + toPx(monthlyTarget) }} aria-hidden="true">
                {monthlyTarget}h
              </span>
            </>
          )}
          <div className="absolute inset-x-0 bottom-0 grid gap-1.5 items-end" style={{ gridTemplateColumns: `repeat(${data.length}, minmax(${MIN_SLOT - 6}px, 1fr))`, height: PLOT + 30 }}>
            {data.map(point => {
              const selected = point.month === selectedMonth;
              const { month, year } = parseMonthKey(point.month);
              const name = getMonthName(point.month);
              const parts = STAT_KINDS.filter(kind => point.byType[kind] > 0).reverse();
              return (
                <button
                  key={point.month}
                  type="button"
                  data-selected={selected}
                  onClick={() => onSelectMonth(point.month)}
                  aria-pressed={selected}
                  aria-label={`${name}: ${formatHoursMinutesShort(point.hours)}, ${point.studies} ${point.studies === 1 ? 'study' : 'studies'}`}
                  className="h-full flex flex-col justify-end items-center gap-2 active:!scale-100"
                >
                  {point.hours > 0 ? (
                    <motion.span
                      key={`${point.month}-${data.length}`}
                      className="w-full max-w-[28px] flex flex-col gap-px rounded-md overflow-hidden transition-opacity duration-200"
                      style={{ originY: 1, opacity: selected ? 1 : 0.45 }}
                      initial={{ scaleY: 0 }}
                      animate={{ scaleY: 1 }}
                      transition={{ duration: 0.45, ease }}
                      aria-hidden="true"
                    >
                      {parts.map(kind => (
                        <span key={kind} className="block" style={{ height: Math.max(2, toPx(point.byType[kind])), background: kindColour(kind) }} />
                      ))}
                    </motion.span>
                  ) : (
                    <span className="block w-full max-w-[28px] h-1 rounded bg-page" aria-hidden="true" />
                  )}
                  <span className={`h-4 text-center text-xs leading-4 ${selected ? 'font-extrabold text-ink' : 'font-semibold text-gray-500'}`} aria-hidden="true">
                    {compact ? name[0] : name.slice(0, 3)}
                    {spansYears && month === 1 && !compact ? ` ’${String(year).slice(-2)}` : ''}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {totals.length > 0 && (
        <div className="flex flex-col border-t border-gray-100 pt-1.5">
          {totals.map(({ kind, hours }) => (
            <div key={kind} className="min-h-[36px] flex items-center gap-3 text-[15px] text-gray-800">
              <span className="w-2.5 h-2.5 rounded-full" style={{ background: kindColour(kind) }} aria-hidden="true" />
              <span className="flex-1">{kindLabel(kind)}</span>
              <span className="text-[13px] text-gray-600 tabular-nums">{hours / grand < 0.01 ? '<1' : Math.round((hours / grand) * 100)}%</span>
              <span className="w-[72px] text-right font-bold text-ink tabular-nums">{formatHoursMinutesTight(hours)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default MonthChart;
