import React, { useLayoutEffect, useRef, useState } from 'react';

export interface SegmentedOption<T extends string> {
  value: T;
  label: React.ReactNode;
}

interface SegmentedProps<T extends string> {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  label: string;
  // Text colour of the chosen option; the pill itself is always white
  activeClassName?: string;
  className?: string;
  // The track behind the options; darker where the page itself is light grey
  trackClassName?: string;
  size?: 'md' | 'sm';
  // Column widths when the options should not share the row equally, e.g. "1.5fr 1fr 1fr"
  columns?: string;
}

// Track padding and the gap between options, in px
const PAD = 4;
const GAP = 4;

/**
 * A row of mutually exclusive choices whose white pill glides to the one picked.
 *
 * There is one pill, sized and placed from the chosen button and moved with a CSS
 * transform, so it travels between positions rather than vanishing from one and
 * appearing at the next - the eye follows the selection instead of having to find it
 * again. (It deliberately is not a Motion shared-layout element: inside a drawer that
 * is closing, one of those keeps the drawer from ever being removed.)
 */
function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  activeClassName = 'text-blue-700',
  className = '',
  trackClassName = 'bg-gray-100',
  size = 'md',
  columns
}: SegmentedProps<T>) {
  const count = options.length;
  const index = Math.max(0, options.findIndex(option => option.value === value));
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const [pill, setPill] = useState<{ left: number; width: number } | null>(null);
  // The first placement is not animated, so the pill never slides in from the left edge
  const placed = useRef(false);

  useLayoutEffect(() => {
    const measure = () => {
      const button = buttons.current[index];
      if (button) setPill({ left: button.offsetLeft, width: button.offsetWidth });
    };
    measure();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    const track = buttons.current[0]?.parentElement;
    if (observer && track) observer.observe(track);
    return () => observer?.disconnect();
  }, [index, count]);

  useLayoutEffect(() => {
    if (pill) placed.current = true;
  }, [pill]);

  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={`relative grid rounded-control ${trackClassName} ${className}`}
      style={{ gridTemplateColumns: columns ?? `repeat(${count}, minmax(0, 1fr))`, gap: GAP, padding: PAD }}
    >
      {pill && (
        <span
          aria-hidden="true"
          className="absolute rounded-chip bg-white shadow-step"
          style={{
            top: PAD,
            bottom: PAD,
            left: 0,
            width: pill.width,
            transform: `translateX(${pill.left}px)`,
            transition: placed.current ? 'transform 280ms cubic-bezier(0.22, 1, 0.36, 1), width 280ms cubic-bezier(0.22, 1, 0.36, 1)' : 'none'
          }}
        />
      )}
      {options.map((option, i) => {
        const on = option.value === value;
        return (
          <button
            key={option.value}
            ref={element => {
              buttons.current[i] = element;
            }}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(option.value)}
            className={`relative z-10 px-1 min-w-0 ${size === 'sm' ? 'h-10 text-sm' : 'h-11 text-[15px]'} rounded-chip font-semibold transition-colors duration-200 active:!scale-100 ${
              on ? activeClassName : 'text-gray-700 hover:text-gray-900'
            } ${on && !pill ? 'bg-white shadow-step' : ''}`}
          >
            <span className="flex items-center justify-center gap-2 truncate">{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export default Segmented;
