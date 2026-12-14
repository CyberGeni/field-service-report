import { ServiceActivity } from '../../types';
import { ACTIVITY_META } from '../../utils/activityTypes';

/** Every kind of time, in the order they're stacked and listed on the Stats page */
export const STAT_KINDS: ServiceActivity[] = ['h2h', 'cart', 'phone', 'volunteer', 'school'];

export const kindColour = (kind: ServiceActivity) => ACTIVITY_META[kind].accent;
export const kindLabel = (kind: ServiceActivity) => ACTIVITY_META[kind].short;
