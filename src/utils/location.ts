import { PersonLocation } from '../types';
import { getDateString } from './dateUtils';

// Tiles are 256px squares; zoom 17 shows a street or two, enough to pick out a house
export const TILE_SIZE = 256;
export const MAP_ZOOM = 17;

/** A position as world pixels at a zoom level (Web Mercator, as every web map uses) */
export const toWorld = (lat: number, lng: number, zoom = MAP_ZOOM) => {
  const scale = TILE_SIZE * 2 ** zoom;
  const sin = Math.min(Math.max(Math.sin((lat * Math.PI) / 180), -0.9999), 0.9999);
  return {
    x: ((lng + 180) / 360) * scale,
    y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * scale
  };
};

export const fromWorld = (x: number, y: number, zoom = MAP_ZOOM) => {
  const scale = TILE_SIZE * 2 ** zoom;
  const lng = (x / scale) * 360 - 180;
  const n = Math.PI - (2 * Math.PI * y) / scale;
  const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
  return { lat, lng };
};

/** Ground metres covered by one screen pixel at this latitude */
export const metresPerPixel = (lat: number, zoom = MAP_ZOOM) =>
  (156543.03392 * Math.cos((lat * Math.PI) / 180)) / 2 ** zoom;

export type PinError = 'unsupported' | 'denied' | 'unavailable' | 'timeout';

export const PIN_ERROR_TEXT: Record<PinError, string> = {
  unsupported: 'This phone can’t share its location with the app. Type the address instead.',
  denied: 'Location is turned off for trackah. Allow it in your phone’s settings to drop a pin.',
  unavailable: 'Your phone couldn’t find where you are. Try again outside, or type the address.',
  timeout: 'Finding your location took too long. Try again, or type the address.'
};

/**
 * Ask the phone where it is, once. High accuracy is worth the extra second here: the
 * whole point is to find one door again.
 */
export const dropPinHere = (): Promise<PersonLocation> =>
  new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject('unsupported' satisfies PinError);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      position =>
        resolve({
          lat: Number(position.coords.latitude.toFixed(6)),
          lng: Number(position.coords.longitude.toFixed(6)),
          accuracy: Math.round(position.coords.accuracy),
          pinned_at: getDateString(new Date())
        }),
      error =>
        reject(
          (error.code === error.PERMISSION_DENIED ? 'denied' : error.code === error.TIMEOUT ? 'timeout' : 'unavailable') satisfies PinError
        ),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  });

/** "Accurate to about 10 m" */
export const describeAccuracy = (accuracy?: number): string | null => {
  if (!accuracy) return null;
  if (accuracy >= 1000) return `Accurate to about ${(accuracy / 1000).toFixed(1)} km`;
  const rounded = accuracy < 20 ? Math.max(5, Math.round(accuracy / 5) * 5) : Math.round(accuracy / 10) * 10;
  return `Accurate to about ${rounded} m`;
};

/**
 * A link that opens the phone's own maps app with directions to the pin: Apple Maps
 * on an iPhone or iPad, Google Maps (app or site) everywhere else.
 */
export const directionsUrl = ({ lat, lng }: Pick<PersonLocation, 'lat' | 'lng'>): string => {
  const apple = typeof navigator !== 'undefined' && /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent) && 'ontouchend' in document;
  return apple
    ? `https://maps.apple.com/?daddr=${lat},${lng}&dirflg=w`
    : `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
};
