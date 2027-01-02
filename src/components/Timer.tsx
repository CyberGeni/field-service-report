import React from 'react';
import { GraduationCap, Pause, Play, Square } from 'lucide-react';
import { PreachingActivity, TimerState } from '../types';
import { formatHoursMinutesShort, getTimerDisplay } from '../utils/dateUtils';
import { ACTIVITY_META } from '../utils/activityTypes';
import Segmented from './ui/Segmented';
import Card from './ui/Card';

interface TimerProps {
  timerState: TimerState;
  onStart: () => void;
  onPause: () => void;
  onStop: () => void;
  onSetServiceType: (type: PreachingActivity) => void;
  // Hours the plan asks of today; null when it asks none
  targetHours: number | null;
  // Opens the credit sheet; left out when this user has no credits to log
  onLogCredit?: () => void;
}

const HOUR_MS = 3600000;

/**
 * The session in progress: what kind of service, how long so far, and how that
 * stands against what the plan asks of today.
 *
 * One big number and a thin bar toward today's planned hours. On a day the plan asks
 * nothing of, the bar fills once an hour instead, so it still shows time passing.
 */
const Timer: React.FC<TimerProps> = ({ timerState, onStart, onPause, onStop, onSetServiceType, targetHours, onLogCredit }) => {
  const running = timerState.isRunning && !timerState.isPaused;
  const paused = timerState.isPaused;
  const idle = !running && !paused;
  const elapsed = timerState.totalTime;
  const accent = ACTIVITY_META[timerState.serviceType].accent;

  const targetMs = targetHours && targetHours > 0 ? targetHours * HOUR_MS : null;
  const progress = targetMs ? Math.min(1, elapsed / targetMs) : (elapsed % HOUR_MS) / HOUR_MS;
  const leftHours = targetMs ? Math.max(0, targetMs - elapsed) / HOUR_MS : 0;

  const caption = targetMs
    ? idle
      ? `${formatHoursMinutesShort(targetHours!)} planned for today`
      : leftHours > 0
        ? `${formatHoursMinutesShort(leftHours)} left of today’s ${formatHoursMinutesShort(targetHours!)}`
        : 'Today’s plan reached'
    : 'Nothing planned for today';

  const status = running ? 'Running' : paused ? 'Paused' : 'Ready when you are';
  const statusColour = running ? 'text-blue-700' : paused ? 'text-amber-800' : 'text-gray-600';

  return (
    <Card aria-label="Timer" className="pt-5 pb-4 flex flex-col gap-6">
      <Segmented<PreachingActivity>
        label="Type of service"
        value={timerState.serviceType}
        onChange={onSetServiceType}
        trackClassName="bg-gray-200"
        size="sm"
        columns="1.5fr 1fr 1fr"
        options={[
          { value: 'h2h', label: 'Field service' },
          { value: 'cart', label: 'Cart' },
          { value: 'phone', label: 'Telephone' }
        ]}
      />

      <div className="flex flex-col items-center gap-2 pt-1.5" aria-live="polite">
        <span className={`text-[13px] font-bold uppercase tracking-[0.04em] ${statusColour}`}>{status}</span>
        <span
          className="font-display text-[56px] leading-[1.05] font-bold tracking-[-0.03em] text-ink tabular-nums"
          aria-label={`Time ${getTimerDisplay(elapsed)}`}
        >
          {getTimerDisplay(elapsed)}
        </span>
        <span className="text-sm text-gray-600 text-center">{caption}</span>
      </div>

      <div className="h-1.5 rounded-full bg-blue-50 overflow-hidden" aria-hidden="true">
        <span
          className="block h-full rounded-full"
          style={{
            width: `${progress * 100}%`,
            background: accent,
            transition: 'width 500ms cubic-bezier(0.22, 1, 0.36, 1), background-color 250ms ease'
          }}
        />
      </div>

      {idle ? (
        <button type="button" onClick={onStart} className="h-14 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white text-[17px] font-semibold flex items-center justify-center gap-3">
          <Play size={20} fill="currentColor" aria-hidden="true" />
          Start
        </button>
      ) : (
        // Side by side with equal halves when there is room. On a narrow phone the
        // pause button shrinks to its icon so "Stop and save" keeps one line.
        <div className="flex gap-3">
          <button
            type="button"
            onClick={running ? onPause : onStart}
            aria-label={running ? 'Pause' : 'Resume'}
            className="h-14 w-14 shrink-0 min-[380px]:w-auto min-[380px]:flex-1 rounded-2xl bg-page hover:bg-gray-200 text-ink text-base font-semibold flex items-center justify-center gap-2.5"
          >
            {running ? <Pause size={18} fill="currentColor" aria-hidden="true" /> : <Play size={18} fill="currentColor" aria-hidden="true" />}
            <span className="hidden min-[380px]:inline" aria-hidden="true">{running ? 'Pause' : 'Resume'}</span>
          </button>
          <button type="button" onClick={onStop} className="h-14 flex-1 min-w-0 px-3 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white text-base font-semibold flex items-center justify-center gap-2.5 whitespace-nowrap">
            <Square size={16} fill="currentColor" aria-hidden="true" />
            Stop and save
          </button>
        </div>
      )}

      {onLogCredit && (
        <button type="button" onClick={onLogCredit} className="h-11 text-[15px] font-semibold text-blue-700 flex items-center justify-center gap-2.5 -mt-2">
          <GraduationCap size={18} aria-hidden="true" />
          Log school or volunteer time instead
        </button>
      )}
    </Card>
  );
};

export default Timer;
