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
  hideFallbackCode = false,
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
          <div className="w-14 h-14 rounded-2xl bg-coastal-sky/30 dark:bg-coastal-blue/15 border border-coastal-sky dark:border-coastal-blue/40 text-coastal-blue dark:text-coastal-sky flex items-center justify-center mx-auto mb-3 icon-3d">
            <Mail className="w-7 h-7" />
          </div>
          <h3 className="text-lg font-bold text-[#1E293B] dark:text-coastal-cream">Verify Your Email Inbox</h3>
          <p className="text-xs text-[#486B8A] dark:text-coastal-sky mt-1 leading-relaxed">
            We sent a real verification email to:
            <span className="block font-bold text-[#1E293B] dark:text-coastal-cream text-sm mt-0.5">{email}</span>
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-coastal-sky/20 dark:bg-coastal-blue/10 border border-coastal-sky dark:border-coastal-blue/35 text-center space-y-2.5">
          <div className="flex items-center justify-center gap-1.5 text-xs font-semibold text-[#8A3B22] dark:text-coastal-peach">
            <ShieldCheck className="w-4 h-4 flex-shrink-0" />
            <span>Verification Link Sent via Firebase Auth</span>
          </div>
          <p className="text-[11px] text-[#1E293B]/85 dark:text-coastal-cream/90 leading-relaxed">
            Open Gmail (check <strong>Inbox</strong> or <strong>Spam</strong>) and click the verification link from <strong>FuelPulse</strong>. This screen opens automatically once clicked!
          </p>
          <div className="pt-1">
            <button
              type="button"
              onClick={() => openEmailInbox(email)}
              className="btn-secondary text-xs py-2 px-4 inline-flex items-center gap-1.5"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Open Email Inbox</span>
            </button>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/35 text-red-700 dark:text-red-300 text-xs flex items-center gap-2">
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

        <div className="flex items-center justify-between text-xs pt-2 border-t border-[#E6DFCF] dark:border-[#3A3650]">
          <button
            type="button"
            onClick={onBack}
            className="text-[#486B8A] dark:text-coastal-sky hover:underline flex items-center gap-1.5"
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
                ? 'text-slate-400 cursor-not-allowed'
                : 'text-[#A84D30] dark:text-coastal-peach hover:underline'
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
        <div className="w-14 h-14 rounded-2xl bg-coastal-sky/30 dark:bg-coastal-blue/15 border border-coastal-sky dark:border-coastal-blue/35 text-coastal-blue dark:text-coastal-sky flex items-center justify-center mx-auto mb-3 icon-3d">
          <Mail className="w-7 h-7" />
        </div>
        <h3 className="text-lg font-bold text-[#1E293B] dark:text-coastal-cream">Verify Your Email</h3>
        <p className="text-xs text-[#486B8A] dark:text-coastal-sky mt-1 leading-relaxed">
          We sent a 6-digit verification code to:
          <span className="block font-semibold text-[#1E293B] dark:text-coastal-cream text-sm mt-0.5">{email}</span>
        </p>
      </div>

      {emailStatus?.needsActivation ? (
        <div className="p-3.5 rounded-2xl bg-coastal-peach/25 border border-coastal-peach text-center space-y-2">
          <div className="flex items-center justify-center gap-1.5 text-xs font-semibold text-[#7A321A] dark:text-coastal-peach">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>1-Time Email Relay Activation Needed</span>
          </div>
          <p className="text-[11px] text-[#1E293B]/85 dark:text-coastal-cream/90 leading-snug">
            Check Gmail Inbox or Spam for <strong>FormSubmit</strong> activation, or tap <strong>Show Verification Code</strong> below.
          </p>
          <div className="pt-1">
            <button
              type="button"
              onClick={() => openEmailInbox(email)}
              className="btn-secondary text-xs py-1.5 px-3 inline-flex items-center gap-1.5"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Open Email Inbox</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="p-3.5 rounded-2xl bg-coastal-sky/20 dark:bg-coastal-blue/10 border border-coastal-sky dark:border-coastal-blue/30 text-center space-y-2">
          <div className="flex items-center justify-center gap-1.5 text-xs font-semibold text-[#225073] dark:text-coastal-sky">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
            <span>Code dispatched to your email!</span>
          </div>
          <div className="pt-1">
            <button
              type="button"
              onClick={() => openEmailInbox(email)}
              className="btn-secondary text-xs py-1.5 px-3 inline-flex items-center gap-1.5"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Open Email Inbox</span>
            </button>
          </div>
        </div>
      )}

      {error && (
        <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/35 text-red-700 dark:text-red-300 text-xs flex items-center gap-2">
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
                className="w-11 h-12 sm:w-12 sm:h-14 text-center text-xl font-bold bg-[#FAF7EE] dark:bg-[#1A1726] border border-[#D7CEBA] dark:border-[#3A3650] rounded-xl text-[#1E293B] dark:text-coastal-cream focus:outline-none focus:border-coastal-blue focus:ring-1 focus:ring-coastal-blue font-mono"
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

      <div className="flex items-center justify-between text-xs pt-2 border-t border-[#E6DFCF] dark:border-[#3A3650]">
        <button
          type="button"
          onClick={onBack}
          className="text-[#486B8A] dark:text-coastal-sky hover:underline flex items-center gap-1.5"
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
              ? 'text-slate-400 cursor-not-allowed'
              : 'text-[#A84D30] dark:text-coastal-peach hover:underline'
          }`}
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>{countdown > 0 ? `Resend in ${countdown}s` : 'Resend Code'}</span>
        </button>
      </div>

      {!hideFallbackCode ? (
        <div className="text-center pt-1">
          {!showOfflineHelp ? (
            <button
              type="button"
              onClick={() => setShowOfflineHelp(true)}
              className="text-xs text-[#486B8A] dark:text-coastal-sky underline transition-colors font-medium"
            >
              Didn&apos;t receive the email? Show Verification Code
            </button>
          ) : (
            <div className="p-2.5 rounded-xl bg-[#FAF7EE] dark:bg-[#1A1726] border border-[#D7CEBA] dark:border-[#3A3650] text-xs text-[#1E293B] dark:text-coastal-cream flex items-center justify-between gap-2">
              <span>Verification Code:</span>
              <span className="font-mono font-bold text-[#8A3B22] dark:text-coastal-peach bg-coastal-peach/25 px-2.5 py-0.5 rounded border border-coastal-peach tracking-wider">
                {expectedCode}
              </span>
            </div>
          )}
        </div>
      ) : (
        <p className="text-[11px] text-center text-[#486B8A] dark:text-coastal-sky pt-1">
          Security lock active: this 6-digit verification code was emailed directly to <span className="font-semibold">{email}</span>.
        </p>
      )}
    </div>
  )
}

export default VerifyCodeForm
