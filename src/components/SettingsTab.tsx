import React, { useEffect, useRef, useState } from 'react';
import { AuthError } from '@supabase/supabase-js';
import { Bell, CalendarMinus, CalendarPlus, Camera, ChevronRight, HardHat, LogOut, Plus, Trash2, UserRound, X } from 'lucide-react';
import { FieldServiceDay, PreachingActivity, Profile, Settings } from '../types';
import { getServiceTypeLabel, getServiceTypeTargets, hasHourRequirement } from '../utils/serviceTypes';
import { formatHoursMinutesTight, getDateString, getMaxExtraHours, isPriorityFieldDay, MAX_EXTRA_HOURS_LIMIT } from '../utils/dateUtils';
import { withDayOverride } from '../utils/fieldDays';
import { getActivityLabel, PREACHING_ACTIVITIES } from '../utils/activityTypes';
import { getErrorMessage } from '../utils/errors';
import { useToast } from './ui/toast';
import BottomSheet, { SheetBody, SheetFooter, SheetHeader } from './ui/BottomSheet';
import Button, { fieldClass, labelClass } from './ui/Button';
import Switch from './ui/Switch';
import TimeStepper from './ui/Stepper';
import TypeTiles from './ui/TypeTiles';
import Segmented from './ui/Segmented';
import { PageHeader } from './ui/Card';
import NotifySettings from './notify/NotifySettings';
import { useNotifyPrefs } from '../hooks/useNotifyPrefs';
import { permissionState } from '../utils/notifications';

interface SettingsTabProps {
  settings: Settings;
  profile?: Profile | null;
  onUpdateSettings: (settings: Partial<Settings>) => void;
  onUpdateProfile?: (updates: Partial<Profile>) => Promise<void>;
  onUploadAvatar?: (file: File) => Promise<{ data: string | null; error: Error | null }>;
  onSignOut: () => Promise<{ error: AuthError | null }>;
}

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
// Monday first, the way most people think of their week
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

const dayLabel = (day: number, type: PreachingActivity) => `${DAY_NAMES[day]} - ${getActivityLabel(type)}`;

const sectionTitle = 'px-2 text-[13px] font-bold uppercase tracking-[0.04em] text-gray-600';
const listClass = 'bg-white border border-hair rounded-list overflow-hidden divide-y divide-gray-100';

// ── A field service day ──────────────────────────────────────────────────────

interface FieldDaySheetProps {
  open: boolean;
  // The day being edited, or null to add one
  editing: FieldServiceDay | null;
  existingDays: FieldServiceDay[];
  onClose: () => void;
  onSave: (day: FieldServiceDay, replacing: number | null) => void;
  onDelete: (day: number) => void;
}

const FieldDaySheet: React.FC<FieldDaySheetProps> = ({ open, editing, existingDays, onClose, onSave, onDelete }) => {
  const blank = (): FieldServiceDay => {
    const used = existingDays.map(day => day.day);
    const first = WEEK_ORDER.find(day => !used.includes(day)) ?? 1;
    return { day: first, type: 'h2h', potentialHours: 2, label: dayLabel(first, 'h2h') };
  };
  const [draft, setDraft] = useState<FieldServiceDay>(blank);

  // Filled in when the sheet opens, and only then. Settings change under this sheet
  // when a sync lands, and refilling on every change threw away what was being edited.
  const wasOpen = useRef(false);
  useEffect(() => {
    if (open && !wasOpen.current) setDraft(editing ? { ...editing } : blank());
    wasOpen.current = open;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const taken = existingDays.filter(day => day.day !== editing?.day).map(day => day.day);
  const clash = taken.includes(draft.day);
  const minutes = Math.round(draft.potentialHours * 60);

  const save = () => {
    if (clash || minutes <= 0) return;
    onSave({ ...draft, label: dayLabel(draft.day, draft.type) }, editing ? editing.day : null);
  };

  return (
    <BottomSheet open={open} onClose={onClose} labelledBy="field-day-title">
      <SheetHeader
        id="field-day-title"
        title={editing ? DAY_NAMES[editing.day] : 'Add a field service day'}
        detail="A day you usually go out, and for how long"
        onClose={onClose}
      />
      <SheetBody className="flex flex-col gap-6">
        <fieldset className="flex flex-col gap-2.5">
          <legend className={`${labelClass} mb-2.5`}>Day</legend>
          <div role="radiogroup" aria-label="Day" className="grid grid-cols-7 gap-1.5">
            {WEEK_ORDER.map(day => {
              const chosen = draft.day === day;
              const used = taken.includes(day);
              return (
                <button
                  key={day}
                  type="button"
                  role="radio"
                  aria-checked={chosen}
                  aria-label={used ? `${DAY_NAMES[day]}, already a field day` : DAY_NAMES[day]}
                  disabled={used}
                  onClick={() => setDraft(prev => ({ ...prev, day }))}
                  className={`h-12 rounded-chip text-sm font-semibold transition-colors ${
                    chosen ? 'bg-blue-600 text-white' : used ? 'bg-page text-gray-400 line-through' : 'bg-page text-gray-800 hover:bg-gray-200'
                  }`}
                >
                  {DAY_NAMES[day].slice(0, 3)}
                </button>
              );
            })}
          </div>
        </fieldset>

        <div className="flex flex-col gap-2.5">
          <span className={labelClass}>What you do</span>
          <TypeTiles
            types={PREACHING_ACTIVITIES}
            value={draft.type}
            label="What you do"
            onChange={type =>
              setDraft(prev => ({
                ...prev,
                type,
                // Left unset it follows the type, so only carry it over once chosen
                ...(prev.isPriority === undefined ? {} : { isPriority: prev.isPriority })
              }))
            }
          />
        </div>

        <div className="flex flex-col gap-2.5">
          <span id="field-day-hours" className={labelClass}>How long you usually have</span>
          <TimeStepper
            value={minutes}
            max={16 * 60}
            labelledBy="field-day-hours"
            label="How long you usually have"
            onChange={value => setDraft(prev => ({ ...prev, potentialHours: Math.max(15, value) / 60 }))}
          />
        </div>

        <div className="flex flex-col gap-2.5">
          <span className={labelClass}>Can go over by</span>
          <Segmented<string>
            label="Can go over by"
            value={String(getMaxExtraHours(draft))}
            onChange={value => setDraft(prev => ({ ...prev, maxExtraHours: Number(value) }))}
            options={Array.from({ length: MAX_EXTRA_HOURS_LIMIT + 1 }, (_, hours) => ({
              value: String(hours),
              label: hours === 0 ? 'No extra' : `+${hours}h`
            }))}
          />
          <p className="text-sm leading-snug text-gray-600">When your usual hours won’t reach the target, the plan can add up to this much.</p>
        </div>

        <div className="flex items-center gap-3.5 p-4 rounded-list border border-gray-200">
          <span className="flex-1 flex flex-col gap-0.5">
            <span id="field-day-priority" className="text-base font-semibold text-ink">Priority day</span>
            <span className="text-sm leading-snug text-gray-600">Filled first. Other days are used only when these can’t reach the target.</span>
          </span>
          <Switch checked={isPriorityFieldDay(draft)} onChange={isPriority => setDraft(prev => ({ ...prev, isPriority }))} labelledBy="field-day-priority" />
        </div>
      </SheetBody>
      <SheetFooter className="flex gap-3">
        {editing && (
          <button
            type="button"
            onClick={() => onDelete(editing.day)}
            aria-label={`Remove ${DAY_NAMES[editing.day]}`}
            className="w-[52px] h-[52px] shrink-0 rounded-control border border-red-200 text-red-600 flex items-center justify-center hover:bg-red-50"
          >
            <Trash2 size={20} aria-hidden="true" />
          </button>
        )}
        <Button className="flex-1" onClick={save} disabled={clash || minutes <= 0}>
          {editing ? 'Save changes' : `Add ${DAY_NAMES[draft.day]}`}
        </Button>
      </SheetFooter>
    </BottomSheet>
  );
};

// ── Profile ──────────────────────────────────────────────────────────────────

const SERVICE_TYPES: { value: Profile['service_type']; title: string; detail: string }[] = [
  { value: 'publisher', title: 'Publisher', detail: 'Set your own goal, or none' },
  { value: 'auxiliary_pioneer', title: 'Auxiliary pioneer', detail: '30h a month · 360h a year' },
  { value: 'regular_pioneer', title: 'Regular pioneer', detail: '50h a month · 600h a year' }
];

const Avatar: React.FC<{ url?: string; size: number; iconSize: number }> = ({ url, size, iconSize }) => {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [url]);
  return (
    <span className="shrink-0 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center overflow-hidden" style={{ width: size, height: size }}>
      {url && !failed ? (
        <img src={url} alt="" className="w-full h-full object-cover" onError={() => setFailed(true)} />
      ) : (
        <UserRound size={iconSize} aria-hidden="true" />
      )}
    </span>
  );
};

interface EditProfileSheetProps {
  open: boolean;
  profile: Profile;
  monthlyTarget: number;
  onClose: () => void;
  onSave: (updates: Partial<Profile>, monthlyGoal: number | null) => Promise<void>;
  onUploadAvatar?: (file: File) => Promise<{ data: string | null; error: Error | null }>;
}

const EditProfileSheet: React.FC<EditProfileSheetProps> = ({ open, profile, monthlyTarget, onClose, onSave, onUploadAvatar }) => {
  const [name, setName] = useState(profile.name);
  const [type, setType] = useState(profile.service_type);
  const [volunteer, setVolunteer] = useState(Boolean(profile.is_volunteer));
  const [avatar, setAvatar] = useState(profile.avatar_url);
  const [goal, setGoal] = useState(monthlyTarget || 10);
  const [openGoal, setOpenGoal] = useState(monthlyTarget <= 0);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const { addToast } = useToast();

  const wasOpen = useRef(false);
  useEffect(() => {
    if (open && !wasOpen.current) {
      setName(profile.name);
      setType(profile.service_type);
      setVolunteer(Boolean(profile.is_volunteer));
      setAvatar(profile.avatar_url);
      setGoal(monthlyTarget || 10);
      setOpenGoal(monthlyTarget <= 0);
      setError('');
    }
    wasOpen.current = open;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const pickPhoto = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !onUploadAvatar) return;
    if (!file.type.startsWith('image/')) return setError('That file isn’t a photo. Please pick an image.');
    if (file.size > 5 * 1024 * 1024) return setError('That photo is over 5MB. Please pick a smaller one.');
    setUploading(true);
    setError('');
    try {
      const { data, error: uploadError } = await onUploadAvatar(file);
      if (uploadError || !data) throw uploadError ?? new Error('No photo came back');
      setAvatar(data);
    } catch (err) {
      console.error('Avatar upload error:', err);
      setError('That photo couldn’t be uploaded. Check your connection and try again.');
    } finally {
      setUploading(false);
    }
  };

  const isPublisher = type === 'publisher';
  const targetChanges = isPublisher
    ? profile.service_type !== 'publisher' || (openGoal ? 0 : goal) !== monthlyTarget
    : type !== profile.service_type;

  const save = async () => {
    if (!name.trim()) return setError('Add your name so the app knows what to call you.');
    setSaving(true);
    setError('');
    try {
      await onSave({ name: name.trim(), service_type: type, avatar_url: avatar, is_volunteer: volunteer }, isPublisher ? (openGoal ? 0 : goal) : null);
      addToast({ type: 'success', title: 'Profile saved' });
      onClose();
    } catch (err) {
      setError(getErrorMessage(err, 'Your profile couldn’t be saved. Please try again.'));
    } finally {
      setSaving(false);
    }
  };

  const month = new Date().toLocaleDateString('en-GB', { month: 'long' });

  return (
    <BottomSheet open={open} onClose={saving ? () => undefined : onClose} labelledBy="edit-profile-title">
      <SheetHeader id="edit-profile-title" title="Edit profile" onClose={onClose} />
      <SheetBody className="flex flex-col gap-7 pt-4">
        {error && <p className="px-3 py-2.5 rounded-xl bg-red-50 text-sm text-red-800">{error}</p>}

        <div className="flex items-end gap-3.5">
          <label className={`relative shrink-0 ${onUploadAvatar ? 'cursor-pointer' : ''}`} aria-label="Change profile photo">
            <Avatar url={avatar} size={64} iconSize={28} />
            {uploading && (
              <span className="absolute inset-0 rounded-full bg-gray-900/50 flex items-center justify-center" aria-hidden="true">
                <span className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
              </span>
            )}
            {onUploadAvatar && (
              <>
                <span className="absolute -right-0.5 -bottom-0.5 w-[26px] h-[26px] rounded-full bg-blue-600 text-white border-[3px] border-white flex items-center justify-center" aria-hidden="true">
                  <Camera size={12} />
                </span>
                <input type="file" accept="image/*" onChange={pickPhoto} disabled={uploading || saving} className="sr-only" />
              </>
            )}
          </label>
          <label className="flex-1 min-w-0 flex flex-col gap-3">
            <span className={labelClass}>Name</span>
            <input value={name} onChange={e => setName(e.target.value)} disabled={saving} className={fieldClass(false)} autoComplete="name" />
          </label>
        </div>

        <fieldset className="flex flex-col">
          <legend className={`${labelClass} mb-2.5`}>How you serve</legend>
          <div role="radiogroup" aria-label="How you serve" className="border border-gray-200 rounded-[18px] overflow-hidden divide-y divide-gray-100">
            {SERVICE_TYPES.map(option => {
              const chosen = option.value === type;
              return (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={chosen}
                  onClick={() => setType(option.value)}
                  className={`w-full min-h-[72px] px-5 py-3.5 flex items-center gap-3.5 text-left transition-colors active:!scale-100 ${chosen ? 'bg-blue-50' : 'bg-white hover:bg-gray-50'}`}
                >
                  <span className="flex-1 flex flex-col gap-0.5">
                    <span className="text-base font-semibold text-ink">{option.title}</span>
                    <span className="text-sm text-gray-600">{option.detail}</span>
                  </span>
                  <span className={`w-[22px] h-[22px] shrink-0 rounded-full border-2 flex items-center justify-center ${chosen ? 'border-blue-600' : 'border-gray-300'}`} aria-hidden="true">
                    <span className={`w-2.5 h-2.5 rounded-full ${chosen ? 'bg-blue-600' : ''}`} />
                  </span>
                </button>
              );
            })}
          </div>
        </fieldset>

        {/* Only a publisher sets their own goal */}
        {isPublisher && (
          <div className="flex flex-col gap-3.5">
            <span id="monthly-goal" className={labelClass}>Monthly goal</span>
            <div className="flex items-center gap-3.5">
              <TimeStepper
                hoursOnly
                value={goal * 60}
                max={100 * 60}
                label="Monthly goal"
                labelledBy="monthly-goal"
                onChange={value => setGoal(Math.max(1, Math.round(value / 60)))}
                className={`w-[170px] transition-opacity ${openGoal ? 'opacity-45 pointer-events-none' : ''}`}
              />
              <span className="flex-1 flex items-center justify-end gap-3 text-[15px] text-gray-700">
                <span id="no-goal">No goal</span>
                <Switch checked={openGoal} onChange={setOpenGoal} labelledBy="no-goal" />
              </span>
            </div>
            <p className="text-sm text-gray-600">{openGoal ? 'No hour target: just log what you do.' : `${goal * 12}h a year`}</p>
          </div>
        )}

        <div className="p-[18px] border border-gray-200 rounded-[18px] flex items-center gap-3.5">
          <span className="w-9 h-9 shrink-0 rounded-chip bg-emerald-50 text-emerald-600 flex items-center justify-center" aria-hidden="true">
            <HardHat size={18} />
          </span>
          <span className="flex-1 flex flex-col gap-0.5">
            <span id="volunteer-work" className="text-base font-semibold text-ink">I do volunteer work</span>
            <span className="text-sm leading-snug text-gray-600">Building or relief work that earns hour credit</span>
          </span>
          <Switch checked={volunteer} onChange={setVolunteer} labelledBy="volunteer-work" />
        </div>

        {targetChanges && (
          <p className="px-3 py-2.5 rounded-xl bg-blue-50 text-sm leading-snug text-blue-800">
            Your plan for {month} will be rebuilt around the new target. Hours already logged stay as they are.
          </p>
        )}
      </SheetBody>
      <SheetFooter>
        <Button className="w-full" onClick={save} disabled={saving || uploading || !name.trim()}>
          {saving ? 'Saving…' : 'Save'}
        </Button>
      </SheetFooter>
    </BottomSheet>
  );
};

// ── The tab ──────────────────────────────────────────────────────────────────

const SettingsTab: React.FC<SettingsTabProps> = ({ settings, profile, onUpdateSettings, onUpdateProfile, onUploadAvatar, onSignOut }) => {
  const [page, setPage] = useState<'main' | 'notifications'>('main');
  const [signingOut, setSigningOut] = useState(false);
  const [editingProfile, setEditingProfile] = useState(false);
  const [daySheet, setDaySheet] = useState<{ editing: FieldServiceDay | null } | null>(null);
  const notifyPrefs = useNotifyPrefs();
  const { addToast } = useToast();

  // Always work from the stored settings, which change under this screen when a sync
  // lands: a copy taken on mount would save stale days back over them
  const days = settings.fieldServiceDays;
  const save = (patch: Partial<Settings>) => onUpdateSettings({ ...settings, ...patch });

  const signOut = async () => {
    setSigningOut(true);
    try {
      await onSignOut();
    } catch (error) {
      console.error('Sign out error:', error);
      addToast({ type: 'error', title: 'Couldn’t sign out', description: 'Please try again' });
    } finally {
      setSigningOut(false);
    }
  };

  const saveDay = (day: FieldServiceDay, replacing: number | null) => {
    // Matched by weekday, not by object: the list may have been replaced by a sync
    // since the sheet opened
    const rest = days.filter(existing => existing.day !== replacing && existing.day !== day.day);
    save({ fieldServiceDays: [...rest, day].sort((a, b) => WEEK_ORDER.indexOf(a.day) - WEEK_ORDER.indexOf(b.day)) });
    addToast({ type: 'success', title: replacing === null ? `${DAY_NAMES[day.day]} added` : `${DAY_NAMES[day.day]} saved` });
    setDaySheet(null);
  };

  const deleteDay = (weekday: number) => {
    save({ fieldServiceDays: days.filter(day => day.day !== weekday) });
    addToast({ type: 'success', title: `${DAY_NAMES[weekday]} removed`, description: 'Your plan spreads the month over the days left' });
    setDaySheet(null);
  };

  const saveProfile = async (updates: Partial<Profile>, monthlyGoal: number | null) => {
    await onUpdateProfile?.(updates);
    if (monthlyGoal !== null && monthlyGoal !== settings.monthlyTarget) {
      save({ monthlyTarget: monthlyGoal, yearlyTarget: monthlyGoal * 12 });
    }
  };

  const todayString = getDateString(new Date());
  const upcoming = (settings.dayOverrides ?? []).filter(override => override.date >= todayString).sort((a, b) => a.date.localeCompare(b.date));
  const removeOverride = (date: string) => {
    save({ dayOverrides: withDayOverride(settings, date, null) });
    addToast({ type: 'success', title: 'Removed', description: 'That day is back to your usual week' });
  };

  if (page === 'notifications') return <NotifySettings onBack={() => setPage('main')} />;

  const required = profile?.service_type && hasHourRequirement(profile.service_type);
  const targets = required ? getServiceTypeTargets(profile.service_type) : { monthlyTarget: settings.monthlyTarget, yearlyTarget: settings.yearlyTarget };
  const notifyOn = notifyPrefs.enabled && permissionState() === 'granted';
  const sortedDays = [...days].sort((a, b) => WEEK_ORDER.indexOf(a.day) - WEEK_ORDER.indexOf(b.day));

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Settings" />

      {/* Profile: the whole card is the edit button */}
      {profile && (
        <button
          onClick={() => setEditingProfile(true)}
          className="w-full p-5 bg-white border border-hair rounded-card shadow-card flex items-center gap-3.5 text-left hover:bg-gray-50 active:!scale-[0.99]"
        >
          <Avatar url={profile.avatar_url} size={56} iconSize={26} />
          <span className="flex-1 min-w-0 flex flex-col gap-1.5">
            <span className="font-display text-[19px] font-semibold text-ink truncate">{profile.name}</span>
            <span className="flex flex-wrap gap-1.5">
              <span className="h-6 px-2.5 rounded-full bg-blue-50 text-blue-700 text-[13px] font-semibold inline-flex items-center">
                {getServiceTypeLabel(profile.service_type)}
              </span>
              {profile.is_volunteer && (
                <span className="h-6 px-2.5 rounded-full bg-emerald-50 text-emerald-700 text-[13px] font-semibold inline-flex items-center gap-1">
                  <HardHat size={13} aria-hidden="true" />
                  Volunteer
                </span>
              )}
            </span>
          </span>
          <span className="text-sm font-semibold text-blue-700">Edit</span>
        </button>
      )}

      <button
        onClick={() => setPage('notifications')}
        className="w-full min-h-[72px] pl-5 pr-4 py-3.5 bg-white border border-hair rounded-list flex items-center gap-3.5 text-left hover:bg-gray-50 active:!scale-100"
      >
        <span className="w-10 h-10 shrink-0 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center" aria-hidden="true">
          <Bell size={20} />
        </span>
        <span className="flex-1 flex flex-col gap-0.5">
          <span className="text-base font-semibold text-ink">Notifications</span>
          <span className="text-sm text-gray-600">Field days, visits, report</span>
        </span>
        <span className="text-[15px] text-gray-600">{notifyOn ? 'On' : 'Off'}</span>
        <ChevronRight size={18} className="text-gray-400" aria-hidden="true" />
      </button>

      {/* Hour target: one row; the yearly figure follows from the monthly one */}
      <button
        onClick={() => setEditingProfile(true)}
        disabled={!profile}
        className="w-full min-h-[72px] pl-5 pr-4 py-3.5 bg-white border border-hair rounded-list flex items-center gap-3.5 text-left hover:bg-gray-50 active:!scale-100"
      >
        <span className="flex-1 flex flex-col gap-0.5">
          <span className="text-base font-semibold text-ink">Hour target</span>
          <span className="text-sm text-gray-600">
            {required
              ? `Set by your service type · ${targets.yearlyTarget}h a year`
              : targets.monthlyTarget > 0
                ? `Your own goal · ${targets.yearlyTarget}h a year`
                : 'No target, just log what you do'}
          </span>
        </span>
        <span className="text-base font-semibold text-ink">{targets.monthlyTarget > 0 ? `${targets.monthlyTarget}h a month` : 'Open'}</span>
        <ChevronRight size={18} className="text-gray-400" aria-hidden="true" />
      </button>

      {/* Field service days */}
      <section aria-labelledby="days-title" className="flex flex-col gap-2.5">
        <div className="flex items-center justify-between pl-2">
          <h2 id="days-title" className={sectionTitle}>Field service days</h2>
          {days.length < 7 && (
            <button onClick={() => setDaySheet({ editing: null })} className="h-11 px-3 -mr-1 rounded-chip text-blue-700 text-[15px] font-semibold flex items-center gap-1 hover:bg-blue-50">
              <Plus size={18} aria-hidden="true" />
              Add day
            </button>
          )}
        </div>
        <div className={listClass}>
          {sortedDays.map(day => {
            const extra = getMaxExtraHours(day);
            return (
              <button
                key={day.day}
                onClick={() => setDaySheet({ editing: day })}
                className="w-full min-h-[72px] pl-5 pr-4 py-3.5 flex items-center gap-3.5 text-left hover:bg-gray-50 active:!scale-100"
              >
                <span className="flex-1 flex flex-col gap-0.5">
                  <span className="flex items-center gap-2.5 text-base font-semibold text-ink">
                    {DAY_NAMES[day.day]}
                    {isPriorityFieldDay(day) && <span className="px-2 py-px rounded-full bg-purple-100 text-purple-800 text-xs font-semibold">Priority</span>}
                  </span>
                  <span className="text-sm text-gray-600">
                    {getActivityLabel(day.type)} · {formatHoursMinutesTight(day.potentialHours)}
                    {extra > 0 && `, up to +${extra}h`}
                  </span>
                </span>
                <ChevronRight size={18} className="text-gray-400" aria-hidden="true" />
              </button>
            );
          })}
          {days.length === 0 && (
            <div className="px-5 py-6 text-center flex flex-col gap-1">
              <p className="text-base font-semibold text-ink">No field service days yet</p>
              <p className="text-sm text-gray-600">Add the days you go out, and how long you have, to get a plan for the month.</p>
            </div>
          )}
          {days.length > 0 && (
            <div className="min-h-[72px] pl-5 pr-4 py-3 flex items-center gap-3.5">
              <span className="flex-1 flex flex-col gap-0.5">
                <span id="front-load" className="text-base font-semibold text-ink">Do more early in the month</span>
                <span className="text-sm leading-snug text-gray-600">
                  Plans longer days at the start, so the last week is lighter and you have room to catch up if a day falls through
                </span>
              </span>
              <Switch checked={Boolean(settings.frontLoad)} onChange={frontLoad => save({ frontLoad, monthPlan: null })} labelledBy="front-load" />
            </div>
          )}
        </div>
        <p className="px-2 text-[13px] leading-snug text-gray-600">Your plan spreads the month’s hours over these days. Priority days are filled first.</p>
      </section>

      {/* One-off changes, set from the Calendar */}
      <section aria-labelledby="off-title" className="flex flex-col gap-2.5">
        <h2 id="off-title" className={sectionTitle}>Days off and extra days</h2>
        {upcoming.length > 0 && (
          <ul className={listClass}>
            {upcoming.map(override => {
              const when = new Date(`${override.date}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
              const off = override.kind === 'off';
              return (
                <li key={override.date} className="min-h-[72px] pl-5 pr-2.5 py-3 flex items-center gap-3.5">
                  <span className={`w-9 h-9 shrink-0 rounded-chip flex items-center justify-center ${off ? 'bg-page text-gray-600' : 'bg-blue-50 text-blue-600'}`} aria-hidden="true">
                    {off ? <CalendarMinus size={18} /> : <CalendarPlus size={18} />}
                  </span>
                  <span className="flex-1 min-w-0 flex flex-col gap-0.5">
                    <span className="text-base font-semibold text-ink">{when}</span>
                    <span className="text-sm text-gray-600 truncate">
                      {off
                        ? `Not going out${override.note ? ` · ${override.note}` : ''}`
                        : `Extra day · ${formatHoursMinutesTight(override.potentialHours)} ${getActivityLabel(override.type).toLowerCase()}${override.note ? ` · ${override.note}` : ''}`}
                    </span>
                  </span>
                  <button
                    onClick={() => removeOverride(override.date)}
                    aria-label={`Remove the change on ${when}`}
                    className="w-11 h-11 shrink-0 rounded-full text-gray-500 flex items-center justify-center hover:bg-gray-100"
                  >
                    <X size={20} aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <p className="px-2 text-[13px] leading-snug text-gray-600">
          {upcoming.length > 0 ? 'Tap a day ahead on the Calendar to take it off or add it.' : 'Nothing planned away from your usual week. Tap a day ahead on the Calendar to take it off or add it.'}
        </p>
      </section>

      {/* Account: a quiet row, not a big red button */}
      <section aria-labelledby="account-title" className="flex flex-col gap-3">
        <h2 id="account-title" className={sectionTitle}>Account</h2>
        <div className={listClass}>
          <button
            onClick={signOut}
            disabled={signingOut}
            className="w-full min-h-[56px] px-5 flex items-center gap-3 text-red-600 text-base font-semibold hover:bg-red-50 active:!scale-100 disabled:opacity-60"
          >
            <LogOut size={20} aria-hidden="true" />
            {signingOut ? 'Signing out…' : 'Sign out'}
          </button>
        </div>
      </section>

      {profile && (
        <EditProfileSheet
          open={editingProfile}
          profile={profile}
          monthlyTarget={settings.monthlyTarget}
          onClose={() => setEditingProfile(false)}
          onSave={saveProfile}
          onUploadAvatar={onUploadAvatar}
        />
      )}

      <FieldDaySheet
        open={daySheet !== null}
        editing={daySheet?.editing ?? null}
        existingDays={days}
        onClose={() => setDaySheet(null)}
        onSave={saveDay}
        onDelete={deleteDay}
      />
    </div>
  );
};

export default SettingsTab;
