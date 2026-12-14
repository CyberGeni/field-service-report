import React from 'react';
import { cn } from '../../lib/utils';

interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  labelledBy?: string;
  disabled?: boolean;
  className?: string;
}

/** An on/off switch; settings use these instead of checkboxes. 52 by 32, inside a 44-tall tap area. */
const Switch: React.FC<SwitchProps> = ({ checked, onChange, label, labelledBy, disabled, className }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={labelledBy ? undefined : label}
    aria-labelledby={labelledBy}
    disabled={disabled}
    onClick={() => onChange(!checked)}
    className={cn('shrink-0 h-11 flex items-center active:!scale-100 disabled:opacity-50', className)}
  >
    <span className={cn('w-[52px] h-8 rounded-full p-[3px] flex transition-colors duration-200', checked ? 'bg-blue-600' : 'bg-gray-300')}>
      <span
        className="w-[26px] h-[26px] rounded-full bg-white shadow-knob transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
        style={{ transform: checked ? 'translateX(20px)' : 'translateX(0)' }}
      />
    </span>
  </button>
);

export default Switch;
