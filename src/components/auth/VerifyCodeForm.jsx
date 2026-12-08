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
import toast from 'react-hot-toast'

const VerifyCodeForm = ({
  email,
  expectedCode,
  emailStatus = null,
  onVerifySuccess,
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
      const timer = setTimeout(() => setCountdown(c => c - 1), 1000)
      return () => clearTimeout(timer)
    }
  }, [countdown])

  // Focus first input on mount
  useEffect(() => {
    if (inputRefs.current[0]) {
      inputRefs.current[0].focus()
    }
  }, [])

  const handleChange = (index, value) => {
    // Only accept numeric input
    const clean = value.replace(/\D/g, '')
    if (!clean) {
      const nextDigits = [...digits]
      nextDigits[index] = ''
      setDigits(nextDigits)
      return
    }

    // If user pasted multi-digit code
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

    // Single digit
    const nextDigits = [...digits]
    nextDigits[index] = clean[0]
    setDigits(nextDigits)
    setError('')

    // Move to next input if available
    if (index < 5) {
      inputRefs.current[index + 1]?.focus()
    }
  }

  const handleKeyDown = (index, e) => {
    if (e.key === 'Backspace' && !digits[index] && index > 0) {
      inputRefs.current[index - 1]?.focus()
    }
  }

  const handleVerify = async (e) => {
    e?.preventDefault()
    setError('')
    const entered = digits.join('')

    if (entered.length < 6) {
      setError('Please enter the complete 6-digit verification code.')
      return
    }

    setLoading(true)

    // Verify against expected code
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

  const handleResend = () => {
    if (countdown > 0) return
    setDigits(['', '', '', '', '', ''])
    setError('')
    setCountdown(60)
    onResendCode()
    inputRefs.current[0]?.focus()
  }

  return (
    <div className="space-y-5">
      {/* Icon & Heading */}
      <div className="text-center">
        <div className="w-14 h-14 rounded-2xl bg-electric-500/15 border border-electric-500/30 text-electric-400 flex items-center justify-center mx-auto mb-3">
          <Mail className="w-7 h-7" />
        </div>
        <h3 className="text-lg font-bold text-white">Verify Your Email</h3>
        <p className="text-xs text-slate-300 mt-1 leading-relaxed">
          We sent a 6-digit verification code to:
          <span className="block font-semibold text-white text-sm mt-0.5">{email}</span>
        </p>
      </div>

      {/* Dispatched to Email Notice */}
      {emailStatus?.needsActivation ? (
        <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-center space-y-2">
          <div className="flex items-center justify-center gap-1.5 text-xs font-semibold text-amber-300">
            <AlertCircle className="w-4 h-4 text-amber-400 flex-shrink-0" />
            <span>1-Time Email Relay Activation Needed</span>
          </div>
          <p className="text-[11px] text-slate-300 leading-snug">
            Check your Gmail Inbox or Spam for an email from <strong>FormSubmit</strong> and click <strong>Activate Form</strong>, then tap Resend — or tap <strong>Show Code</strong> below to continue right now.
          </p>
          <div className="pt-1">
            <button
              type="button"
              onClick={() => openEmailInbox(email)}
              className="px-3.5 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-300 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Open Email Inbox</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="p-3.5 rounded-2xl bg-electric-500/10 border border-electric-500/30 text-center space-y-2">
          <div className="flex items-center justify-center gap-1.5 text-xs font-semibold text-electric-300">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
            <span>Code dispatched to your email!</span>
          </div>
          <p className="text-[11px] text-slate-300 leading-snug">
            Check your Inbox or Spam folder for the verification mail (or FormSubmit activation if first time).
          </p>
          <div className="pt-1">
            <button
              type="button"
              onClick={() => openEmailInbox(email)}
              className="px-3.5 py-1.5 rounded-xl bg-electric-500/20 hover:bg-electric-500/30 border border-electric-500/40 text-electric-300 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Open Email Inbox</span>
            </button>
          </div>
        </div>
      )}

      {error && (
        <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-red-400 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* 6-box OTP Input */}
      <form onSubmit={handleVerify} className="space-y-4">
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
                className="w-11 h-13 sm:w-12 sm:h-14 text-center text-xl font-bold bg-navy-900 border border-navy-700 rounded-xl text-white focus:outline-none focus:border-electric-500 focus:ring-1 focus:ring-electric-500 transition-all font-mono"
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
              <span>Verify & Access FuelPulse</span>
              <ArrowRight className="w-4 h-4" />
            </>
          )}
        </button>
      </form>

      {/* Resend & Back controls */}
      <div className="flex items-center justify-between text-xs pt-2 border-t border-navy-800">
        <button
          type="button"
          onClick={onBack}
          className="text-slate-400 hover:text-white flex items-center gap-1.5"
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
              : 'text-electric-400 hover:text-electric-300'
          }`}
        >
          <RefreshCw className={`w-3.5 h-3.5 ${countdown > 0 ? '' : 'animate-spin-slow'}`} />
          <span>{countdown > 0 ? `Resend in ${countdown}s` : 'Resend Code'}</span>
        </button>
      </div>

      {/* Instant Fallback Helper */}
      <div className="text-center pt-1">
        {!showOfflineHelp ? (
          <button
            type="button"
            onClick={() => setShowOfflineHelp(true)}
            className="text-xs text-electric-400 hover:text-electric-300 underline transition-colors font-medium"
          >
            Didn&apos;t receive the email? Show Verification Code
          </button>
        ) : (
          <div className="p-2.5 rounded-xl bg-navy-900 border border-navy-700 text-xs text-slate-300 flex items-center justify-between gap-2">
            <span>Verification Code:</span>
            <span className="font-mono font-bold text-amber-400 bg-navy-950 px-2.5 py-0.5 rounded border border-navy-800 tracking-wider">
              {expectedCode}
            </span>
          </div>
        )}
      </div>
    </div>
  )
}

export default VerifyCodeForm
