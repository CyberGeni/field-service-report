import { ServiceActivity } from '../../types';
import { ACTIVITY_META } from '../../utils/activityTypes';

interface TypeTilesProps<T extends ServiceActivity> {
  types: T[];
  value: T | null;
  onChange: (type: T) => void;
  label: string;
  // Types that already have time on this day get a small dot in their colour
  logged?: ServiceActivity[];
}

/**
 * Kinds of time as tiles: an icon over a short name, picked in the kind's own colour.
 * Three to a row for field service, cart and telephone; two for the credits.
 */
function TypeTiles<T extends ServiceActivity>({ types, value, onChange, label, logged = [] }: TypeTilesProps<T>) {
  return (
    <div role="radiogroup" aria-label={label} className={`grid gap-2.5 ${types.length >= 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
      {types.map(type => {
        const meta = ACTIVITY_META[type];
        const Icon = meta.icon;
        const on = value === type;
        return (
          <button
            key={type}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(type)}
            className="relative h-[68px] px-1.5 rounded-control flex flex-col items-center justify-center gap-2 text-sm font-semibold"
            style={
              on
                ? { border: `2px solid ${meta.accent}`, background: meta.tint + '66', color: meta.ink }
                : { border: '1px solid #e5e7eb', background: '#ffffff', color: '#374151' }
            }
          >
            <Icon size={22} aria-hidden="true" style={on ? undefined : { color: meta.accent }} />
            {meta.short}
            {logged.includes(type) && (
              <span className="absolute top-2 right-2 w-[7px] h-[7px] rounded-full" style={{ background: meta.accent }} aria-label="Has time logged" />
            )}
          </button>
        );
      })}
    </div>
  );
}

export default TypeTiles;
