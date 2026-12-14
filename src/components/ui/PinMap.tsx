import React, { useLayoutEffect, useRef, useState } from 'react';
import { PersonLocation } from '../../types';
import { fromWorld, MAP_ZOOM, metresPerPixel, TILE_SIZE, toWorld } from '../../utils/location';
import { cn } from '../../lib/utils';

interface PinMapProps {
  location: Pick<PersonLocation, 'lat' | 'lng' | 'accuracy'>;
  height: number;
  // Given, the map can be dragged under the pin to move it; left out, it stays put
  onMove?: (position: { lat: number; lng: number }) => void;
  // A small label over the map, e.g. "Drag the map to move the pin"
  badge?: React.ReactNode;
  badgePosition?: 'top' | 'bottom';
  className?: string;
}

/**
 * A street map with the pin in the middle, drawn from OpenStreetMap tiles.
 *
 * The pin never moves on screen: to put it somewhere else the map is dragged under
 * it, the way a phone's own maps place a pin, which is far easier to do accurately
 * with a thumb than dragging a small marker. Without a signal the tiles do not load,
 * but the pin and its circle still show.
 */
const PinMap: React.FC<PinMapProps> = ({ location, height, onMove, badge, badgePosition = 'top', className }) => {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(340);
  const [drag, setDrag] = useState({ x: 0, y: 0 });
  const start = useRef<{ x: number; y: number; id: number } | null>(null);

  useLayoutEffect(() => {
    const element = box.current;
    if (!element) return;
    setWidth(element.clientWidth || 340);
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => setWidth(element.clientWidth || 340));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const centre = toWorld(location.lat, location.lng);
  const left = centre.x - width / 2 - drag.x;
  const top = centre.y - height / 2 - drag.y;
  const count = 2 ** MAP_ZOOM;
  const tiles: { key: string; x: number; y: number; src: string }[] = [];
  for (let tx = Math.floor(left / TILE_SIZE); tx <= Math.floor((left + width) / TILE_SIZE); tx++) {
    for (let ty = Math.floor(top / TILE_SIZE); ty <= Math.floor((top + height) / TILE_SIZE); ty++) {
      if (ty < 0 || ty >= count) continue;
      const wrapped = ((tx % count) + count) % count;
      tiles.push({
        key: `${tx}/${ty}`,
        x: tx * TILE_SIZE - left,
        y: ty * TILE_SIZE - top,
        src: `https://tile.openstreetmap.org/${MAP_ZOOM}/${wrapped}/${ty}.png`
      });
    }
  }

  const ring = location.accuracy ? Math.min(width / 2 - 8, Math.max(14, location.accuracy / metresPerPixel(location.lat))) : 0;

  const end = () => {
    if (!start.current) return;
    start.current = null;
    if (onMove && (Math.abs(drag.x) > 2 || Math.abs(drag.y) > 2)) {
      const moved = fromWorld(centre.x - drag.x, centre.y - drag.y);
      onMove({ lat: Number(moved.lat.toFixed(6)), lng: Number(moved.lng.toFixed(6)) });
    }
    setDrag({ x: 0, y: 0 });
  };

  return (
    <div
      ref={box}
      className={cn('relative overflow-hidden bg-[#eef2f6] select-none', onMove ? 'cursor-grab active:cursor-grabbing touch-none' : '', className)}
      style={{ height }}
      onPointerDown={
        onMove
          ? event => {
              start.current = { x: event.clientX - drag.x, y: event.clientY - drag.y, id: event.pointerId };
              event.currentTarget.setPointerCapture(event.pointerId);
            }
          : undefined
      }
      onPointerMove={
        onMove
          ? event => {
              if (!start.current) return;
              setDrag({ x: event.clientX - start.current.x, y: event.clientY - start.current.y });
            }
          : undefined
      }
      onPointerUp={onMove ? end : undefined}
      onPointerCancel={onMove ? end : undefined}
    >
      {tiles.map(tile => (
        <img
          key={tile.key}
          src={tile.src}
          alt=""
          draggable={false}
          loading="lazy"
          referrerPolicy="strict-origin-when-cross-origin"
          className="absolute max-w-none pointer-events-none"
          style={{ left: tile.x, top: tile.y, width: TILE_SIZE, height: TILE_SIZE }}
          onError={event => (event.currentTarget.style.visibility = 'hidden')}
        />
      ))}

      {/* The pin, always in the middle; its point sits exactly on the position */}
      <svg className="absolute inset-0 pointer-events-none" width={width} height={height} aria-hidden="true">
        {ring > 0 && <circle cx={width / 2} cy={height / 2} r={ring} fill="#2563eb" fillOpacity="0.12" stroke="#2563eb" strokeOpacity="0.3" />}
        <ellipse cx={width / 2} cy={height / 2 + 1} rx="5" ry="2" fill="#111827" fillOpacity="0.25" />
        <g transform={`translate(${width / 2 - 14} ${height / 2 - 36})`}>
          <path d="M14 0C6.3 0 0 6.1 0 13.7 0 24 14 36 14 36s14-12 14-22.3C28 6.1 21.7 0 14 0z" fill="#2563eb" stroke="#ffffff" strokeWidth="2" />
          <circle cx="14" cy="13.5" r="5" fill="#ffffff" />
        </g>
      </svg>

      {badge && (
        <span
          className={`absolute left-2.5 ${badgePosition === 'top' ? 'top-2.5' : 'bottom-2.5'} px-2.5 py-1 rounded-full bg-white/95 text-xs font-semibold text-gray-700 shadow-sm pointer-events-none`}
        >
          {badge}
        </span>
      )}
      <a
        href="https://www.openstreetmap.org/copyright"
        target="_blank"
        rel="noreferrer"
        className="absolute right-1 bottom-1 px-1 rounded bg-white/80 text-[10px] text-gray-600"
        onPointerDown={event => event.stopPropagation()}
      >
        © OpenStreetMap
      </a>
    </div>
  );
};

export default PinMap;
