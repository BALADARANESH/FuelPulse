import { useState } from 'react'
import { Mail, Lock, ArrowRight, AlertCircle } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import toast from 'react-hot-toast'

const LoginForm = ({ onSwitchToRegister, onSwitchToForgotPassword }) => {
  const { login, isFirebaseConfigured } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const signedInUser = await login(email, password)
      if (signedInUser?.isVerified === false) {
        toast('Verification code sent to your email!', { icon: '🔐' })
      } else {
        toast.success('Welcome back to FuelPulse!')
      }
    } catch (err) {
      console.error(err)
      const code = err.code || ''
      if (code.includes('user-not-found') || code.includes('wrong-password') || code.includes('invalid-credential')) {
        setError(
          isFirebaseConfigured
            ? 'Invalid email or password. (If you just connected Cloud Sync and have not created a cloud account yet, click "Register now" once with this email & password.)'
            : 'Invalid email or password. Please try again.'
        )
      } else if (code.includes('too-many-requests')) {
        setError('Too many failed attempts. Please try again later or reset password.')
      } else {
        setError(err.message || 'Failed to sign in. Please check your credentials.')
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
        <div className="flex items-center justify-between mb-1.5">
          <label className="label mb-0">Password</label>
          <button
            type="button"
            onClick={onSwitchToForgotPassword}
            className="text-xs text-coastal-blue dark:text-coastal-sky hover:underline font-medium"
          >
            Forgot password?
          </button>
        </div>
        <div className="relative">
          <Lock className="w-4 h-4 text-[#486B8A] dark:text-coastal-sky absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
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
          'Signing in...'
        ) : (
          <>
            <span>Sign In</span>
            <ArrowRight className="w-4 h-4" />
          </>
        )}
      </button>

      <div className="text-center pt-2">
        <p className="text-xs text-[#486B8A] dark:text-coastal-sky">
          Don't have an account?{' '}
          <button
            type="button"
            onClick={onSwitchToRegister}
            className="text-coastal-blue dark:text-coastal-peach hover:underline font-semibold"
          >
            Register now
          </button>
        </p>
      </div>
    </form>
  )
}

export default LoginForm
