import React, { useState } from 'react'
import { Mail, Lock } from 'lucide-react'
import { AuthAlert, AuthField, AuthHeader, AuthShell, AuthSubmit } from './AuthParts'
import { AuthError } from '@supabase/supabase-js'

interface SignInFormProps {
  onBack: () => void
  onSignIn: (email: string, password: string) => Promise<{ error: AuthError | null }>
  onForgotPassword: () => void
  onSignUp?: () => void
}

interface FormErrors {
  email?: string
  password?: string
  general?: string
}

const SignInForm: React.FC<SignInFormProps> = ({ onBack, onSignIn, onForgotPassword, onSignUp }) => {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [errors, setErrors] = useState<FormErrors>({})

  const validateForm = (): boolean => {
    const newErrors: FormErrors = {}

    // Email validation
    if (!email.trim()) {
      newErrors.email = 'Enter the email you signed up with'
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      newErrors.email = 'That doesn’t look like an email address'
    }

    // Password validation
    if (!password) {
      newErrors.password = 'Enter your password'
    } else if (password.length < 6) {
      newErrors.password = 'Passwords are at least 6 characters'
    }

    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  const getErrorMessage = (error: AuthError): string => {
    console.log('Processing auth error:', error)
    
    // Handle specific Supabase auth error codes and messages
    const message = error.message?.toLowerCase() || ''
    
    // Check for invalid credentials - this is the most common error
    if (message.includes('invalid login credentials') || 
        message.includes('invalid email or password') ||
        message.includes('invalid credentials') ||
        message.includes('wrong password') ||
        message.includes('user not found')) {
      return 'That email and password don’t match. Check them, or reset your password.'
    }
    
    // Check for unconfirmed email
    if (message.includes('email not confirmed') || 
        message.includes('confirm your email')) {
      return 'Please check your email and click the confirmation link before signing in.'
    }
    
    // Check for rate limiting
    if (message.includes('too many requests') || 
        message.includes('rate limit') ||
        message.includes('email rate limit exceeded')) {
      return 'Too many login attempts. Please wait a few minutes before trying again.'
    }
    
    // Check for signup disabled
    if (message.includes('signup disabled') || 
        message.includes('signups not allowed')) {
      return 'New account registration is currently disabled.'
    }
    
    // Check for network errors
    if (message.includes('network') || 
        message.includes('fetch') ||
        message.includes('connection') ||
        error.name === 'NetworkError') {
      return 'Network error. Please check your internet connection and try again.'
    }
    
    // Check for weak password (though this shouldn't happen on sign in)
    if (message.includes('weak password') || 
        message.includes('password')) {
      return 'Password is too weak. Please choose a stronger password.'
    }
    
    // For any other errors, show a more specific message based on common patterns
    if (message.includes('invalid')) {
      return 'That email and password don’t match. Check them, or reset your password.'
    }
    
    if (message.includes('not found')) {
      return 'No account found with this email address. Please check your email or create a new account.'
    }
    
    // If we have a short, readable error message, use it
    if (error.message && error.message.length < 100 && !error.message.includes('Error:')) {
      return error.message
    }
    
    // Fallback for truly unexpected errors
    return 'Unable to sign in. Please check your credentials and try again.'
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    
    if (!validateForm()) return

    setLoading(true)
    setErrors({})

    console.log('Starting sign in process...')

    const { error } = await onSignIn(email, password)
    
    console.log('Sign in completed, error:', error)
    
    if (error) {
      // This is a Supabase auth error, not an exception
      const errorMessage = getErrorMessage(error)
      console.log('Setting error message:', errorMessage)
      setErrors({ general: errorMessage })
    }
    // If successful (no error), the parent component will handle navigation
    
    setLoading(false)
  }

  return (
    <AuthShell>
      <AuthHeader title="Welcome back" detail="Sign in to pick up where you left off." onBack={onBack} />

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
          autoComplete="current-password"
          value={password}
          onChange={e => setPassword(e.target.value)}
          placeholder="Your password"
          disabled={loading}
          error={errors.password}
          reveal={{ shown: showPassword, onToggle: () => setShowPassword(!showPassword) }}
          aside={
            <button type="button" onClick={onForgotPassword} disabled={loading} className="text-sm font-semibold text-blue-700">
              Forgot it?
            </button>
          }
        />

        {errors.general && <AuthAlert>{errors.general}</AuthAlert>}

        <AuthSubmit loading={loading}>Sign in</AuthSubmit>
      </form>

      {onSignUp && (
        <p className="mt-auto pt-10 text-center text-[15px] text-gray-600">
          New here?{' '}
          <button type="button" onClick={onSignUp} className="font-semibold text-blue-700">
            Create an account
          </button>
        </p>
      )}
    </AuthShell>
  )
}

export default SignInForm
