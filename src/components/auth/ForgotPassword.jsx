import { useState } from 'react'
import { Mail, ArrowLeft, ArrowRight, AlertCircle, CheckCircle } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'

const ForgotPassword = ({ onBackToLogin }) => {
  const { forgotPassword } = useAuth()
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await forgotPassword(email)
      setSent(true)
    } catch (err) {
      console.error(err)
      setError(err.message || 'Failed to send password reset email.')
    } finally {
      setLoading(false)
    }
  }

  if (sent) {
    return (
      <div className="space-y-4 text-center">
        <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
          <CheckCircle className="w-6 h-6" />
        </div>
        <h3 className="text-base font-bold text-[#1E293B] dark:text-coastal-cream">Reset Email Sent</h3>
        <p className="text-xs text-[#486B8A] dark:text-coastal-sky leading-relaxed">
          We have sent password reset instructions to <span className="text-[#1E293B] dark:text-coastal-cream font-medium">{email}</span>. Please check your inbox and spam folder.
        </p>
        <button
          type="button"
          onClick={onBackToLogin}
          className="btn-secondary w-full mt-4"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Sign In</span>
        </button>
      </div>
    )
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && (
        <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/35 text-red-700 dark:text-red-300 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <p className="text-xs text-[#486B8A] dark:text-coastal-sky leading-relaxed">
        Enter your registered email address and we'll send you a link to reset your FuelPulse account password.
      </p>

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

      <button
        type="submit"
        disabled={loading}
        className="btn-primary w-full"
      >
        {loading ? (
          'Sending Link...'
        ) : (
          <>
            <span>Send Reset Link</span>
            <ArrowRight className="w-4 h-4" />
          </>
        )}
      </button>

      <div className="text-center pt-2">
        <button
          type="button"
          onClick={onBackToLogin}
          className="inline-flex items-center gap-1.5 text-xs text-[#486B8A] dark:text-coastal-sky hover:underline"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Sign In</span>
        </button>
      </div>
    </form>
  )
}

export default ForgotPassword
