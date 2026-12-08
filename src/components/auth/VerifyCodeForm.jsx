import { useState, useEffect, useRef } from 'react'
import {
  Mail,
  CheckCircle2,
  ArrowRight,
  AlertCircle,
  RefreshCw,
  ArrowLeft,
  ExternalLink,
  ShieldCheck,
} from 'lucide-react'
import { openEmailInbox } from '../../lib/emailService'

const VerifyCodeForm = ({
  email,
  mode = 'otp',
  expectedCode,
  emailStatus = null,
  onVerifySuccess,
  onCheckCloudVerified,
  onResendCode,
  onBack,
}) => {
  const [digits, setDigits] = useState(['', '', '', '', '', ''])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [countdown, setCountdown] = useState(60)
  const [showOfflineHelp, setShowOfflineHelp] = useState(false)
  const inputRefs = useRef([])

  // Countdown timer for resend
  useEffect(() => {
    if (countdown > 0) {
      const timer = setTimeout(() => setCountdown((c) => c - 1), 1000)
      return () => clearTimeout(timer)
    }
  }, [countdown])

  // Auto-poll Firebase emailVerified every 3s when using real email link mode
  useEffect(() => {
    if (mode !== 'firebase-link' || !onCheckCloudVerified) return

    const interval = setInterval(async () => {
      try {
        const verified = await onCheckCloudVerified(true)
        if (verified) {
          clearInterval(interval)
        }
      } catch {
        // ignore transient polling error
      }
    }, 3000)

    return () => clearInterval(interval)
  }, [mode, onCheckCloudVerified])

  // Focus first OTP input on mount in OTP mode
  useEffect(() => {
    if (mode === 'otp' && inputRefs.current[0]) {
      inputRefs.current[0].focus()
    }
  }, [mode])

  const handleChange = (index, value) => {
    const clean = value.replace(/\D/g, '')
    if (!clean) {
      const nextDigits = [...digits]
      nextDigits[index] = ''
      setDigits(nextDigits)
      return
    }

    if (clean.length > 1) {
      const pasted = clean.slice(0, 6).split('')
      const nextDigits = [...digits]
      pasted.forEach((char, i) => {
        if (i < 6) nextDigits[i] = char
      })
      setDigits(nextDigits)
      const focusIndex = Math.min(pasted.length, 5)
      inputRefs.current[focusIndex]?.focus()
      return
    }

    const nextDigits = [...digits]
    nextDigits[index] = clean[0]
    setDigits(nextDigits)
    setError('')

    if (index < 5) {
      inputRefs.current[index + 1]?.focus()
    }
  }

  const handleKeyDown = (index, e) => {
    if (e.key === 'Backspace' && !digits[index] && index > 0) {
      inputRefs.current[index - 1]?.focus()
    }
  }

  const handleVerifyOtp = async (e) => {
    e?.preventDefault()
    setError('')
    const entered = digits.join('')

    if (entered.length < 6) {
      setError('Please enter the complete 6-digit verification code.')
      return
    }

    setLoading(true)
    if (entered.trim() === String(expectedCode).trim()) {
      try {
        await onVerifySuccess(entered)
      } catch (err) {
        setError(err.message || 'Verification failed. Please try again.')
      } finally {
        setLoading(false)
      }
    } else {
      setLoading(false)
      setError('Incorrect verification code. Please check your mail and try again.')
    }
  }

  const handleManualCloudCheck = async () => {
    if (!onCheckCloudVerified) return
    setError('')
    setLoading(true)
    try {
      const ok = await onCheckCloudVerified(false)
      if (!ok) {
        setError('Email is not verified yet. Please open your Gmail (Inbox or Spam) and click the verification link first.')
      }
    } catch (err) {
      setError(err.message || 'Could not check verification status.')
    } finally {
      setLoading(false)
    }
  }

  const handleResend = async () => {
    if (countdown > 0) return
    setDigits(['', '', '', '', '', ''])
    setError('')
    setCountdown(60)
    await onResendCode()
    if (mode === 'otp') {
      inputRefs.current[0]?.focus()
    }
  }

  /* ==================== REAL FIREBASE EMAIL LINK MODE ==================== */
  if (mode === 'firebase-link') {
    return (
      <div className="space-y-5">
        <div className="text-center">
          <div className="w-14 h-14 rounded-2xl bg-coastal-blue/15 border border-coastal-blue/40 text-coastal-sky flex items-center justify-center mx-auto mb-3">
            <Mail className="w-7 h-7" />
          </div>
          <h3 className="text-lg font-bold text-coastal-cream">Verify Your Email Inbox</h3>
          <p className="text-xs text-coastal-sky mt-1 leading-relaxed">
            We sent a real verification email to:
            <span className="block font-bold text-coastal-cream text-sm mt-0.5">{email}</span>
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-coastal-blue/10 border border-coastal-blue/35 text-center space-y-2.5">
          <div className="flex items-center justify-center gap-1.5 text-xs font-semibold text-coastal-peach">
            <ShieldCheck className="w-4 h-4 flex-shrink-0" />
            <span>Verification Link Sent via Firebase Auth</span>
          </div>
          <p className="text-[11px] text-coastal-cream/90 leading-relaxed">
            Open Gmail (check <strong>Inbox</strong> or <strong>Spam</strong>) and click the verification link from <strong>FuelPulse</strong>. This screen opens automatically once clicked!
          </p>
          <div className="pt-1">
            <button
              type="button"
              onClick={() => openEmailInbox(email)}
              className="px-4 py-2 rounded-xl bg-coastal-blue/25 hover:bg-coastal-blue/35 border border-coastal-blue/50 text-coastal-cream text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Open Email Inbox</span>
            </button>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-red-300 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <button
          type="button"
          onClick={handleManualCloudCheck}
          disabled={loading}
          className="btn-primary w-full py-3"
        >
          {loading ? (
            'Checking Verification...'
          ) : (
            <>
              <span>I&apos;ve Verified My Email → Open App</span>
              <ArrowRight className="w-4 h-4" />
            </>
          )}
        </button>

        <div className="flex items-center justify-between text-xs pt-2 border-t border-storm-700">
          <button
            type="button"
            onClick={onBack}
            className="text-coastal-sky hover:text-coastal-cream flex items-center gap-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Change Email</span>
          </button>

          <button
            type="button"
            onClick={handleResend}
            disabled={countdown > 0}
            className={`flex items-center gap-1.5 font-semibold ${
              countdown > 0
                ? 'text-slate-500 cursor-not-allowed'
                : 'text-coastal-peach hover:underline'
            }`}
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{countdown > 0 ? `Resend in ${countdown}s` : 'Resend Verification Email'}</span>
          </button>
        </div>
      </div>
    )
  }

  /* ==================== LOCAL / OFFLINE 6-DIGIT OTP MODE ==================== */
  return (
    <div className="space-y-5">
      <div className="text-center">
        <div className="w-14 h-14 rounded-2xl bg-coastal-blue/15 border border-coastal-blue/35 text-coastal-sky flex items-center justify-center mx-auto mb-3">
          <Mail className="w-7 h-7" />
        </div>
        <h3 className="text-lg font-bold text-coastal-cream">Verify Your Email</h3>
        <p className="text-xs text-coastal-sky mt-1 leading-relaxed">
          We sent a 6-digit verification code to:
          <span className="block font-semibold text-coastal-cream text-sm mt-0.5">{email}</span>
        </p>
      </div>

      {emailStatus?.needsActivation ? (
        <div className="p-3.5 rounded-2xl bg-coastal-peach/15 border border-coastal-peach/40 text-center space-y-2">
          <div className="flex items-center justify-center gap-1.5 text-xs font-semibold text-coastal-peach">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>1-Time Email Relay Activation Needed</span>
          </div>
          <p className="text-[11px] text-coastal-cream/90 leading-snug">
            Check Gmail Inbox or Spam for <strong>FormSubmit</strong> activation, or tap <strong>Show Verification Code</strong> below.
          </p>
          <div className="pt-1">
            <button
              type="button"
              onClick={() => openEmailInbox(email)}
              className="px-3.5 py-1.5 rounded-xl bg-coastal-peach/20 hover:bg-coastal-peach/30 border border-coastal-peach/40 text-coastal-cream text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Open Email Inbox</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="p-3.5 rounded-2xl bg-coastal-blue/10 border border-coastal-blue/30 text-center space-y-2">
          <div className="flex items-center justify-center gap-1.5 text-xs font-semibold text-coastal-sky">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
            <span>Code dispatched to your email!</span>
          </div>
          <div className="pt-1">
            <button
              type="button"
              onClick={() => openEmailInbox(email)}
              className="px-3.5 py-1.5 rounded-xl bg-coastal-blue/25 hover:bg-coastal-blue/35 border border-coastal-blue/40 text-coastal-cream text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Open Email Inbox</span>
            </button>
          </div>
        </div>
      )}

      {error && (
        <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-red-300 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleVerifyOtp} className="space-y-4">
        <div>
          <label className="label text-center block mb-2">Enter 6-Digit Code</label>
          <div className="flex items-center justify-center gap-2 sm:gap-3">
            {digits.map((digit, idx) => (
              <input
                key={idx}
                ref={(el) => (inputRefs.current[idx] = el)}
                type="text"
                inputMode="numeric"
                maxLength={1}
                value={digit}
                onChange={(e) => handleChange(idx, e.target.value)}
                onKeyDown={(e) => handleKeyDown(idx, e)}
                className="w-11 h-12 sm:w-12 sm:h-14 text-center text-xl font-bold bg-storm-950 border border-storm-700 rounded-xl text-coastal-cream focus:outline-none focus:border-coastal-blue focus:ring-1 focus:ring-coastal-blue font-mono"
              />
            ))}
          </div>
        </div>

        <button
          type="submit"
          disabled={loading || digits.join('').length < 6}
          className="btn-primary w-full py-3"
        >
          {loading ? (
            'Verifying Code...'
          ) : (
            <>
              <span>Verify &amp; Access FuelPulse</span>
              <ArrowRight className="w-4 h-4" />
            </>
          )}
        </button>
      </form>

      <div className="flex items-center justify-between text-xs pt-2 border-t border-storm-700">
        <button
          type="button"
          onClick={onBack}
          className="text-coastal-sky hover:text-coastal-cream flex items-center gap-1.5"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Change Email</span>
        </button>

        <button
          type="button"
          onClick={handleResend}
          disabled={countdown > 0}
          className={`flex items-center gap-1.5 font-semibold ${
            countdown > 0
              ? 'text-slate-500 cursor-not-allowed'
              : 'text-coastal-peach hover:underline'
          }`}
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>{countdown > 0 ? `Resend in ${countdown}s` : 'Resend Code'}</span>
        </button>
      </div>

      <div className="text-center pt-1">
        {!showOfflineHelp ? (
          <button
            type="button"
            onClick={() => setShowOfflineHelp(true)}
            className="text-xs text-coastal-sky hover:text-coastal-cream underline transition-colors font-medium"
          >
            Didn&apos;t receive the email? Show Verification Code
          </button>
        ) : (
          <div className="p-2.5 rounded-xl bg-storm-950 border border-storm-700 text-xs text-coastal-cream flex items-center justify-between gap-2">
            <span>Verification Code:</span>
            <span className="font-mono font-bold text-coastal-peach bg-storm-900 px-2.5 py-0.5 rounded border border-storm-700 tracking-wider">
              {expectedCode}
            </span>
          </div>
        )}
      </div>
    </div>
  )
}

export default VerifyCodeForm
