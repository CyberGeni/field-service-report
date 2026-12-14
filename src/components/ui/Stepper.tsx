import React, { useEffect, useRef, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { cn } from '../../lib/utils';

interface BoxProps {
  display: React.ReactNode;
  unit: string;
  // Spoken names, e.g. "hour" / "fifteen minutes"
  stepName: string;
  onStep: (direction: 1 | -1) => void;
  canDown: boolean;
  canUp: boolean;
  // Text put in the field when the number is tapped, and how it is read back
  editValue: string;
  onCommit: (text: string) => void;
  inputMode: 'numeric' | 'decimal';
  ariaLabel: string;
}

/**
 * One box of the stepper: minus, the value, plus. The value itself is a button -
 * tapping it turns it into a field so a long figure can be typed instead of stepped.
 */
const StepBox: React.FC<BoxProps> = ({ display, unit, stepName, onStep, canDown, canUp, editValue, onCommit, inputMode, ariaLabel }) => {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState('');
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editing) input.current?.select();
  }, [editing]);

  const commit = () => {
    setEditing(false);
    if (text.trim() !== '') onCommit(text.trim());
  };

  const stepButton = 'w-11 h-11 shrink-0 rounded-chip bg-white text-gray-700 shadow-step flex items-center justify-center disabled:opacity-40 disabled:shadow-none';

  return (
    <div className="h-14 rounded-control bg-page flex items-center justify-between px-1.5 gap-1">
      <button type="button" aria-label={`One ${stepName} less`} disabled={!canDown} onClick={() => onStep(-1)} className={stepButton}>
        <Minus size={18} aria-hidden="true" />
      </button>
      {editing ? (
        <input
          ref={input}
          aria-label={ariaLabel}
          inputMode={inputMode}
          value={text}
          onChange={e => setText(e.target.value.replace(inputMode === 'decimal' ? /[^\d.,]/g : /\D/g, ''))}
          onBlur={commit}
          onKeyDown={e => {
            if (e.key === 'Enter') commit();
            if (e.key === 'Escape') setEditing(false);
          }}
          className="w-full min-w-0 h-11 bg-white rounded-chip text-center text-[22px] font-bold text-ink tabular-nums border-2 border-blue-600"
        />
      ) : (
        <button
          type="button"
          aria-label={`${ariaLabel}, tap to type`}
          onClick={() => {
            setText(editValue);
            setEditing(true);
          }}
          className="flex-1 min-w-0 h-11 flex items-center justify-center text-[22px] font-bold text-ink tabular-nums active:!scale-100"
        >
          {/* Centred in the box as a pair; the number and its unit share a baseline */}
          <span className="flex items-baseline gap-0.5 leading-7">
            {display}
            <span className="text-sm font-semibold text-gray-600">{unit}</span>
          </span>
        </button>
      )}
      <button type="button" aria-label={`One ${stepName} more`} disabled={!canUp} onClick={() => onStep(1)} className={stepButton}>
        <Plus size={18} aria-hidden="true" />
      </button>
    </div>
  );
};

interface TimeStepperProps {
  // Total minutes
  value: number;
  onChange: (minutes: number) => void;
  // Upper bound in minutes (a day is 24h; a credit can be more)
  max?: number;
  // Hide the minutes box, for figures like a monthly hour target
  hoursOnly?: boolean;
  minuteStep?: number;
  label: string;
  labelledBy?: string;
  className?: string;
}

/**
 * The one way to enter a length of time anywhere in the app: hours step by 1,
 * minutes by 15, and either number can be tapped to type. Typing "1.5" in the hours
 * box means an hour and a half.
 */
const TimeStepper: React.FC<TimeStepperProps> = ({ value, onChange, max = 24 * 60, hoursOnly = false, minuteStep = 15, label, labelledBy, className }) => {
  const clamp = (minutes: number) => Math.max(0, Math.min(max, Math.round(minutes)));
  const hours = Math.floor(value / 60);
  const minutes = value % 60;

  const hourBox = (
    <StepBox
      display={hours}
      unit="h"
      stepName="hour"
      canDown={value > 0}
      canUp={value < max}
      onStep={direction => onChange(clamp(direction === 1 ? value + 60 : value >= 60 ? value - 60 : 0))}
      editValue={String(hours)}
      inputMode="decimal"
      ariaLabel={`${hours} hours`}
      onCommit={text => {
        const typed = parseFloat(text.replace(',', '.'));
        if (Number.isNaN(typed)) return;
        // A whole number keeps the minutes; a fraction sets them
        onChange(clamp(Number.isInteger(typed) && !hoursOnly ? typed * 60 + minutes : typed * 60));
      }}
    />
  );

  if (hoursOnly) {
    return (
      <div role="group" aria-label={labelledBy ? undefined : label} aria-labelledby={labelledBy} className={className}>
        {hourBox}
      </div>
    );
  }

  return (
    <div role="group" aria-label={labelledBy ? undefined : label} aria-labelledby={labelledBy} className={cn('grid grid-cols-2 gap-2.5', className)}>
      {hourBox}
      <StepBox
        display={String(minutes).padStart(2, '0')}
        unit="m"
        stepName={minuteStep === 15 ? 'fifteen minutes' : `${minuteStep} minutes`}
        canDown={value > 0}
        canUp={value < max}
        onStep={direction => {
          if (direction === 1) onChange(clamp((Math.floor(value / minuteStep) + 1) * minuteStep));
          else onChange(clamp((Math.ceil(value / minuteStep) - 1) * minuteStep));
        }}
        editValue={String(minutes)}
        inputMode="numeric"
        ariaLabel={`${minutes} minutes`}
        onCommit={text => {
          const typed = parseInt(text, 10);
          if (Number.isNaN(typed)) return;
          onChange(clamp(hours * 60 + typed));
        }}
      />
    </div>
  );
};

export default TimeStepper;
