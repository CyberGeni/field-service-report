import React from 'react';
import { ChevronRight } from 'lucide-react';
import { cn } from '../../lib/utils';

/**
 * The surfaces every screen is built from.
 *
 * A Card is white with a radius of 24, a hairline border and a whisper of shadow,
 * padded 20 so its contents line up with the screen edge. A ListGroup is the
 * radius-20 container for rows; each ListRow is at least 56 tall.
 */
export const Card: React.FC<React.HTMLAttributes<HTMLElement> & { as?: 'section' | 'div' | 'article' }> = ({
  as: Tag = 'section',
  className,
  ...rest
}) => <Tag className={cn('bg-white border border-hair rounded-card shadow-card p-5', className)} {...rest} />;

export const CardTitle: React.FC<{ id?: string; title: React.ReactNode; detail?: React.ReactNode; action?: React.ReactNode; className?: string }> = ({
  id,
  title,
  detail,
  action,
  className
}) => (
  <div className={cn('flex items-start justify-between gap-3', className)}>
    <div className="min-w-0 flex flex-col gap-0.5">
      <h2 id={id} className="font-display text-lg font-semibold text-ink">{title}</h2>
      {detail && <p className="text-sm text-gray-600">{detail}</p>}
    </div>
    {action}
  </div>
);

export const ListGroup: React.FC<React.HTMLAttributes<HTMLDivElement> & { label?: string }> = ({ label, className, children, ...rest }) => (
  <div className="flex flex-col gap-2">
    {label && <h3 className="px-1 text-[13px] font-bold uppercase tracking-[0.04em] text-gray-600">{label}</h3>}
    <div className={cn('bg-white border border-hair rounded-list overflow-hidden divide-y divide-gray-100', className)} {...rest}>
      {children}
    </div>
  </div>
);

interface ListRowProps {
  icon?: React.ReactNode;
  title: React.ReactNode;
  detail?: React.ReactNode;
  value?: React.ReactNode;
  onClick?: () => void;
  chevron?: boolean;
  destructive?: boolean;
  className?: string;
  children?: React.ReactNode;
}

/** A row in a ListGroup: an optional icon, a title and second line, then a value, a control or a chevron */
export const ListRow: React.FC<ListRowProps> = ({ icon, title, detail, value, onClick, chevron = !!onClick, destructive, className, children }) => {
  const body = (
    <>
      {icon && <span className="shrink-0 flex">{icon}</span>}
      <span className="flex-1 min-w-0 flex flex-col gap-0.5 text-left">
        <span className={cn('text-base', destructive ? 'text-red-600 font-semibold' : 'text-ink')}>{title}</span>
        {detail && <span className="text-sm text-gray-600">{detail}</span>}
      </span>
      {value !== undefined && <span className="shrink-0 text-base font-semibold text-ink tabular-nums">{value}</span>}
      {children}
      {chevron && <ChevronRight size={18} className="shrink-0 text-gray-400" aria-hidden="true" />}
    </>
  );
  const rowClass = cn('w-full min-h-[56px] px-5 py-3 flex items-center gap-3.5', className);
  return onClick ? (
    <button type="button" onClick={onClick} className={cn(rowClass, 'hover:bg-gray-50 active:bg-gray-50 active:!scale-100')}>
      {body}
    </button>
  ) : (
    <div className={rowClass}>{body}</div>
  );
};

/** Small label over the page title: every screen opens the same way */
export const PageHeader: React.FC<{ eyebrow?: React.ReactNode; title: React.ReactNode; action?: React.ReactNode; className?: string }> = ({
  eyebrow,
  title,
  action,
  className
}) => (
  <header className={cn('px-1 pt-2 pb-1 flex items-start justify-between gap-3.5', className)}>
    <div className="min-w-0 flex flex-col gap-1.5">
      {eyebrow && <span className="text-sm font-semibold text-gray-600">{eyebrow}</span>}
      <h1 className="font-display text-[28px] leading-tight font-bold tracking-[-0.02em] text-ink">{title}</h1>
    </div>
    {action}
  </header>
);

export default Card;
