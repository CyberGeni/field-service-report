import React from 'react';
import { cn } from '../../lib/utils';

type Variant = 'primary' | 'secondary' | 'tonal' | 'text' | 'destructive';
type Size = 'lg' | 'md' | 'sm';

const VARIANT: Record<Variant, string> = {
  primary: 'bg-blue-600 hover:bg-blue-700 text-white disabled:bg-gray-300',
  secondary: 'bg-white border border-gray-300 text-gray-800 hover:bg-gray-50',
  tonal: 'bg-page text-ink hover:bg-gray-200',
  text: 'bg-transparent text-blue-700 hover:bg-blue-50',
  destructive: 'bg-white border border-red-200 text-red-600 hover:bg-red-50'
};

const SIZE: Record<Size, string> = {
  lg: 'h-[52px] px-5 text-base',
  md: 'h-12 px-4 text-[15px]',
  sm: 'h-10 px-3.5 text-sm'
};

/** Button classes for the five kinds in the design: one primary per screen */
export const buttonClass = (variant: Variant = 'primary', size: Size = 'lg', className?: string) =>
  cn('rounded-control font-semibold inline-flex items-center justify-center gap-2 disabled:cursor-not-allowed', VARIANT[variant], SIZE[size], className);

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(({ variant = 'primary', size = 'lg', className, type = 'button', ...rest }, ref) => (
  <button ref={ref} type={type} className={buttonClass(variant, size, className)} {...rest} />
));
Button.displayName = 'Button';

/** Field classes: 52 tall, radius 14, a 2px blue ring when focused */
export const fieldClass = (invalid?: boolean, className?: string) =>
  cn(
    'w-full h-[52px] px-3.5 bg-white rounded-control border text-base text-ink placeholder:text-gray-500',
    'focus:border-2 focus:border-blue-600 focus:px-[13px] focus:shadow-[0_0_0_4px_rgba(37,99,235,0.12)]',
    invalid ? 'border-2 border-red-600 px-[13px]' : 'border-gray-300',
    className
  );

export const labelClass = 'block text-sm font-semibold text-gray-700';

export default Button;
