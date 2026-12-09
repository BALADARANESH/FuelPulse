import { useState } from 'react'
import { User, Mail, Lock, ArrowRight, AlertCircle, CheckCircle2 } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { validateStrongPassword } from '../../lib/validation'
import toast from 'react-hot-toast'

const RegisterForm = ({ onSwitchToLogin, onCodeSent }) => {
  const { initiateRegistration } = useAuth()
  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const pwValidation = validateStrongPassword(password)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')

    if (password !== confirmPassword) {
      setError('Passwords do not match.')
      return
    }

    if (!pwValidation.isValid) {
      setError(pwValidation.errorMessage)
      return
    }

    setLoading(true)
    try {
      const res = await initiateRegistration(email, password, displayName)
      if (res?.mode === 'firebase-link') {
        toast.success(`Verification email sent to ${res.email}! Check your Gmail inbox or spam.`)
      } else if (res?.emailStatus?.sentViaApi) {
        toast.success(`Verification code sent to ${res.email}!`)
      } else {
        toast.success(`Verification ready for ${res.email}!`)
      }
      onCodeSent(res)
    } catch (err) {
      console.error(err)
      const errCode = err?.code || ''
      if (errCode.includes('email-already-in-use')) {
        setError('This email already has an account. Please switch to Sign In or check your password.')
      } else {
        setError(err.message || 'Failed to initiate registration.')
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && (
        <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/35 text-red-700 dark:text-red-300 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div>
        <label className="label">Full Name</label>
        <div className="relative">
          <User className="w-4 h-4 text-[#486B8A] dark:text-coastal-sky absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            required
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="e.g. Baladaranesh C S"
            className="input-field pl-10"
          />
        </div>
      </div>

      <div>
        <label className="label">Email Address</label>
        <div className="relative">
          <Mail className="w-4 h-4 text-[#486B8A] dark:text-coastal-sky absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="driver@fuelpulse.in"
            className="input-field pl-10"
          />
        </div>
      </div>

      <div>
        <label className="label">Password</label>
        <div className="relative">
          <Lock className="w-4 h-4 text-[#486B8A] dark:text-coastal-sky absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Min 6 chars (e.g. Ride@2026)"
            className="input-field pl-10"
          />
        </div>
        <div className="mt-2 grid grid-cols-2 gap-1.5 text-[11px]">
          {[
            { ok: pwValidation.checks.minLength, label: '6+ characters' },
            { ok: pwValidation.checks.hasUppercase, label: '1 Uppercase (A-Z)' },
            { ok: pwValidation.checks.hasNumber, label: '1 Number (0-9)' },
            { ok: pwValidation.checks.hasSpecial, label: '1 Special (!@#$)' },
          ].map(({ ok, label }) => (
            <span
              key={label}
              className={`inline-flex items-center gap-1 ${
                ok ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : 'text-[#486B8A] dark:text-coastal-sky/75'
              }`}
            >
              <CheckCircle2 className={`w-3 h-3 ${ok ? 'opacity-100' : 'opacity-35'}`} />
              <span>{label}</span>
            </span>
          ))}
        </div>
      </div>

      <div>
        <label className="label">Confirm Password</label>
        <div className="relative">
          <Lock className="w-4 h-4 text-[#486B8A] dark:text-coastal-sky absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="password"
            required
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Repeat password"
            className="input-field pl-10"
          />
        </div>
      </div>

      <button
        type="submit"
        disabled={loading}
        className="btn-primary w-full mt-2"
      >
        {loading ? (
          'Sending Verification...'
        ) : (
          <>
            <span>Create Account &amp; Verify Email</span>
            <ArrowRight className="w-4 h-4" />
          </>
        )}
      </button>

      <div className="text-center pt-2">
        <p className="text-xs text-[#486B8A] dark:text-coastal-sky">
          Already have an account?{' '}
          <button
            type="button"
            onClick={onSwitchToLogin}
            className="text-coastal-blue dark:text-coastal-peach hover:underline font-semibold"
          >
            Sign in
          </button>
        </p>
      </div>
    </form>
  )
}

export default RegisterForm
