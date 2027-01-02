import { ServiceRecord, MonthlyStats, YearlyStats, Settings, Profile, FieldServicePlan, FieldServicePlanDay, SavedMonthPlan, ServiceActivity } from '../types';
import {
  getCurrentMonth,
  getCurrentServiceYearBounds,
  getDaysElapsedInMonth,
  getTotalMinutes,
  isInCurrentServiceYear,
  getMaxExtraHours,
  isPriorityFieldDay
} from './dateUtils';
import { getFieldDayOn } from './fieldDays';
import { getServiceTypeTargets, hasHourRequirement } from './serviceTypes';
import { isPreachingActivity } from './activityTypes';

/**
 * Minutes in a set of records, split by where the hours came from.
 *
 * Credits count toward the month exactly like preached time does - they are hours on
 * the report either way - but the split is kept so a screen can show what the month
 * was actually made of instead of one opaque figure.
 */
const splitMinutes = (records: ServiceRecord[]) => {
  let preaching = 0;
  let volunteer = 0;
  let school = 0;
  const byType: Record<ServiceActivity, number> = { h2h: 0, cart: 0, phone: 0, volunteer: 0, school: 0 };

  records.forEach(record => {
    const minutes = getTotalMinutes(record.hours, record.minutes);
    if (record.type === 'volunteer') volunteer += minutes;
    else if (record.type === 'school') school += minutes;
    else preaching += minutes;
    // Anything unrecognised counts as field service, as it does in the preaching total
    const kind: ServiceActivity = record.type in byType ? (record.type as ServiceActivity) : 'h2h';
    byType[kind] += minutes;
  });

  return { preaching, volunteer, school, byType, credit: volunteer + school, total: preaching + volunteer + school };
};

/** Hours of each kind in a set of records */
export const hoursByType = (records: ServiceRecord[]): Record<ServiceActivity, number> => {
  const { byType } = splitMinutes(records);
  return { h2h: byType.h2h / 60, cart: byType.cart / 60, phone: byType.phone / 60, volunteer: byType.volunteer / 60, school: byType.school / 60 };
};

/** The monthly and yearly targets: a pioneer's requirement, anyone else's own goal. */
const getTargets = (settings: Settings, profile?: Profile | null) =>
  profile?.service_type && hasHourRequirement(profile.service_type)
    ? getServiceTypeTargets(profile.service_type)
    : { monthlyTarget: settings.monthlyTarget, yearlyTarget: settings.yearlyTarget };

/**
 * What the month in progress has to carry: its even share of what the service year
 * still needs as the month began.
 *
 * The bare monthly requirement is the wrong figure once the year has run behind (or
 * ahead). Those hours have to land somewhere, and the months still to come are
 * already planned against this same share - so without it the month being worked
 * would be the one month that never carried any of the backlog, pushing it on and on
 * until the year ran out. Only hours logged before the month count, so the target
 * holds steady while the month itself is logged; getting ahead this month eases the
 * months after it instead.
 */
const getCurrentMonthShare = (
  records: ServiceRecord[],
  settings: Settings,
  month: string,
  profile?: Profile | null
): number => {
  const { monthlyTarget, yearlyTarget } = getTargets(settings, profile);
  if (!isInCurrentServiceYear(month)) return monthlyTarget;

  const { start, startYear, startMonth } = getCurrentServiceYearBounds();
  const monthStart = `${month}-01`;
  const loggedBefore = records
    .filter(record => record.date >= start && record.date < monthStart)
    .reduce((sum, record) => sum + getTotalMinutes(record.hours, record.minutes) / 60, 0);

  // This month and every one after it, up to the end of the service year
  const [year, monthNum] = month.split('-').map(Number);
  const monthsLeft = (startYear + 1 - year) * 12 + (startMonth - monthNum);
  if (monthsLeft <= 0) return monthlyTarget;

  const share = Math.max(0, yearlyTarget - loggedBefore) / monthsLeft;
  // Whole minutes, rounded up so the shares still add up to the year
  return Math.ceil(share * 60 - HOUR_EPSILON) / 60;
};

/**
 * The hours a month is held to.
 *
 * A finished month keeps the plain monthly target - it is what the report is read
 * against. The running month carries its share of the year (getCurrentMonthShare),
 * and a month still to come what the year leaves for it (getFutureMonthShare), so
 * the backlog shows up in the target of every month that can still make it up.
 */
export const getMonthTarget = (
  records: ServiceRecord[],
  settings: Settings,
  month: string,
  profile?: Profile | null
): number => {
  const current = getCurrentMonth();
  if (month === current) return getCurrentMonthShare(records, settings, month, profile);
  if (month > current) return getFutureMonthShare(records, settings, month, profile);
  return getTargets(settings, profile).monthlyTarget;
};

export const calculateMonthlyStats = (
  records: ServiceRecord[],
  settings: Settings,
  month: string,
  profile?: Profile | null
): MonthlyStats => {
  const monthRecords = records.filter(record => record.date.startsWith(month));

  const minutes = splitMinutes(monthRecords);
  const totalHours = minutes.total / 60;
  
  const targetHours = getMonthTarget(records, settings, month, profile);

  // Where the month should stand by now. Going by the plan when there is one, so a
  // month whose field days come late is not called behind before any of them came
  const pace = getPlannedPace(records, settings, month, targetHours);

  let expectedHoursByNow: number;
  let deficit: number;
  if (pace) {
    expectedHoursByNow = Math.min(targetHours, pace.dueByNow);
    deficit = pace.missedPlannedDay ? Math.max(0, expectedHoursByNow - totalHours) : 0;
  } else {
    // No field days to go by: a straight line through the month
    const currentDate = new Date();
    const [year, monthNum] = month.split('-').map(Number);
    const daysInMonth = new Date(year, monthNum, 0).getDate();
    const currentDay = currentDate.getMonth() === monthNum - 1 && currentDate.getFullYear() === year
      ? Math.min(currentDate.getDate(), daysInMonth)
      : daysInMonth;
    expectedHoursByNow = targetHours * (currentDay / daysInMonth);
    deficit = Math.max(0, expectedHoursByNow - totalHours);
  }

  const isOnTrack = deficit <= HOUR_EPSILON;
  const surplus = Math.max(0, totalHours - expectedHoursByNow);

  return {
    totalHours,
    preachingHours: minutes.preaching / 60,
    volunteerHours: minutes.volunteer / 60,
    schoolHours: minutes.school / 60,
    creditHours: minutes.credit / 60,
    targetHours,
    deficit,
    surplus,
    recordsCount: monthRecords.length,
    isOnTrack,
    expectedHoursByNow
  };
};

export const calculateYearlyStats = (
  records: ServiceRecord[],
  settings: Settings,
  profile?: Profile | null
): YearlyStats => {
  const currentDate = new Date();
  const { startYear, startMonth } = getCurrentServiceYearBounds();

  const yearRecords = records.filter(record => isInCurrentServiceYear(record.date));
  
  const minutes = splitMinutes(yearRecords);
  const totalHours = minutes.total / 60;
  
  // Use service type targets only if the service type has requirements
  // Otherwise, use custom settings
  const targetHours = (profile?.service_type && hasHourRequirement(profile.service_type))
    ? getServiceTypeTargets(profile.service_type).yearlyTarget
    : settings.yearlyTarget;
  
  // Whole calendar months already finished. The month in progress still counts as
  // remaining here - this card is about the year, and this month is still open to it.
  const monthsElapsed = Math.min(
    12,
    Math.max(0, (currentDate.getFullYear() - startYear) * 12 + (currentDate.getMonth() + 1 - startMonth))
  );
  const monthsRemaining = 12 - monthsElapsed;
  
  const hoursNeeded = Math.max(0, targetHours - totalHours);
  const hoursPerMonthNeeded = monthsRemaining > 0 ? hoursNeeded / monthsRemaining : 0;
  
  const expectedHoursByNow = (targetHours / 12) * monthsElapsed;
  const isOnTrack = totalHours >= expectedHoursByNow;
  
  return {
    totalHours,
    preachingHours: minutes.preaching / 60,
    creditHours: minutes.credit / 60,
    targetHours,
    monthsRemaining,
    hoursPerMonthNeeded,
    isOnTrack
  };
};

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

// Hours are only ever planned down to the minute, so anything finer is rounding noise
const HOUR_EPSILON = 1e-6;

// From this hour the rest of today is treated as spent and the plan starts tomorrow.
// Exported so screens know when a plan built earlier has gone stale.
export const PLAN_DAY_CUTOFF_HOUR = 18;

/**
 * Share `hours` out over days that each have their own ceiling.
 *
 * An even split alone would ask a two-hour Tuesday for four hours and quietly leave
 * the month short. So days that an even share would overrun are pinned to what they
 * actually have, and the hours they cannot take are re-spread over the days that
 * still have room - repeatedly, until either every hour has a home or every day is
 * full (classic water-filling).
 */
const allocateHours = (hoursNeeded: number, caps: number[]): number[] => {
  const allocations = new Array(caps.length).fill(0);
  if (hoursNeeded <= 0) return allocations;

  let open = caps.map((_, index) => index);
  let remaining = hoursNeeded;

  while (remaining > HOUR_EPSILON && open.length > 0) {
    const share = remaining / open.length;
    const stillOpen: number[] = [];

    open.forEach(index => {
      if (caps[index] <= share + HOUR_EPSILON) {
        allocations[index] = caps[index];
        remaining -= caps[index];
      } else {
        stillOpen.push(index);
      }
    });

    if (stillOpen.length === open.length) {
      // No day overran its ceiling at this share, so the rest can absorb it evenly
      stillOpen.forEach(index => { allocations[index] = share; });
      remaining = 0;
    }

    open = stillOpen;
  }

  return allocations;
};

type PlanCandidate = Omit<FieldServicePlanDay, 'plannedHours' | 'isMaxed'>;

/**
 * Take `hours` out of a run of days, using as few of them as it takes.
 *
 * Thinning the same hours across every day left in the month is the wrong answer to
 * being ahead: it has the user going out exactly as often as someone still chasing
 * the target, for an hour at a time. So only the earliest days needed to cover the
 * hours are called on - the month gets its time back as whole free days rather than
 * as a shorter afternoon everywhere - and the load is levelled across just those,
 * which beats maxing the first day and leaving a twenty-minute stub on the next.
 *
 * Days that go unused are left out of the plan entirely.
 */
const fillDays = (candidates: PlanCandidate[], hours: number): { days: FieldServicePlanDay[]; hoursPlaced: number } => {
  if (hours <= HOUR_EPSILON || candidates.length === 0) return { days: [], hoursPlaced: 0 };

  let capacityUsed = 0;
  let dayCount = 0;
  while (dayCount < candidates.length && capacityUsed < hours - HOUR_EPSILON) {
    capacityUsed += candidates[dayCount].potentialHours;
    dayCount++;
  }

  const chosen = candidates.slice(0, dayCount);
  const hoursPlaced = Math.min(hours, capacityUsed);
  const allocations = allocateHours(hoursPlaced, chosen.map(candidate => candidate.potentialHours));

  return {
    days: chosen.map((candidate, index) => ({
      ...candidate,
      plannedHours: allocations[index],
      isMaxed: allocations[index] >= candidate.potentialHours - HOUR_EPSILON
    })),
    hoursPlaced
  };
};

/**
 * What a month still in the future should carry of what the service year needs.
 *
 * Its own monthly target is the wrong figure to plan against: a year run ahead or
 * behind has to be made up somewhere, and spreading the remaining need over the
 * months left is what keeps the year reachable.
 */
const getFutureMonthShare = (
  records: ServiceRecord[],
  settings: Settings,
  month: string,
  profile?: Profile | null
): number => {
  const { monthlyTarget, yearlyTarget } = getTargets(settings, profile);

  // A month outside the running service year has no year-end to be pulled toward
  if (!isInCurrentServiceYear(month)) {
    return monthlyTarget;
  }

  const loggedThisServiceYear = records
    .filter(record => isInCurrentServiceYear(record.date))
    .reduce((sum, record) => sum + getTotalMinutes(record.hours, record.minutes) / 60, 0);

  // The month in progress has a plan of its own, and whatever that plan places is
  // already on its way to the year. Spreading it over the months after this one as
  // well would ask for those hours twice. Only what this month cannot fit - its
  // shortfall - is left for the months ahead to make up.
  const currentMonthPlan = generateFieldServicePlan(records, settings, getCurrentMonth(), profile);
  const plannedThisMonth = currentMonthPlan.hoursNeeded - currentMonthPlan.shortfallHours;

  const yearlyHoursNeeded = Math.max(0, yearlyTarget - loggedThisServiceYear - plannedThisMonth);
  if (yearlyHoursNeeded <= HOUR_EPSILON) return 0;

  // Whole months after this one, up to the end of the service year
  const today = new Date();
  const { startYear, startMonth } = getCurrentServiceYearBounds();
  const monthsRemaining =
    (startYear + 1 - today.getFullYear()) * 12 + (startMonth - (today.getMonth() + 1)) - 1;

  return monthsRemaining > 0 ? yearlyHoursNeeded / monthsRemaining : 0;
};

// How light the last planned day is next to the first when the month is
// front-loaded: the last of the days the plan uses is asked for 40% of what the
// first is, relative to the time each has.
const FRONT_LOAD_END_WEIGHT = 0.4;

// A front-loaded day asked for less than this is dropped and its time moved earlier:
// going out for twenty minutes is not a field day.
const FRONT_LOAD_MIN_DAY_HOURS = 0.5;

/** Weights sliding in a straight line from 1 on the first of `count` days to FRONT_LOAD_END_WEIGHT on the last. */
const taperWeights = (count: number): number[] =>
  Array.from({ length: count }, (_, index) =>
    count > 1 ? 1 - (1 - FRONT_LOAD_END_WEIGHT) * (index / (count - 1)) : 1
  );

/**
 * Share `hours` over days in date order, the earliest asked for the most.
 *
 * Like the even plan, it calls on as few days as it needs, earliest first - but sloped:
 * over the k days it uses, the first is asked for up to its full time and each later
 * one a straight-line smaller share of its own time, down to FRONT_LOAD_END_WEIGHT of
 * it on the last. k is the fewest days whose sloped time covers the hours, so the
 * first day lands at or just under its full time and the light days at the end leave
 * room to make up a day missed early on.
 *
 * When even every day sloped is not enough, the slope gives way: days are filled to
 * their ceiling from the front by bisecting a level above 1 that pushes the early days
 * to full and spreads the rest down the slope.
 */
const taperHours = (hours: number, candidates: PlanCandidate[]): { used: number; allocations: number[] } => {
  const caps = candidates.map(candidate => candidate.potentialHours);
  const totalCap = caps.reduce((sum, cap) => sum + cap, 0);
  if (hours >= totalCap - HOUR_EPSILON) return { used: caps.length, allocations: caps };

  for (let count = 1; count <= caps.length; count++) {
    const weights = taperWeights(count);
    const slopedTime = weights.reduce((sum, weight, index) => sum + weight * caps[index], 0);
    if (slopedTime >= hours - HOUR_EPSILON) {
      const level = hours / slopedTime;
      return { used: count, allocations: weights.map((weight, index) => level * weight * caps[index]) };
    }
  }

  // Every day, sloped, still falls short: raise the level past 1 with each day capped
  const weights = taperWeights(caps.length);
  const placedAt = (level: number) => caps.map((cap, index) => Math.min(cap, level * weights[index] * cap));
  const total = (level: number) => placedAt(level).reduce((sum, value) => sum + value, 0);
  let low = 1;
  let high = 1 / FRONT_LOAD_END_WEIGHT; // at this level every day is at its ceiling
  for (let step = 0; step < 60; step++) {
    const mid = (low + high) / 2;
    if (total(mid) < hours) low = mid;
    else high = mid;
  }
  return { used: caps.length, allocations: placedAt(high) };
};

/**
 * The front-loaded counterpart of fillDays: as few days as it takes, earliest first,
 * heaviest first. A day that would only be asked for a token amount drops out, latest
 * first, and its time goes to the days before it.
 */
const taperDays = (
  candidates: PlanCandidate[],
  hours: number
): { days: FieldServicePlanDay[]; hoursPlaced: number } => {
  if (hours <= HOUR_EPSILON || candidates.length === 0) return { days: [], hoursPlaced: 0 };

  let pool = candidates;
  let { used, allocations } = taperHours(hours, pool);
  let chosen = pool.slice(0, used);
  while (chosen.length > 1) {
    let tokenIndex = -1;
    allocations.forEach((value, index) => {
      if (value < FRONT_LOAD_MIN_DAY_HOURS - HOUR_EPSILON) tokenIndex = index;
    });
    if (tokenIndex === -1) break;
    pool = pool.filter(candidate => candidate !== chosen[tokenIndex]);
    ({ used, allocations } = taperHours(hours, pool));
    chosen = pool.slice(0, used);
  }

  const hoursPlaced = Math.min(hours, allocations.reduce((sum, value) => sum + value, 0));
  return {
    days: chosen.map((candidate, index) => ({
      ...candidate,
      plannedHours: allocations[index],
      isMaxed: allocations[index] >= candidate.potentialHours - HOUR_EPSILON
    })),
    hoursPlaced
  };
};

/**
 * What a saved front-loaded plan was built from. When any of it changes - the
 * target, the usual week, a day off or an extra day this month - the plan is stale.
 */
const getPlanFingerprint = (settings: Settings, month: string, targetHours: number): string =>
  JSON.stringify({
    target: Math.round(targetHours * 60),
    week: [...settings.fieldServiceDays]
      .sort((a, b) => a.day - b.day)
      .map(day => [day.day, day.type, day.potentialHours, isPriorityFieldDay(day), getMaxExtraHours(day)]),
    changes: (settings.dayOverrides ?? [])
      .filter(change => change.date.startsWith(month))
      .sort((a, b) => a.date.localeCompare(b.date))
      .map(change => (change.kind === 'off' ? [change.date, 'off'] : [change.date, change.type, change.potentialHours]))
  });

/**
 * Push days past their usual time to close a gap the usual week cannot cover.
 *
 * The time set aside for a day is a suggestion, not a wall: a 2h cart shift can run to
 * 3h and a 4h morning to 5h when that is what the target takes. Priority days carry
 * the extra first, spread evenly so no one day takes it all; the rest are only pushed
 * once every priority day is at its limit. Each day goes no further than its own
 * maxExtraHours - a cart shift fixed around work can be set to never stretch.
 *
 * `planned` holds each candidate's hours so far (by date) and is updated in place.
 * Returns what could not be placed even then.
 */
const stretchDays = (candidates: PlanCandidate[], planned: Map<string, number>, gap: number): number => {
  let remaining = gap;
  for (const group of [candidates.filter(c => c.isPriority), candidates.filter(c => !c.isPriority)]) {
    if (remaining <= HOUR_EPSILON) break;
    const room = group.map(c => Math.max(0, c.potentialHours + c.maxExtraHours - (planned.get(c.date) ?? 0)));
    const totalRoom = room.reduce((sum, value) => sum + value, 0);
    if (totalRoom <= HOUR_EPSILON) continue;
    const placing = Math.min(remaining, totalRoom);
    const extra = allocateHours(placing, room);
    group.forEach((c, index) => {
      if (extra[index] > HOUR_EPSILON) planned.set(c.date, (planned.get(c.date) ?? 0) + extra[index]);
    });
    remaining -= placing;
  }
  return Math.max(0, remaining);
};

const monthDate = (year: number, monthNum: number, day: number) =>
  `${year}-${String(monthNum).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

/**
 * The field days of a month from `startDay` on that the plan may call on: the usual
 * week with one-off changes applied, less any date in `skipDates`.
 */
const collectCandidates = (
  settings: Settings,
  year: number,
  monthNum: number,
  startDay: number,
  skipDates: Set<string> = new Set()
): PlanCandidate[] => {
  const daysInMonth = new Date(year, monthNum, 0).getDate();
  const candidates: PlanCandidate[] = [];

  for (let day = startDay; day <= daysInMonth; day++) {
    // Built from the parts rather than a Date so the day cannot shift timezone
    const dateString = monthDate(year, monthNum, day);
    if (skipDates.has(dateString)) continue;

    // A day marked off drops out here, and its hours fall to the days that are left;
    // a one-off extra day comes in here as a day like any other
    const fieldDay = getFieldDayOn(settings, dateString);
    if (!fieldDay) continue;

    candidates.push({
      date: dateString,
      dayName: DAY_NAMES[new Date(year, monthNum - 1, day).getDay()],
      type: fieldDay.type,
      potentialHours: fieldDay.potentialHours,
      maxExtraHours: fieldDay.maxExtraHours,
      isPriority: fieldDay.isPriority,
      isOneOff: fieldDay.source === 'override',
      note: fieldDay.note
    });
  }

  return candidates;
};

/**
 * Share `hoursNeeded` over the candidate days: priority days carry the month, the rest
 * are only called on for what is left over, and when every day at its usual time is
 * still short the days are stretched.
 */
const layOutDays = (candidates: PlanCandidate[], hoursNeeded: number, frontLoad: boolean): FieldServicePlanDay[] => {
  const toPlanDay = (candidate: PlanCandidate, plannedHours: number): FieldServicePlanDay => ({
    ...candidate,
    plannedHours,
    isMaxed: plannedHours >= candidate.potentialHours - HOUR_EPSILON
  });

  const fill = (group: PlanCandidate[], hours: number) => (frontLoad ? taperDays(group, hours) : fillDays(group, hours));
  const priorityFirst = fill(candidates.filter(candidate => candidate.isPriority), hoursNeeded);
  const fallback = fill(
    candidates.filter(candidate => !candidate.isPriority),
    hoursNeeded - priorityFirst.hoursPlaced
  );

  let days = [...priorityFirst.days, ...fallback.days].sort((a, b) => a.date.localeCompare(b.date));

  // Every day at its usual time and still short: stretch them
  const gap = hoursNeeded - priorityFirst.hoursPlaced - fallback.hoursPlaced;
  if (gap > HOUR_EPSILON) {
    const planned = new Map(days.map(day => [day.date, day.plannedHours]));
    stretchDays(candidates, planned, gap);
    days = candidates
      .filter(candidate => (planned.get(candidate.date) ?? 0) > HOUR_EPSILON)
      .map(candidate => toPlanDay(candidate, planned.get(candidate.date)!));
  }

  return days;
};

/** The first day of the running month the plan still looks ahead to: today, or tomorrow once it is evening. */
const getPlanStartDay = (today: Date): number =>
  today.getHours() >= PLAN_DAY_CUTOFF_HOUR ? today.getDate() + 1 : today.getDate();

/**
 * Where the running month should stand by now, going by the user's own field days
 * rather than by the calendar.
 *
 * A straight line through the month calls someone behind on the 10th when their field
 * days are all in the second half - they have missed nothing. So the month is laid out
 * as it would have been planned on the 1st, over every field day, and what that plan
 * put on the days already gone by is what is due. The user is only behind when one of
 * those days went by with nothing preached on it; hours a worked day came up short
 * are simply carried by the days ahead, as the live plan already does.
 *
 * Null when the month has no field days to plan against, or is not the running month.
 */
const getPlannedPace = (
  records: ServiceRecord[],
  settings: Settings,
  month: string,
  targetHours: number
): { dueByNow: number; missedPlannedDay: boolean } | null => {
  const [year, monthNum] = month.split('-').map(Number);
  const today = new Date();
  if (today.getFullYear() !== year || today.getMonth() + 1 !== monthNum) return null;

  const candidates = collectCandidates(settings, year, monthNum, 1);
  if (candidates.length === 0) return null;

  const planned = layOutDays(candidates, targetHours, Boolean(settings.frontLoad));
  const cutoff = monthDate(year, monthNum, getPlanStartDay(today));
  const worked = new Set(
    records.filter(r => r.date.startsWith(month) && isPreachingActivity(r.type)).map(r => r.date)
  );

  const gone = planned.filter(day => day.date < cutoff);
  return {
    dueByNow: gone.reduce((sum, day) => sum + day.plannedHours, 0),
    missedPlannedDay: gone.some(day => !worked.has(day.date))
  };
};

interface BuiltPlan {
  plan: FieldServicePlan;
  // A front-loaded plan freshly laid out for the running month, to be kept so it
  // holds steady. Null when the plan came from the saved one, or needs no saving.
  toSave: SavedMonthPlan | null;
}

const buildPlan = (
  records: ServiceRecord[],
  settings: Settings,
  month: string,
  profile?: Profile | null
): BuiltPlan => {
  const [year, monthNum] = month.split('-').map(Number);
  const today = new Date();
  const isCurrentMonth = today.getFullYear() === year && today.getMonth() + 1 === monthNum;
  const isPastMonth =
    !isCurrentMonth && new Date(year, monthNum - 1, 1) < new Date(today.getFullYear(), today.getMonth(), 1);

  let hoursNeeded: number;
  let targetHours = 0;
  let loggedHours = 0;
  if (isCurrentMonth || isPastMonth) {
    const monthlyStats = calculateMonthlyStats(records, settings, month, profile);
    targetHours = monthlyStats.targetHours;
    loggedHours = monthlyStats.totalHours;
    hoursNeeded = Math.max(0, monthlyStats.targetHours - monthlyStats.totalHours);
  } else {
    hoursNeeded = getFutureMonthShare(records, settings, month, profile);
  }

  const emptyPlan: FieldServicePlan = {
    days: [],
    hoursNeeded: 0,
    totalCapacity: 0,
    shortfallHours: 0,
    stretchedHours: 0,
    onPaceToMeetTarget: true
  };

  if (hoursNeeded <= 0) return { plan: emptyPlan, toSave: null };

  let startDay: number;
  if (isCurrentMonth) {
    // Past 6pm today is effectively spent, so the plan picks up tomorrow
    startDay = getPlanStartDay(today);
  } else if (isPastMonth) {
    return { plan: emptyPlan, toSave: null }; // nothing left to plan in a month already over
  } else {
    startDay = 1;
  }

  // A credit logged on a date says nothing about whether that day was worked, so it
  // must not take the day out of the plan.
  const workedDates = new Set(
    records.filter(r => r.date.startsWith(month) && isPreachingActivity(r.type)).map(r => r.date)
  );

  const dateOf = (day: number) => monthDate(year, monthNum, day);
  const candidates = collectCandidates(settings, year, monthNum, startDay, workedDates);

  const totalCapacity = candidates.reduce((sum, candidate) => sum + candidate.potentialHours, 0);
  const stretchCapacity = candidates.reduce(
    (sum, candidate) => sum + candidate.potentialHours + candidate.maxExtraHours,
    0
  );
  const shortfallHours = Math.max(0, hoursNeeded - stretchCapacity);
  const withSummary = (days: FieldServicePlanDay[]): FieldServicePlan => ({
    days,
    hoursNeeded,
    totalCapacity,
    shortfallHours,
    stretchedHours: days.reduce((sum, day) => sum + Math.max(0, day.plannedHours - day.potentialHours), 0),
    onPaceToMeetTarget: shortfallHours <= HOUR_EPSILON
  });

  const toPlanDay = (candidate: PlanCandidate, plannedHours: number): FieldServicePlanDay => ({
    ...candidate,
    plannedHours,
    isMaxed: plannedHours >= candidate.potentialHours - HOUR_EPSILON
  });

  // A front-loaded plan for the running month holds steady: the saved one is used as
  // long as it was built from the same target and days and the user is keeping up
  // with it - that is, has logged at least what it asked for on the days gone by.
  const steady = Boolean(settings.frontLoad) && isCurrentMonth;
  const fingerprint = steady ? getPlanFingerprint(settings, month, targetHours) : '';
  const saved = settings.monthPlan;
  if (steady && saved && saved.month === month && saved.fingerprint === fingerprint) {
    const startDate = dateOf(startDay);
    const dueByNow = saved.days
      .filter(day => day.date < startDate)
      .reduce((sum, day) => sum + day.hours, saved.loggedAtSave);

    if (loggedHours >= dueByNow - HOUR_EPSILON) {
      const savedHours = new Map(saved.days.map(day => [day.date, day.hours]));
      const days = candidates
        .filter(candidate => (savedHours.get(candidate.date) ?? 0) > HOUR_EPSILON)
        .map(candidate =>
          toPlanDay(candidate, Math.min(candidate.potentialHours + candidate.maxExtraHours, savedHours.get(candidate.date)!))
        );
      return { plan: withSummary(days), toSave: null };
    }
  }

  const days = layOutDays(candidates, hoursNeeded, Boolean(settings.frontLoad));

  return {
    plan: withSummary(days),
    toSave: steady
      ? { month, fingerprint, loggedAtSave: loggedHours, days: days.map(day => ({ date: day.date, hours: day.plannedHours })) }
      : null
  };
};

/**
 * The plan for a month: which of the set field days to go out on, and how long to
 * spend on each so the month lands on target.
 *
 * By default nothing about this is stored, and that is the point - it is rebuilt
 * from the records as they stand, so a day worked long enough to get ahead eases the
 * days after it, and a planned day that came and went unlogged pushes its hours onto
 * the days that are left.
 *
 * With "Front-load my month" on, the hours lean toward the start of the month and the
 * running month's plan is kept (settings.monthPlan) so each day's hours hold steady;
 * it is only laid out again when the user falls behind it or changes what it was
 * built from. See getMonthPlanToSave.
 */
export const generateFieldServicePlan = (
  records: ServiceRecord[],
  settings: Settings,
  month: string,
  profile?: Profile | null
): FieldServicePlan => buildPlan(records, settings, month, profile).plan;

/**
 * A freshly laid-out front-loaded plan for the running month that should be saved,
 * or null when the saved one still holds (or front-loading is off).
 */
export const getMonthPlanToSave = (
  records: ServiceRecord[],
  settings: Settings,
  profile?: Profile | null
): SavedMonthPlan | null => buildPlan(records, settings, getCurrentMonth(), profile).toSave;

export const getProgressPercentage = (current: number, target: number): number => {
  return Math.min(100, (current / target) * 100);
};

export const getStatusColor = (current: number, target: number): string => {
  const percentage = getProgressPercentage(current, target);
  if (percentage >= 100) return 'text-green-600';
  if (percentage >= 75) return 'text-blue-600';
  if (percentage >= 50) return 'text-yellow-600';
  return 'text-red-600';
};

export const getProgressBarColor = (current: number, target: number): string => {
  const percentage = getProgressPercentage(current, target);
  if (percentage >= 100) return 'bg-green-500';
  if (percentage >= 75) return 'bg-blue-500';
  if (percentage >= 50) return 'bg-yellow-500';
  return 'bg-red-500';
};
export interface MonthlyTotals {
  hours: number; // everything that counts toward the month, credits included
  preachingHours: number;
  volunteerHours: number;
  schoolHours: number;
  creditHours: number; // volunteer + school
  // Each kind of time on its own: field service, cart, telephone and the two credits
  byType: Record<ServiceActivity, number>;
  studies: number;
  dailyAverage: number;
  weeklyAverage: number;
}

const DAYS_PER_WEEK = 7;

// Only the two columns the stats views actually aggregate over
export interface VisitSummary {
  visit_date: string;
  student_id: string;
}

/**
 * Hours and unique bible studies for each of the given months, in one pass.
 *
 * Records and visits are already in memory by the time the stats screen renders, so
 * this stays synchronous: changing month or period must never wait on the network.
 */
export const calculateMonthlyTotals = (
  records: ServiceRecord[],
  visits: VisitSummary[],
  months: string[]
): Record<string, MonthlyTotals> => {
  const recordsByMonth = new Map<string, ServiceRecord[]>();
  const studentsByMonth = new Map<string, Set<string>>();

  records.forEach(record => {
    const monthKey = record.date.slice(0, 7);
    const forMonth = recordsByMonth.get(monthKey) || [];
    forMonth.push(record);
    recordsByMonth.set(monthKey, forMonth);
  });

  visits.forEach(visit => {
    const monthKey = visit.visit_date.slice(0, 7);
    const students = studentsByMonth.get(monthKey) || new Set<string>();
    students.add(visit.student_id);
    studentsByMonth.set(monthKey, students);
  });

  const totals: Record<string, MonthlyTotals> = {};

  months.forEach(monthKey => {
    const minutes = splitMinutes(recordsByMonth.get(monthKey) || []);
    const hours = minutes.total / 60;
    const daysElapsed = getDaysElapsedInMonth(monthKey);
    // A credit is awarded once, not earned a little at a time, so it has no daily
    // rate to report - dividing a lump sum by "days elapsed so far" would only
    // balloon into a nonsense projection the earlier in the month it lands (a
    // 30-hour school credit logged on day one would read as 210 hours a week).
    // The pace stats track preaching alone; Total Hours above still counts credits.
    const preachingHours = minutes.preaching / 60;
    const dailyAverage = daysElapsed > 0 ? preachingHours / daysElapsed : 0;

    totals[monthKey] = {
      hours,
      preachingHours,
      volunteerHours: minutes.volunteer / 60,
      schoolHours: minutes.school / 60,
      creditHours: minutes.credit / 60,
      byType: {
        h2h: minutes.byType.h2h / 60,
        cart: minutes.byType.cart / 60,
        phone: minutes.byType.phone / 60,
        volunteer: minutes.byType.volunteer / 60,
        school: minutes.byType.school / 60
      },
      studies: studentsByMonth.get(monthKey)?.size || 0,
      dailyAverage,
      // Averaged over the days lived so far, so a month in progress reads as the pace
      // it is actually being worked at rather than being diluted by days to come.
      weeklyAverage: dailyAverage * DAYS_PER_WEEK
    };
  });

  return totals;
};

/** Earliest and latest month holding any data, or null when there is none. */
export const getDataMonthBounds = (
  records: ServiceRecord[],
  visits: VisitSummary[]
): { first: string; last: string } | null => {
  let first: string | null = null;
  let last: string | null = null;

  const consider = (monthKey: string) => {
    if (!first || monthKey < first) first = monthKey;
    if (!last || monthKey > last) last = monthKey;
  };

  records.forEach(record => consider(record.date.slice(0, 7)));
  visits.forEach(visit => consider(visit.visit_date.slice(0, 7)));

  return first && last ? { first, last } : null;
};
