import React from 'react';
import { ChevronDown } from 'lucide-react';

type NativeSelectProps = React.SelectHTMLAttributes<HTMLSelectElement>;

/**
 * A native select that can't overflow its field.
 *
 * The browser's own arrow sits wherever the text ends, so a long option runs right
 * up to (or under) it and is cut off mid-letter. This draws its own arrow in space
 * the text is kept out of, and a value too long for the field ends in an ellipsis.
 * The open list is still the platform's own picker, which is what phones expect.
 *
 * Pass the field's look (padding, background, border, text size) as className.
 */
const NativeSelect = React.forwardRef<HTMLSelectElement, NativeSelectProps>(({ className = '', children, ...props }, ref) => (
  <div className="relative w-full min-w-0">
    <select
      ref={ref}
      {...props}
      className={`${className} block w-full min-w-0 appearance-none truncate !pr-10`}
    >
      {children}
    </select>
    <ChevronDown
      size={18}
      aria-hidden="true"
      className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-gray-500"
    />
  </div>
));
NativeSelect.displayName = 'NativeSelect';

export default NativeSelect;
