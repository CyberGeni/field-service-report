import React, { useState, useEffect } from 'react';
import { AuthError } from '@supabase/supabase-js';
import { User, Target, Calendar, LogOut, Camera, Edit, X, Plus, Trash2, CheckCircle, HardHat } from 'lucide-react';
import { Settings, Profile, FieldServiceDay } from '../types';
import { getServiceTypeTargets, getServiceTypeLabel, getServiceTypeDescription, hasHourRequirement } from '../utils/serviceTypes';
import { getDateString, getMaxExtraHours, isPriorityFieldDay, MAX_EXTRA_HOURS_LIMIT } from '../utils/dateUtils';
import { withDayOverride } from '../utils/fieldDays';
import { getErrorMessage } from '../utils/errors';
import { useToast } from './ui/toast';
import Dialog from './ui/Dialog';
import NativeSelect from './ui/NativeSelect';

interface SettingsTabProps {
  settings: Settings;
  profile?: Profile | null;
  onUpdateSettings: (settings: Partial<Settings>) => void;
  onUpdateProfile?: (updates: Partial<Profile>) => Promise<void>;
  onUploadAvatar?: (file: File) => Promise<{ data: string | null; error: Error | null }>;
  onSignOut: () => Promise<{ error: AuthError | null }>;
}

interface EditProfileModalProps {
  profile: Profile;
  isOpen: boolean;
  onClose: () => void;
  onSave: (updates: Partial<Profile>) => Promise<void>;
  onUploadAvatar?: (file: File) => Promise<{ data: string | null; error: Error | null }>;
}

interface EditFieldServiceDayModalProps {
  fieldServiceDay: FieldServiceDay | null;
  isOpen: boolean;
  onClose: () => void;
  onSave: (day: FieldServiceDay) => void;
  existingDays: FieldServiceDay[];
}

const EditFieldServiceDayModal: React.FC<EditFieldServiceDayModalProps> = ({
  fieldServiceDay,
  isOpen,
  onClose,
  onSave,
  existingDays
}) => {
  const [localDay, setLocalDay] = useState<FieldServiceDay>({
    day: 0,
    type: 'h2h',
    potentialHours: 2,
    label: 'Sunday - House to House/Return Visits'
  });
  const [error, setError] = useState('');
  const { addToast } = useToast();

  const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  // Reset local state when modal opens/closes or fieldServiceDay changes
  useEffect(() => {
    if (isOpen) {
      if (fieldServiceDay) {
        // Editing existing day - load its data
        setLocalDay({ ...fieldServiceDay });
      } else {
        // Adding new day - find first available day
        const usedDays = existingDays.map(day => day.day);
        const firstAvailableDay = [0, 1, 2, 3, 4, 5, 6].find(day => !usedDays.includes(day)) || 0;
        
        setLocalDay({
          day: firstAvailableDay,
          type: 'h2h',
          potentialHours: 2,
          label: `${dayNames[firstAvailableDay]} - House to House/Return Visits`
        });
      }
      setError('');
    }
  }, [isOpen, fieldServiceDay, existingDays]);

  const handleSave = () => {
    // Validate potential hours
    if (!localDay.potentialHours || localDay.potentialHours <= 0) {
      setError('Hours must be greater than 0');
      addToast({
        type: 'error',
        title: 'Invalid Hours',
        description: 'Hours must be greater than 0'
      });
      return;
    }

    // Check for duplicate days (only if this is a new day or day changed)
    if (!fieldServiceDay || fieldServiceDay.day !== localDay.day) {
      const isDuplicate = existingDays.some(day => 
        day.day === localDay.day && (!fieldServiceDay || day !== fieldServiceDay)
      );
      
      if (isDuplicate) {
        setError(`${dayNames[localDay.day]} is already configured`);
        addToast({
          type: 'error',
          title: 'Duplicate Day',
          description: `${dayNames[localDay.day]} is already configured`
        });
        return;
      }
    }

    // Update label
    const updatedDay = {
      ...localDay,
      label: `${dayNames[localDay.day]} - ${localDay.type === 'h2h' ? 'House to House/Return Visits' : 'Cart Witnessing'}`
    };

    onSave(updatedDay);
    addToast({
      type: 'success',
      title: 'Day Updated',
      description: `${dayNames[updatedDay.day]} configuration saved successfully`
    });
    onClose();
  };

  // Get available days for dropdown
  const getAvailableDays = () => {
    const usedDays = existingDays
      .filter(day => !fieldServiceDay || day !== fieldServiceDay)
      .map(day => day.day);
    
    return dayNames.map((name, index) => ({
      value: index,
      label: name,
      disabled: usedDays.includes(index)
    }));
  };

  return (
    <Dialog open={isOpen} onClose={onClose} className="max-w-md">
        <div className="p-6">
          {/* Header */}
          <div className="flex items-center justify-between mb-6">
            <h3 className="text-lg font-semibold text-gray-800">
              {fieldServiceDay ? 'Edit Field Service Day' : 'Add Field Service Day'}
            </h3>
            <button
              onClick={onClose}
              className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
            >
              <X size={20} className="text-gray-500" />
            </button>
          </div>

          {/* Error */}
          {error && (
            <div className="bg-red-50 border border-red-200 rounded-xl p-3 mb-4">
              <p className="text-red-700 text-sm">{error}</p>
            </div>
          )}

          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Day of Week</label>
              <NativeSelect
                value={localDay.day}
                onChange={(e) => setLocalDay(prev => ({ 
                  ...prev, 
                  day: parseInt(e.target.value)
                }))}
                className="w-full p-3 bg-gray-50 rounded-xl border border-gray-300 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              >
                {getAvailableDays().map((option) => (
                  <option 
                    key={option.value} 
                    value={option.value}
                    disabled={option.disabled}
                    className={option.disabled ? 'text-gray-400' : ''}
                  >
                    {option.label} {option.disabled ? '(already configured)' : ''}
                  </option>
                ))}
              </NativeSelect>
            </div>
            
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Service Type</label>
              <NativeSelect
                value={localDay.type}
                onChange={(e) => setLocalDay(prev => ({ 
                  ...prev, 
                  type: e.target.value as 'h2h' | 'cart'
                }))}
                className="w-full p-3 bg-gray-50 rounded-xl border border-gray-300 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              >
                <option value="h2h">House to House / Return Visits</option>
                <option value="cart">Cart Witnessing</option>
              </NativeSelect>
            </div>
            
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Hours</label>
              <input
                type="number"
                min="0.5"
                max="12"
                step="0.5"
                value={localDay.potentialHours || ''}
                onChange={(e) => {
                  const value = e.target.value;
                  if (value === '') {
                    setLocalDay(prev => ({ ...prev, potentialHours: 0 }));
                  } else {
                    const numValue = parseFloat(value);
                    if (!isNaN(numValue) && numValue >= 0.5) {
                      setLocalDay(prev => ({ ...prev, potentialHours: numValue }));
                    }
                  }
                }}
                placeholder="Enter hours"
                className="w-full p-3 bg-gray-50 rounded-xl border border-gray-300 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>

            {/* How far the plan may push this day when the usual week falls short */}
            <div>
              <span className="block text-sm font-medium text-gray-700 mb-2">Can go over by</span>
              <div role="radiogroup" aria-label="Can go over by" className="grid grid-cols-4 gap-1 p-1 bg-gray-100 rounded-xl">
                {Array.from({ length: MAX_EXTRA_HOURS_LIMIT + 1 }, (_, hours) => {
                  const selected = getMaxExtraHours(localDay) === hours;
                  return (
                    <button
                      key={hours}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setLocalDay(prev => ({ ...prev, maxExtraHours: hours }))}
                      className={`h-10 rounded-lg text-sm font-medium transition-colors ${
                        selected ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600 hover:text-gray-800'
                      }`}
                    >
                      {hours === 0 ? 'No extra' : `+${hours}h`}
                    </button>
                  );
                })}
              </div>
              <p className="mt-1.5 text-xs text-gray-500">
                When your usual hours won't reach the target, the plan can add up to this much to the day.
              </p>
            </div>

            {/* Which days the plan leans on first when the month needs less than
                every day can give */}
            <label className="flex items-start space-x-3 p-3 bg-gray-50 rounded-xl border border-gray-300 cursor-pointer">
              <input
                type="checkbox"
                checked={isPriorityFieldDay(localDay)}
                onChange={(e) => setLocalDay(prev => ({ ...prev, isPriority: e.target.checked }))}
                className="mt-0.5 w-4 h-4 text-purple-600 rounded focus:ring-2 focus:ring-purple-500"
              />
              <span>
                <span className="block text-sm font-medium text-gray-700">Priority day</span>
                <span className="block text-xs text-gray-500">
                  Filled first when planning. Days that are not priority are only used when the priority days
                  cannot reach the month's target on their own.
                </span>
              </span>
            </label>
          </div>

          {/* Actions */}
          <div className="flex space-x-3 mt-6">
            <button
              onClick={onClose}
              className="flex-1 bg-gray-200 hover:bg-gray-300 text-gray-800 py-3 px-4 rounded-xl font-medium transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              disabled={!localDay.potentialHours || localDay.potentialHours <= 0}
              className="flex-1 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white py-3 px-4 rounded-xl font-medium transition-colors"
            >
              {fieldServiceDay ? 'Save Changes' : 'Add Day'}
            </button>
          </div>
        </div>
    </Dialog>
  );
};

const EditProfileModal: React.FC<EditProfileModalProps> = ({
  profile,
  isOpen,
  onClose,
  onSave,
  onUploadAvatar
}) => {
  const [localProfile, setLocalProfile] = useState(profile);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadSuccess, setUploadSuccess] = useState(false);
  const [error, setError] = useState('');
  const [imageError, setImageError] = useState(false);
  const [imageKey, setImageKey] = useState(0); // Force re-render of image
  const { addToast } = useToast();

  // Reset local profile when modal opens or profile changes
  useEffect(() => {
    if (isOpen) {
      setLocalProfile(profile);
      setImageError(false);
      setUploadSuccess(false);
      setError('');
      setImageKey(prev => prev + 1); // Force image refresh
    }
  }, [isOpen, profile]);

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !onUploadAvatar) return;

    // Validate file type
    if (!file.type.startsWith('image/')) {
      setError('Please select an image file');
      return;
    }

    // Validate file size (max 5MB)
    if (file.size > 5 * 1024 * 1024) {
      setError('Image must be less than 5MB');
      return;
    }

    setUploading(true);
    setError('');
    setImageError(false);
    setUploadSuccess(false);
    
    try {
      console.log('Starting avatar upload...');
      const { data: avatarUrl, error: uploadError } = await onUploadAvatar(file);
      
      if (uploadError) {
        console.error('Avatar upload error:', uploadError);
        setError('Failed to upload avatar: ' + uploadError.message);
        addToast({
          type: 'error',
          title: 'Upload Failed',
          description: 'Failed to upload avatar image'
        });
        return;
      }

      if (avatarUrl) {
        console.log('Avatar uploaded successfully');
        setLocalProfile(prev => ({ ...prev, avatar_url: avatarUrl }));
        setUploadSuccess(true);
        setImageKey(prev => prev + 1); // Force image refresh
        addToast({
          type: 'success',
          title: 'Avatar Uploaded',
          description: 'Profile picture uploaded successfully'
        });
      }
    } catch (error) {
      console.error('Avatar upload error:', error);
      setError('Failed to upload avatar');
      addToast({
        type: 'error',
        title: 'Upload Error',
        description: 'An unexpected error occurred'
      });
    } finally {
      setUploading(false);
    }
  };

  const handleImageError = () => {
    console.warn('Profile image failed to load:', localProfile.avatar_url);
    setImageError(true);
  };

  const handleImageLoad = () => {
    console.log('Profile image loaded successfully');
    setImageError(false);
  };

  const handleSave = async () => {
    if (!localProfile.name.trim()) {
      setError('Name is required');
      return;
    }

    setSaving(true);
    setError('');
    try {
      await onSave({
        name: localProfile.name,
        service_type: localProfile.service_type,
        avatar_url: localProfile.avatar_url,
        is_volunteer: Boolean(localProfile.is_volunteer)
      });
      addToast({
        type: 'success',
        title: 'Profile Updated',
        description: 'Your profile has been updated successfully'
      });
      onClose();
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Failed to update profile'));
      addToast({
        type: 'error',
        title: 'Update Failed',
        description: 'Failed to update profile'
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={isOpen} onClose={onClose} className="max-w-md max-h-[90vh] overflow-y-auto">
        <div className="p-6">
          {/* Header */}
          <div className="flex items-center justify-between mb-6">
            <h3 className="text-lg font-semibold text-gray-800">Edit Profile</h3>
            <button
              onClick={onClose}
              disabled={saving || uploading}
              className="p-2 hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg transition-colors"
            >
              <X size={20} className="text-gray-500" />
            </button>
          </div>

          {/* Error */}
          {error && (
            <div className="bg-red-50 border border-red-200 rounded-xl p-3 mb-4">
              <p className="text-red-700 text-sm">{error}</p>
            </div>
          )}

          <div className="space-y-4">
            {/* Avatar */}
            <div className="text-center">
              <div className="relative inline-block">
                <div className="w-20 h-20 rounded-full bg-gray-200 flex items-center justify-center overflow-hidden flex-shrink-0">
                  {localProfile.avatar_url && !imageError ? (
                    <img
                      key={imageKey} // Force re-render when key changes
                      src={localProfile.avatar_url}
                      alt={localProfile.name}
                      className="w-full h-full object-cover rounded-full"
                      style={{ aspectRatio: '1 / 1' }}
                      onError={handleImageError}
                      onLoad={handleImageLoad}
                    />
                  ) : (
                    <User size={28} className="text-gray-400" />
                  )}
                </div>
                {onUploadAvatar && (
                  <label className="absolute bottom-0 right-0 bg-blue-600 hover:bg-blue-700 text-white p-1.5 rounded-full cursor-pointer transition-colors">
                    <Camera size={14} />
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleAvatarChange}
                      className="hidden"
                      disabled={uploading || saving}
                    />
                  </label>
                )}
                {uploading && (
                  <div className="absolute inset-0 bg-black bg-opacity-50 rounded-full flex items-center justify-center">
                    <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                  </div>
                )}
                {uploadSuccess && (
                  <div className="absolute -top-1 -right-1 bg-green-500 text-white rounded-full p-1">
                    <CheckCircle size={12} />
                  </div>
                )}
              </div>
              {uploading && (
                <p className="text-sm text-blue-600 mt-2">Uploading...</p>
              )}
              {uploadSuccess && (
                <p className="text-sm text-green-600 mt-2">✓ Avatar updated</p>
              )}
              {imageError && localProfile.avatar_url && (
                <p className="text-sm text-red-600 mt-2">Failed to load image</p>
              )}
            </div>

            {/* Name */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Name</label>
              <input
                type="text"
                value={localProfile.name}
                onChange={(e) => setLocalProfile(prev => ({ ...prev, name: e.target.value }))}
                className="w-full p-3 bg-gray-50 rounded-xl focus:ring-2 focus:ring-blue-500 focus:bg-white transition-colors"
                placeholder="Enter your name"
                disabled={saving}
              />
            </div>

            {/* Service Type */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-3">Service Type</label>
              <div className="space-y-2">
                {[
                  { value: 'publisher', label: 'Publisher' },
                  { value: 'auxiliary_pioneer', label: 'Auxiliary Pioneer' },
                  { value: 'regular_pioneer', label: 'Regular Pioneer' }
                ].map((option) => (
                  <label
                    key={option.value}
                    className={`block p-3 rounded-xl border cursor-pointer transition-all ${
                      localProfile.service_type === option.value
                        ? 'border-blue-500 bg-blue-50'
                        : 'border-gray-200 bg-gray-50 hover:border-gray-300'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-3">
                        <input
                          type="radio"
                          name="serviceType"
                          value={option.value}
                          checked={localProfile.service_type === option.value}
                          onChange={(e) => setLocalProfile(prev => ({ 
                            ...prev, 
                            service_type: e.target.value as 'publisher' | 'auxiliary_pioneer' | 'regular_pioneer'
                          }))}
                          className="w-4 h-4 text-blue-600 border-gray-300 focus:ring-blue-500"
                          disabled={saving}
                        />
                        <span className="font-medium text-gray-800">{option.label}</span>
                      </div>
                      <span className="text-sm text-gray-600">
                        {getServiceTypeDescription(option.value)}
                      </span>
                    </div>
                  </label>
                ))}
              </div>
            </div>

            {/* Volunteer status - off for everyone until they say otherwise, since
                most publishers hold no volunteer assignment and would only be shown
                a way to log hours they will never be given. */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-3">Volunteer Work</label>
              <label
                className={`flex items-start space-x-3 p-3 rounded-xl border cursor-pointer transition-all ${
                  localProfile.is_volunteer
                    ? 'border-emerald-500 bg-emerald-50'
                    : 'border-gray-200 bg-gray-50 hover:border-gray-300'
                }`}
              >
                <input
                  type="checkbox"
                  checked={Boolean(localProfile.is_volunteer)}
                  onChange={(e) =>
                    setLocalProfile(prev => ({ ...prev, is_volunteer: e.target.checked }))
                  }
                  className="mt-0.5 w-4 h-4 text-emerald-600 border-gray-300 rounded focus:ring-emerald-500"
                  disabled={saving}
                />
                <span>
                  <span className="flex items-center space-x-2">
                    <HardHat size={16} className="text-emerald-600" />
                    <span className="font-medium text-gray-800">I do volunteer work</span>
                  </span>
                  <span className="block text-xs text-gray-500 mt-1">
                    LDC, regional building, disaster relief and similar assignments that
                    award hour credits. Turning this on adds Volunteer Credit to the
                    service types you can log.
                  </span>
                </span>
              </label>
            </div>
          </div>

          {/* Actions */}
          <div className="flex space-x-3 mt-6">
            <button
              onClick={onClose}
              disabled={saving}
              className="flex-1 bg-gray-200 hover:bg-gray-300 disabled:bg-gray-100 text-gray-800 py-3 px-4 rounded-xl font-medium transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              disabled={saving || !localProfile.name.trim()}
              className="flex-1 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white py-3 px-4 rounded-xl font-medium transition-colors flex items-center justify-center"
            >
              {saving ? (
                <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : (
                'Save Changes'
              )}
            </button>
          </div>
        </div>
    </Dialog>
  );
};

interface PublisherTargetsProps {
  monthlyTarget: number;
  yearlyTarget: number;
  onSave: (targets: { monthlyTarget: number; yearlyTarget: number }, message: string) => void;
}

/**
 * A publisher's own hour target. There is no requirement to meet, so the default is
 * an open goal - no target at all - and a target is something they opt into. A
 * target of 0 is how "no target" is stored.
 */
const PublisherTargets: React.FC<PublisherTargetsProps> = ({ monthlyTarget, yearlyTarget, onSave }) => {
  const hasTarget = monthlyTarget > 0 || yearlyTarget > 0;
  // What is typed is held here and only saved on leaving the field, so a number
  // half-typed (or cleared to type a new one) is never saved or snapped back
  const [monthlyDraft, setMonthlyDraft] = useState(String(monthlyTarget || ''));
  const [yearlyDraft, setYearlyDraft] = useState(String(yearlyTarget || ''));

  useEffect(() => setMonthlyDraft(String(monthlyTarget || '')), [monthlyTarget]);
  useEffect(() => setYearlyDraft(String(yearlyTarget || '')), [yearlyTarget]);

  // The two are one target seen two ways: a month is a twelfth of the year. Targets
  // are stored in whole hours, so a yearly figure that does not split evenly gives the
  // nearest whole month (100h a year is about 8h a month) and is kept as typed.
  const monthlyFor = (yearly: number) => Math.min(100, Math.round(yearly / 12));
  const isLinked = (monthly: number, yearly: number) => monthlyFor(yearly) === monthly;

  const commit = (field: 'monthlyTarget' | 'yearlyTarget') => {
    const draft = field === 'monthlyTarget' ? monthlyDraft : yearlyDraft;
    const current = field === 'monthlyTarget' ? monthlyTarget : yearlyTarget;
    const max = field === 'monthlyTarget' ? 100 : 1200;
    const value = Math.min(max, Math.max(0, Math.round(Number(draft) || 0)));

    const linkedAlready =
      field === 'monthlyTarget' ? yearlyTarget === value * 12 : monthlyTarget === monthlyFor(value);
    if (value === current && linkedAlready) {
      // Nothing changed, but tidy what is shown (a cleared field goes back to its value)
      if (field === 'monthlyTarget') setMonthlyDraft(String(current || ''));
      else setYearlyDraft(String(current || ''));
      return;
    }

    // Clearing either one is going back to an open goal
    if (value === 0) {
      onSave({ monthlyTarget: 0, yearlyTarget: 0 }, 'Back to an open goal');
      return;
    }

    const targets =
      field === 'monthlyTarget'
        ? { monthlyTarget: value, yearlyTarget: value * 12 }
        : { monthlyTarget: monthlyFor(value), yearlyTarget: value };
    onSave(targets, `Target set to ${targets.monthlyTarget}h a month, ${targets.yearlyTarget}h a year`);
  };

  // Saved before the two were linked, and no longer telling the same story
  const mismatched = monthlyTarget > 0 && yearlyTarget > 0 && !isLinked(monthlyTarget, yearlyTarget);

  if (!hasTarget) {
    return (
      <div className="bg-green-50 border border-green-200 rounded-xl p-4">
        <p className="text-green-800 font-medium mb-1">Open goal</p>
        <p className="text-sm text-green-700 mb-4">
          As a publisher there&apos;s no hour requirement. Set a target if you&apos;d like something to aim for.
        </p>
        <button
          type="button"
          onClick={() => onSave({ monthlyTarget: 10, yearlyTarget: 120 }, 'Target set to 10h a month, 120h a year')}
          className="px-4 py-2 bg-green-600 text-white text-sm font-medium rounded-xl hover:bg-green-700 transition-colors"
        >
          Set a target
        </button>
      </div>
    );
  }

  const inputClass =
    'w-full p-3 bg-gray-50 rounded-xl focus:ring-2 focus:ring-blue-500 focus:bg-white transition-colors';

  return (
    <div className="space-y-4">
      <p className="text-sm text-gray-600">
        Your personal goal. Change either one and the other follows: a month is a twelfth of the year.
      </p>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="monthly-target" className="block text-sm font-medium text-gray-700 mb-2">Monthly (hours)</label>
          <input
            id="monthly-target"
            type="number"
            inputMode="numeric"
            min="0"
            max="100"
            placeholder="None"
            value={monthlyDraft}
            onChange={e => setMonthlyDraft(e.target.value)}
            onBlur={() => commit('monthlyTarget')}
            onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }}
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="yearly-target" className="block text-sm font-medium text-gray-700 mb-2">Yearly (hours)</label>
          <input
            id="yearly-target"
            type="number"
            inputMode="numeric"
            min="0"
            max="1200"
            placeholder="None"
            value={yearlyDraft}
            onChange={e => setYearlyDraft(e.target.value)}
            onBlur={() => commit('yearlyTarget')}
            onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }}
            className={inputClass}
          />
        </div>
      </div>
      {mismatched ? (
        <div className="p-3 rounded-xl border border-amber-200 bg-amber-50 text-sm text-amber-800">
          <p>
            {monthlyTarget}h a month adds up to {monthlyTarget * 12}h a year, not {yearlyTarget}h. Which is right?
          </p>
          <div className="flex flex-wrap gap-2 mt-3">
            <button
              type="button"
              onClick={() =>
                onSave(
                  { monthlyTarget, yearlyTarget: monthlyTarget * 12 },
                  `Target set to ${monthlyTarget}h a month, ${monthlyTarget * 12}h a year`
                )
              }
              className="h-9 px-3 rounded-lg bg-white border border-amber-300 font-medium hover:bg-amber-100 transition-colors"
            >
              Use {monthlyTarget * 12}h a year
            </button>
            <button
              type="button"
              onClick={() =>
                onSave(
                  { monthlyTarget: monthlyFor(yearlyTarget), yearlyTarget },
                  `Target set to ${monthlyFor(yearlyTarget)}h a month, ${yearlyTarget}h a year`
                )
              }
              className="h-9 px-3 rounded-lg bg-white border border-amber-300 font-medium hover:bg-amber-100 transition-colors"
            >
              Use {monthlyFor(yearlyTarget)}h a month
            </button>
          </div>
        </div>
      ) : (
        monthlyTarget > 0 && yearlyTarget > 0 && (
          <p className="text-xs text-gray-500">
            {yearlyTarget !== monthlyTarget * 12 ? 'About ' : ''}
            {monthlyTarget}h a month · {yearlyTarget}h a year
          </p>
        )
      )}
      <button
        type="button"
        onClick={() => onSave({ monthlyTarget: 0, yearlyTarget: 0 }, 'Back to an open goal')}
        className="text-sm font-medium text-gray-500 hover:text-red-600 transition-colors"
      >
        Remove target
      </button>
    </div>
  );
};

const SettingsTab: React.FC<SettingsTabProps> = ({ 
  settings, 
  profile,
  onUpdateSettings, 
  onUpdateProfile,
  onUploadAvatar,
  onSignOut 
}) => {
  const [localSettings, setLocalSettings] = useState(settings);
  const [signingOut, setSigningOut] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showFieldServiceModal, setShowFieldServiceModal] = useState(false);
  const [editingFieldServiceDay, setEditingFieldServiceDay] = useState<FieldServiceDay | null>(null);
  const [deletingDay, setDeletingDay] = useState<FieldServiceDay | null>(null);
  const [imageError, setImageError] = useState(false);
  const [imageKey, setImageKey] = useState(0); // Force re-render of image
  const { addToast } = useToast();

  // Follow the stored settings: they change under this screen when a sync lands or
  // another device saves, and a snapshot taken on mount would save stale days back.
  useEffect(() => {
    setLocalSettings(settings);
  }, [settings]);

  // Update image key when profile avatar changes
  useEffect(() => {
    setImageKey(prev => prev + 1);
    setImageError(false);
  }, [profile?.avatar_url]);

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await onSignOut();
      addToast({
        type: 'info',
        title: 'Signed Out',
        description: 'You have been signed out successfully'
      });
    } catch (error) {
      console.error('Sign out error:', error);
      addToast({
        type: 'error',
        title: 'Sign Out Failed',
        description: 'Failed to sign out'
      });
    } finally {
      setSigningOut(false);
    }
  };

  const handleProfileUpdate = async (updates: Partial<Profile>) => {
    if (onUpdateProfile) {
      await onUpdateProfile(updates);
    }
  };

  const handleEditFieldServiceDay = (day: FieldServiceDay) => {
    setEditingFieldServiceDay(day);
    setShowFieldServiceModal(true);
  };

  const handleAddFieldServiceDay = () => {
    setEditingFieldServiceDay(null);
    setShowFieldServiceModal(true);
  };

  const handleDeleteFieldServiceDay = async (dayToDelete: FieldServiceDay) => {
    setDeletingDay(dayToDelete);
    try {
      const updatedDays = localSettings.fieldServiceDays.filter(day => day !== dayToDelete);
      const updatedSettings = { ...localSettings, fieldServiceDays: updatedDays };
      setLocalSettings(updatedSettings);
      await onUpdateSettings(updatedSettings);

      const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
      addToast({
        type: 'success',
        title: 'Day Removed',
        description: `${dayNames[dayToDelete.day]} has been removed from your field service days`
      });
    } catch (error) {
      console.error('Error deleting field service day:', error);
      addToast({
        type: 'error',
        title: 'Delete Failed',
        description: 'Failed to remove field service day'
      });
    } finally {
      setDeletingDay(null);
    }
  };

  const handleFieldServiceDayUpdate = async (updatedDay: FieldServiceDay) => {
    try {
      let updatedDays;
      
      if (editingFieldServiceDay) {
        // Update existing day
        updatedDays = localSettings.fieldServiceDays.map(day => 
          day === editingFieldServiceDay ? updatedDay : day
        );
      } else {
        // Add new day
        updatedDays = [...localSettings.fieldServiceDays, updatedDay];
      }
      
      const updatedSettings = { ...localSettings, fieldServiceDays: updatedDays };
      setLocalSettings(updatedSettings);
      await onUpdateSettings(updatedSettings);
    } catch (error) {
      console.error('Error updating field service day:', error);
      addToast({
        type: 'error',
        title: 'Update Failed',
        description: 'Failed to save field service day'
      });
    }
  };

  const todayString = getDateString(new Date());
  const handleToggleFrontLoad = async (frontLoad: boolean) => {
    const previous = localSettings;
    const updatedSettings = { ...localSettings, frontLoad, monthPlan: null };
    setLocalSettings(updatedSettings);
    try {
      await onUpdateSettings(updatedSettings);
    } catch (error) {
      console.error('Error saving front-load setting:', error);
      setLocalSettings(previous);
    }
  };

  const upcomingOverrides = (localSettings.dayOverrides ?? []).filter(override => override.date >= todayString);

  const removeOverride = async (date: string) => {
    try {
      const updatedSettings = { ...localSettings, dayOverrides: withDayOverride(localSettings, date, null) };
      setLocalSettings(updatedSettings);
      await onUpdateSettings(updatedSettings);
      addToast({ type: 'success', title: 'Removed', description: 'That day is back to your usual week' });
    } catch (error) {
      console.error('Error removing day change:', error);
      addToast({ type: 'error', title: 'Update Failed', description: 'Could not remove that day' });
    }
  };

  const handleTargetsChange = async (targets: { monthlyTarget: number; yearlyTarget: number }, message: string) => {
    const previous = localSettings;
    const updatedSettings = { ...localSettings, ...targets };
    setLocalSettings(updatedSettings);
    try {
      await onUpdateSettings(updatedSettings);
      addToast({ type: 'success', title: 'Target updated', description: message });
    } catch (error) {
      console.error('Error updating target:', error);
      setLocalSettings(previous);
      addToast({ type: 'error', title: 'Update Failed', description: 'Failed to save target' });
    }
  };

  const handleImageError = () => {
    console.warn('Profile image failed to load:', profile?.avatar_url);
    setImageError(true);
  };

  const handleImageLoad = () => {
    console.log('Profile image loaded successfully');
    setImageError(false);
  };

  const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  // Check if current service type has requirements
  const serviceTypeHasRequirements = profile?.service_type && hasHourRequirement(profile.service_type);
  
  // Get current targets based on service type
  const currentTargets = serviceTypeHasRequirements 
    ? getServiceTypeTargets(profile.service_type)
    : { monthlyTarget: localSettings.monthlyTarget, yearlyTarget: localSettings.yearlyTarget };

  return (
    <div className="space-y-6">
      {/* Profile Display Section */}
      {profile && (
        <div className="bg-white rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center space-x-3">
              <User size={24} className="text-blue-500" />
              <h3 className="text-lg font-semibold text-gray-800">Profile</h3>
            </div>
            <button
              onClick={() => setShowEditModal(true)}
              className="flex items-center space-x-2 bg-blue-50 hover:bg-blue-100 text-blue-600 px-3 py-2 rounded-lg transition-colors"
            >
              <Edit size={16} />
              <span className="text-sm font-medium">Edit</span>
            </button>
          </div>
          
          <div className="flex items-center space-x-4">
            <div className="w-16 h-16 rounded-full bg-gray-200 flex items-center justify-center overflow-hidden flex-shrink-0">
              {profile.avatar_url && !imageError ? (
                <img
                  key={imageKey} // Force re-render when key changes
                  src={profile.avatar_url}
                  alt={profile.name}
                  className="w-full h-full object-cover rounded-full"
                  style={{ aspectRatio: '1 / 1' }}
                  onError={handleImageError}
                  onLoad={handleImageLoad}
                />
              ) : (
                <User size={24} className="text-gray-400" />
              )}
            </div>
            <div>
              <p className="font-semibold text-gray-800 text-lg">{profile.name}</p>
              <p className="text-gray-600">
                {getServiceTypeLabel(profile.service_type)} 
                <span className="text-gray-500 ml-1">
                  ({getServiceTypeDescription(profile.service_type)})
                </span>
              </p>
              {profile.is_volunteer && (
                <span className="inline-flex items-center space-x-1.5 mt-1.5 bg-emerald-50 text-emerald-700 text-xs font-medium px-2 py-1 rounded-lg">
                  <HardHat size={12} />
                  <span>Volunteer</span>
                </span>
              )}
              {imageError && profile.avatar_url && (
                <p className="text-xs text-red-500 mt-1">Profile image failed to load</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Hour Requirements */}
      <div className="bg-white rounded-xl p-6">
        <div className="flex items-center space-x-3 mb-4">
          <Target size={24} className="text-green-500" />
          <h3 className="text-lg font-semibold text-gray-800">{serviceTypeHasRequirements ? 'Hour Requirements' : 'Hour Target'}</h3>
        </div>
        
        {serviceTypeHasRequirements ? (
          <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 mb-4">
            <p className="text-blue-800 font-medium mb-2">
              {getServiceTypeLabel(profile!.service_type)} Requirements
            </p>
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <span className="text-blue-600">Monthly:</span>
                <span className="font-semibold ml-2">{currentTargets.monthlyTarget}h</span>
              </div>
              <div>
                <span className="text-blue-600">Yearly:</span>
                <span className="font-semibold ml-2">{currentTargets.yearlyTarget}h</span>
              </div>
            </div>
            <p className="text-xs text-blue-600 mt-2">
              These targets are automatically set based on your service type
            </p>
          </div>
        ) : (
          <PublisherTargets
            monthlyTarget={localSettings.monthlyTarget}
            yearlyTarget={localSettings.yearlyTarget}
            onSave={handleTargetsChange}
          />
        )}
      </div>

      {/* Field Service Days */}
      <div className="bg-white rounded-xl p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center space-x-3">
            <Calendar size={24} className="text-purple-500" />
            <h3 className="text-lg font-semibold text-gray-800">Field Service Days</h3>
          </div>
          <button
            onClick={handleAddFieldServiceDay}
            disabled={localSettings.fieldServiceDays.length >= 7}
            className="flex items-center space-x-2 bg-purple-50 hover:bg-purple-100 disabled:bg-gray-100 disabled:text-gray-400 text-purple-600 px-3 py-2 rounded-lg transition-colors"
          >
            <Plus size={16} />
            <span className="text-sm font-medium">
              {localSettings.fieldServiceDays.length >= 7 ? 'All Days Added' : 'Add Day'}
            </span>
          </button>
        </div>
        
        {localSettings.fieldServiceDays.length > 0 ? (
          <div className="grid gap-3">
            {localSettings.fieldServiceDays.map((fieldDay, index) => (
              <div key={index} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                <div className="flex-1">
                  <div className="flex items-center space-x-2">
                    <p className="font-medium text-gray-800">
                      {dayNames[fieldDay.day]}
                    </p>
                    {isPriorityFieldDay(fieldDay) && (
                      <span className="text-xs font-medium text-purple-700 bg-purple-100 px-2 py-0.5 rounded-full">
                        Priority
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-gray-600">
                    {fieldDay.type === 'h2h' ? 'House to House/Return Visits' : 'Cart Witnessing'} • {fieldDay.potentialHours}h
                    {getMaxExtraHours(fieldDay) > 0 && (
                      <span className="text-gray-500"> (up to +{getMaxExtraHours(fieldDay)}h)</span>
                    )}
                  </p>
                </div>
                <div className="flex items-center">
                  <button
                    onClick={() => handleEditFieldServiceDay(fieldDay)}
                    disabled={deletingDay !== null}
                    className="p-1 text-blue-600 hover:bg-blue-50 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg transition-colors"
                    title="Edit day"
                  >
                    <Edit size={16} />
                  </button>
                  <button
                    onClick={() => handleDeleteFieldServiceDay(fieldDay)}
                    disabled={deletingDay !== null}
                    className="p-1 text-red-600 hover:bg-red-50 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg transition-colors flex items-center justify-center w-7 h-7"
                    title="Delete day"
                  >
                    {deletingDay === fieldDay ? (
                      <div className="w-3.5 h-3.5 border-2 border-red-400 border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <Trash2 size={16} />
                    )}
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-center py-8 text-gray-500">
            <Calendar size={48} className="mx-auto mb-4 opacity-50" />
            <p className="font-medium">No field service days configured</p>
            <p className="text-sm">Add the days you go out, and how long you have on each, to get a plan for the month</p>
          </div>
        )}
        {/* How the month's hours spread over these days. Switching either way drops
            the saved plan so the next one is laid out fresh. */}
        {localSettings.fieldServiceDays.length > 0 && (
          <label className="mt-4 flex items-start space-x-3 p-3 bg-gray-50 rounded-xl border border-gray-300 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(localSettings.frontLoad)}
              onChange={(e) => handleToggleFrontLoad(e.target.checked)}
              className="mt-0.5 w-4 h-4 text-purple-600 rounded focus:ring-2 focus:ring-purple-500"
            />
            <span>
              <span className="block text-sm font-medium text-gray-700">Front-load my month</span>
              <span className="block text-xs text-gray-500">
                Heavier days early in the month, lighter ones at the end, so there's room to catch up.
              </span>
            </span>
          </label>
        )}
      </div>

      {/* One-off changes to the week: set from the Calendar, reviewed and removed here */}
      <div className="bg-white rounded-xl p-6">
        <div className="flex items-center space-x-3 mb-1">
          <Calendar size={24} className="text-blue-500" />
          <h3 className="text-lg font-semibold text-gray-800">Days off &amp; extra days</h3>
        </div>
        <p className="text-sm text-gray-600 mb-4">
          Tap a day ahead on the Calendar to take it off or add it. Your plan spreads the hours to match.
        </p>
        {upcomingOverrides.length > 0 ? (
          <ul className="space-y-2">
            {upcomingOverrides.map(override => (
              <li key={override.date} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                <div className="min-w-0">
                  <p className="font-medium text-gray-800">
                    {new Date(`${override.date}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}
                  </p>
                  <p className="text-sm text-gray-600 truncate">
                    {override.kind === 'off'
                      ? `Not going out${override.note ? ` · ${override.note}` : ''}`
                      : `Going out · ${override.potentialHours}h ${override.type === 'h2h' ? 'house to house' : 'cart'}${override.note ? ` · ${override.note}` : ''}`}
                  </p>
                </div>
                <button
                  onClick={() => removeOverride(override.date)}
                  aria-label={`Remove the change on ${override.date}`}
                  className="p-2 text-red-600 hover:bg-red-50 rounded-lg flex-shrink-0"
                >
                  <Trash2 size={16} />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-gray-600">Nothing planned away from your usual week.</p>
        )}
      </div>

      {/* Sign Out Section - Moved to bottom */}
      <div className="bg-white rounded-xl p-6">
        <div className="flex items-center space-x-3 mb-4">
          <LogOut size={24} className="text-red-500" />
          <h3 className="text-lg font-semibold text-gray-800">Account</h3>
        </div>
        
        <div className="space-y-3">
          <p className="text-gray-600 text-sm">
            Sign out of your account to switch users or for security purposes.
          </p>
          
          <button
            onClick={handleSignOut}
            disabled={signingOut}
            className="w-full bg-red-600 hover:bg-red-700 disabled:bg-red-400 text-white py-3 px-4 rounded-xl font-medium transition-colors duration-200 flex items-center justify-center space-x-2"
          >
            {signingOut ? (
              <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
            ) : (
              <>
                <LogOut size={20} />
                <span>Sign Out</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Edit Profile Modal */}
      {profile && (
        <EditProfileModal
          profile={profile}
          isOpen={showEditModal}
          onClose={() => setShowEditModal(false)}
          onSave={handleProfileUpdate}
          onUploadAvatar={onUploadAvatar}
        />
      )}

      {/* Edit Field Service Day Modal */}
      <EditFieldServiceDayModal
        fieldServiceDay={editingFieldServiceDay}
        isOpen={showFieldServiceModal}
        onClose={() => {
          setShowFieldServiceModal(false);
          setEditingFieldServiceDay(null);
        }}
        onSave={handleFieldServiceDayUpdate}
        existingDays={localSettings.fieldServiceDays}
      />
    </div>
  );
};

export default SettingsTab;