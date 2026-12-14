import React, { useState } from 'react'
import { Mail } from 'lucide-react'
import { AuthAlert, AuthField, AuthHeader, AuthSent, AuthShell, AuthSubmit } from './AuthParts'
import { AuthError } from '@supabase/supabase-js'

interface ForgotPasswordFormProps {
  onBack: () => void
  onResetPassword: (email: string) => Promise<{ error: AuthError | null }>
}

const ForgotPasswordForm: React.FC<ForgotPasswordFormProps> = ({ onBack, onResetPassword }) => {
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)

  const getErrorMessage = (error: AuthError): string => {
    console.log('Processing auth error:', error)
    
    // Handle specific Supabase auth error codes and messages
    const message = error.message?.toLowerCase() || ''
    
    if (message.includes('user not found') || 
        message.includes('email not found') ||
        message.includes('no user found')) {
      return 'No account found with this email address. Please check the email or create a new account.'
    }
    
    if (message.includes('invalid email') ||
        message.includes('invalid login credentials')) {
      return 'Please enter a valid email address.'
    }
    
    if (message.includes('email rate limit exceeded') || 
        message.includes('rate limit') ||
        message.includes('too many requests')) {
      return 'Too many password reset requests. Please wait a few minutes before trying again.'
    }
    
    if (message.includes('network') || message.includes('fetch')) {
      return 'Network error. Please check your internet connection and try again.'
    }
    
    if (message.includes('service unavailable') || message.includes('temporarily unavailable')) {
      return 'Password reset service is temporarily unavailable. Please try again later.'
    }
    
    // For any other errors, show the original message if it's user-friendly
    if (error.message && error.message.length < 100 && !error.message.includes('Error')) {
      return error.message
    }
    
    // Fallback for truly unexpected errors
    return 'Unable to send password reset email. Please try again or contact support.'
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    
    if (!email.trim()) {
      setError('Enter the email you signed up with')
      return
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError('That doesn’t look like an email address')
      return
    }

    setLoading(true)
    setError('')

    console.log('Starting password reset process...')

    const { error: resetError } = await onResetPassword(email)
    
    console.log('Password reset completed, error:', resetError)
    
    if (resetError) {
      // This is a Supabase auth error, not an exception
      const errorMessage = getErrorMessage(resetError)
      console.log('Setting error message:', errorMessage)
      setError(errorMessage)
    } else {
      setSuccess(true)
    }
    
    setLoading(false)
  }

  if (success) {
    return (
      <AuthSent title="Check your email" action="Back to sign in" onAction={onBack}>
        If there’s an account for <strong className="text-ink">{email}</strong>, a link to set a new password is on its way.
      </AuthSent>
    )
  }

  return (
    <AuthShell>
      <AuthHeader title="Reset your password" detail="We’ll email you a link to set a new one." onBack={onBack} />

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
        />
        {error && <AuthAlert>{error}</AuthAlert>}
        <AuthSubmit loading={loading}>Send reset link</AuthSubmit>
      </form>
    </AuthShell>
  )
}

export default ForgotPasswordForm
