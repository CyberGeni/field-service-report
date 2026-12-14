import React, { useState } from 'react'
import { Mail, Lock } from 'lucide-react'
import { AuthAlert, AuthField, AuthHeader, AuthSent, AuthShell, AuthSubmit } from './AuthParts'
import { AuthError } from '@supabase/supabase-js'

interface SignUpFormProps {
  onBack: () => void
  onSignUp: (email: string, password: string) => Promise<{ error: AuthError | null }>
  onSignIn?: () => void
}

interface FormErrors {
  email?: string
  password?: string
  confirmPassword?: string
  general?: string
}

const SignUpForm: React.FC<SignUpFormProps> = ({ onBack, onSignUp, onSignIn }) => {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [errors, setErrors] = useState<FormErrors>({})
  const [success, setSuccess] = useState(false)

  const validateForm = (): boolean => {
    const newErrors: FormErrors = {}

    // Email validation
    if (!email.trim()) {
      newErrors.email = 'Email is required'
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      newErrors.email = 'Please enter a valid email address'
    }

    // Password validation - only require 6 characters minimum
    if (!password) {
      newErrors.password = 'Password is required'
    } else if (password.length < 6) {
      newErrors.password = 'Password must be at least 6 characters'
    }

    // Confirm password validation
    if (!confirmPassword) {
      newErrors.confirmPassword = 'Please confirm your password'
    } else if (password !== confirmPassword) {
      newErrors.confirmPassword = 'Passwords do not match'
    }

    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  const getErrorMessage = (error: AuthError): string => {
    console.log('Processing auth error:', error)
    
    // Handle specific Supabase auth error codes and messages
    const message = error.message?.toLowerCase() || ''
    
    // Check for existing user - this is the most common signup error
    if (message.includes('user already registered') || 
        message.includes('email already registered') ||
        message.includes('email already exists') ||
        message.includes('already been registered') ||
        message.includes('user with this email already exists') ||
        message.includes('duplicate')) {
      return 'An account with this email address already exists. Please sign in instead or use a different email.'
    }
    
    // Check for invalid email format
    if (message.includes('invalid email') || 
        message.includes('email format')) {
      return 'Please enter a valid email address.'
    }
    
    // Check for password issues - simplified for 6 character minimum
    if (message.includes('weak password') || 
        message.includes('password too weak') ||
        message.includes('password must be') ||
        message.includes('password should be')) {
      return 'Password must be at least 6 characters long.'
    }
    
    // Check for signup disabled
    if (message.includes('signup disabled') || 
        message.includes('signups not allowed') ||
        message.includes('registration disabled')) {
      return 'New account registration is currently disabled. Please contact support.'
    }
    
    // Check for rate limiting
    if (message.includes('email rate limit exceeded') || 
        message.includes('rate limit') ||
        message.includes('too many requests') ||
        message.includes('too many signup attempts')) {
      return 'Too many signup attempts. Please wait a few minutes before trying again.'
    }
    
    // Check for network errors
    if (message.includes('network') || 
        message.includes('fetch') ||
        message.includes('connection') ||
        error.name === 'NetworkError') {
      return 'Network error. Please check your internet connection and try again.'
    }
    
    // Check for domain restrictions
    if (message.includes('invalid') && message.includes('domain')) {
      return 'Email domain is not allowed. Please use a different email address.'
    }
    
    // Check for captcha issues
    if (message.includes('captcha') || 
        message.includes('verification')) {
      return 'Security verification failed. Please try again.'
    }
    
    // For any other errors, check for common patterns
    if (message.includes('invalid')) {
      return 'Please check your email address and try again.'
    }
    
    if (message.includes('password')) {
      return 'Password must be at least 6 characters long.'
    }
    
    // If we have a short, readable error message, use it
    if (error.message && error.message.length < 100 && !error.message.includes('Error:')) {
      return error.message
    }
    
    // Fallback for truly unexpected errors
    return 'Unable to create account. Please check your information and try again.'
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    
    if (!validateForm()) return

    setLoading(true)
    setErrors({})

    console.log('Starting sign up process...')

    const { error } = await onSignUp(email, password)
    
    console.log('Sign up completed, error:', error)
    
    if (error) {
      // This is a Supabase auth error, not an exception
      const errorMessage = getErrorMessage(error)
      console.log('Setting error message:', errorMessage)
      setErrors({ general: errorMessage })
    } else {
      setSuccess(true)
    }
    
    setLoading(false)
  }

  if (success) {
    return (
      <AuthSent title="Check your email" action="Back to sign in" onAction={onSignIn ?? onBack}>
        We’ve sent a link to <strong className="text-ink">{email}</strong>. Tap it to finish setting up your account.
      </AuthSent>
    )
  }

  return (
    <AuthShell>
      <AuthHeader title="Join trackah" detail="An account keeps your hours safe and on all your devices." onBack={onBack} />

      <form onSubmit={handleSubmit} noValidate className="mt-8 flex flex-col gap-6">
        <AuthField
          label="Email"
          icon={Mail}
          type="email"
          autoComplete="email"
          inputMode="email"
          value={email}
          onChange={e => setEmail(e.target.value)}
          placeholder="you@example.com"
          disabled={loading}
          error={errors.email}
        />
        <AuthField
          label="Password"
          icon={Lock}
          autoComplete="new-password"
          value={password}
          onChange={e => setPassword(e.target.value)}
          placeholder="At least 6 characters"
          disabled={loading}
          error={errors.password}
          reveal={{ shown: showPassword, onToggle: () => setShowPassword(!showPassword) }}
        />
        <AuthField
          label="Password again"
          icon={Lock}
          autoComplete="new-password"
          value={confirmPassword}
          onChange={e => setConfirmPassword(e.target.value)}
          placeholder="The same password"
          disabled={loading}
          error={errors.confirmPassword}
          reveal={{ shown: showConfirmPassword, onToggle: () => setShowConfirmPassword(!showConfirmPassword) }}
        />

        {errors.general && <AuthAlert>{errors.general}</AuthAlert>}

        <AuthSubmit loading={loading}>Create account</AuthSubmit>
      </form>

      {onSignIn && (
        <p className="mt-auto pt-10 text-center text-[15px] text-gray-600">
          Already have one?{' '}
          <button type="button" onClick={onSignIn} className="font-semibold text-blue-700">
            Sign in
          </button>
        </p>
      )}
    </AuthShell>
  )
}

export default SignUpForm
