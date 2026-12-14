import React, { useState } from 'react'
import { Camera, HardHat, UserRound } from 'lucide-react'
import Switch from './ui/Switch'
import { fieldClass } from './ui/Button'
import { AuthAlert, AuthShell } from './auth/AuthParts'
import { getErrorMessage } from '../utils/errors'

interface ProfileSetupProps {
  onComplete: (profileData: {
    name: string
    service_type: 'publisher' | 'auxiliary_pioneer' | 'regular_pioneer'
    avatar_url?: string
    is_volunteer: boolean
  }) => Promise<void>
  onUploadAvatar: (file: File) => Promise<{ data: string | null; error: Error | null }>
  loading?: boolean
}

const ProfileSetup: React.FC<ProfileSetupProps> = ({ onComplete, onUploadAvatar, loading = false }) => {
  const [name, setName] = useState('')
  const [serviceType, setServiceType] = useState<'publisher' | 'auxiliary_pioneer' | 'regular_pioneer'>('publisher')
  const [isVolunteer, setIsVolunteer] = useState(false)
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const [uploadSuccess, setUploadSuccess] = useState(false)
  const [error, setError] = useState('')
  const [imageError, setImageError] = useState(false)

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    // Validate file type
    if (!file.type.startsWith('image/')) {
      setError('That file isn’t a photo. Please pick an image.')
      return
    }

    // Validate file size (max 5MB)
    if (file.size > 5 * 1024 * 1024) {
      setError('That photo is over 5MB. Please pick a smaller one.')
      return
    }

    setError('')
    setUploadSuccess(false)
    setImageError(false)
    setUploading(true)
    
    try {
      console.log('Uploading avatar during profile setup...')
      const { data: uploadedUrl, error: uploadError } = await onUploadAvatar(file)
      
      if (uploadError) {
        console.error('Avatar upload failed:', uploadError)
        setError('That photo couldn’t be uploaded. You can add one later in Settings.')
        // Create a preview URL so user can still see their selection
        const previewUrl = URL.createObjectURL(file)
        setAvatarUrl(previewUrl)
      } else if (uploadedUrl) {
        console.log('Avatar uploaded successfully')
        setAvatarUrl(uploadedUrl)
        setUploadSuccess(true)
        setError('')
      }
    } catch (err: unknown) {
      console.error('Avatar upload error:', err)
      setError('That photo couldn’t be uploaded. You can add one later in Settings.')
      // Create a preview URL so user can still see their selection
      const previewUrl = URL.createObjectURL(file)
      setAvatarUrl(previewUrl)
    } finally {
      setUploading(false)
    }
  }

  const handleImageError = () => {
    console.warn('Profile preview image failed to load:', avatarUrl)
    setImageError(true)
  }

  const handleImageLoad = () => {
    console.log('Profile preview image loaded successfully')
    setImageError(false)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    
    if (!name.trim()) {
      setError('Add your name so the app knows what to call you.')
      return
    }

    setError('')
    
    try {
      // Only use the avatar URL if upload was successful
      const finalAvatarUrl = uploadSuccess && avatarUrl ? avatarUrl : undefined

      await onComplete({
        name: name.trim(),
        service_type: serviceType,
        avatar_url: finalAvatarUrl,
        is_volunteer: isVolunteer
      })
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Your profile couldn’t be saved. Please try again.'))
    }
  }

  const types: { value: typeof serviceType; title: string; detail: string }[] = [
    { value: 'publisher', title: 'Publisher', detail: 'No hour requirement; set your own goal' },
    { value: 'auxiliary_pioneer', title: 'Auxiliary pioneer', detail: '30h a month · 360h a year' },
    { value: 'regular_pioneer', title: 'Regular pioneer', detail: '50h a month · 600h a year' }
  ]

  return (
    <AuthShell className="pt-[max(48px,env(safe-area-inset-top))]">
      <div className="flex flex-col gap-3">
        <h1 className="font-display text-[30px] leading-tight font-bold tracking-[-0.02em] text-ink">Set up your profile</h1>
        <p className="text-[17px] leading-snug text-gray-600">This sets your targets. You can change it any time in Settings.</p>
      </div>

      <form onSubmit={handleSubmit} noValidate className="mt-7 flex flex-col gap-[26px]">
        {error && <AuthAlert>{error}</AuthAlert>}

        {/* Photo and name side by side: the photo is optional, so it doesn't lead */}
        <div className="flex items-end gap-3.5">
          <label className="relative w-[72px] h-[72px] shrink-0 cursor-pointer" aria-label="Add a profile photo">
            <span className="w-full h-full rounded-full bg-blue-50 text-blue-600 flex items-center justify-center overflow-hidden">
              {avatarUrl && !imageError ? (
                <img src={avatarUrl} alt="" className="w-full h-full object-cover" onError={handleImageError} onLoad={handleImageLoad} />
              ) : (
                <UserRound size={30} aria-hidden="true" />
              )}
            </span>
            {uploading && (
              <span className="absolute inset-0 rounded-full bg-gray-900/50 flex items-center justify-center" aria-hidden="true">
                <span className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
              </span>
            )}
            <span className="absolute -right-0.5 -bottom-0.5 w-7 h-7 rounded-full bg-blue-600 text-white border-[3px] border-white flex items-center justify-center" aria-hidden="true">
              <Camera size={13} />
            </span>
            <input type="file" accept="image/*" onChange={handleAvatarChange} disabled={uploading || loading} className="sr-only" />
          </label>
          <label className="flex-1 min-w-0 flex flex-col gap-3">
            <span className="text-sm font-semibold text-gray-700">What should we call you?</span>
            <input
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="Your name"
              autoComplete="given-name"
              disabled={loading}
              className={fieldClass(false)}
            />
          </label>
        </div>

        {/* Service type: the targets each one brings */}
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-2.5 text-sm font-semibold text-gray-700">How do you serve?</legend>
          {types.map(option => {
            const chosen = serviceType === option.value
            return (
              <label
                key={option.value}
                className={`min-h-[72px] px-[18px] py-4 rounded-2xl flex items-center gap-3.5 cursor-pointer transition-colors ${
                  chosen ? 'border-2 border-blue-600 bg-blue-50' : 'border border-gray-200 bg-white hover:bg-gray-50'
                }`}
              >
                <span className="flex-1 flex flex-col gap-0.5">
                  <span className="text-base font-semibold text-ink">{option.title}</span>
                  <span className={`text-sm ${chosen ? 'text-blue-800' : 'text-gray-600'}`}>{option.detail}</span>
                </span>
                <input
                  type="radio"
                  name="serviceType"
                  value={option.value}
                  checked={chosen}
                  onChange={() => setServiceType(option.value)}
                  disabled={loading}
                  className="w-[22px] h-[22px] accent-blue-600"
                />
              </label>
            )
          })}
        </fieldset>

        <div className="p-[18px] border border-gray-200 rounded-2xl flex items-center gap-3.5">
          <span className="w-9 h-9 shrink-0 rounded-chip bg-emerald-50 text-emerald-600 flex items-center justify-center" aria-hidden="true">
            <HardHat size={18} />
          </span>
          <span className="flex-1 flex flex-col gap-0.5">
            <span id="setup-volunteer" className="text-base font-semibold text-ink">I do volunteer work</span>
            <span className="text-sm leading-snug text-gray-600">LDC, building or relief work that earns hour credit</span>
          </span>
          <Switch checked={isVolunteer} onChange={setIsVolunteer} labelledBy="setup-volunteer" disabled={loading} />
        </div>

        <button
          type="submit"
          disabled={loading || uploading || !name.trim()}
          className="mt-1.5 h-14 rounded-2xl bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white text-[17px] font-semibold flex items-center justify-center"
        >
          {loading ? <span className="w-6 h-6 border-2 border-white border-t-transparent rounded-full animate-spin" aria-label="Saving" /> : 'Get started'}
        </button>
      </form>
    </AuthShell>
  )
}

export default ProfileSetup
