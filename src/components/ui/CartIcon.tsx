import React from 'react';

interface CartIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
}

/**
 * A literature cart seen from the front: the tall display board with its two shelves,
 * the base it stands on and the two wheels. Drawn on Lucide's 24px grid with the same
 * stroke, so it sits alongside the stock icons.
 */
const CartIcon: React.FC<CartIconProps> = ({ size = 24, strokeWidth = 2, ...rest }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    strokeLinejoin="round"
    {...rest}
  >
    <path d="M7 19V4a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v15" />
    <path d="M5 19h14" />
    <path d="M7 8h10M7 13.5h10" />
    <path d="M10 8V5M14 8V5M10 13.5v-3M14 13.5v-3" />
    <circle cx="8.5" cy="21.5" r="1" />
    <circle cx="15.5" cy="21.5" r="1" />
  </svg>
);

export default CartIcon;
