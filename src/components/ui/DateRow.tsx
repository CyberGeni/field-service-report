import React from 'react';
import { CalendarDays, ChevronRight } from 'lucide-react';
import { getDateString } from '../../utils/dateUtils';
import { cn } from '../../lib/utils';

interface DateRowProps {
  id: string;
  label: string;
  // YYYY-MM-DD
  value: string;
  onChange: (value: string) => void;
  min?: string;
  max?: string;
  className?: string;
}

/** "Today, Monday 14 December" / "Yesterday, Sunday 13 December" / "Friday 4 December 2025" */
export const describeDate = (value: string): string => {
  if (!value) return 'Pick a date';
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  const now = new Date();
  const today = getDateString(now);
  const yesterday = getDateString(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
  const tomorrow = getDateString(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));
  const long = date.toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    ...(y !== now.getFullYear() ? { year: 'numeric' } : {})
  });
  if (value === today) return `Today, ${long}`;
  if (value === yesterday) return `Yesterday, ${long}`;
  if (value === tomorrow) return `Tomorrow, ${long}`;
  return long;
};

/**
 * A date shown as a readable row, with the phone's own date picker underneath: the
 * native field covers the whole row but is invisible, so a tap anywhere opens it.
 */
const DateRow: React.FC<DateRowProps> = ({ id, label, value, onChange, min, max, className }) => (
  <div className={cn('relative min-h-[56px] pl-3.5 pr-3 border border-gray-200 rounded-control bg-white flex items-center gap-3.5 focus-within:border-blue-600 focus-within:ring-4 focus-within:ring-blue-600/10', className)}>
    <CalendarDays size={20} className="shrink-0 text-gray-600" aria-hidden="true" />
    <span className="flex-1 min-w-0 flex flex-col gap-px py-2" aria-hidden="true">
      <span className="text-[13px] text-gray-600">{label}</span>
      <span className="text-base font-semibold text-ink truncate">{describeDate(value)}</span>
    </span>
    <ChevronRight size={18} className="shrink-0 text-gray-400" aria-hidden="true" />
    <input
      id={id}
      type="date"
      aria-label={label}
      value={value}
      min={min}
      max={max}
      onChange={event => event.target.value && onChange(event.target.value)}
      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer !max-w-none"
    />
  </div>
);

export default DateRow;
