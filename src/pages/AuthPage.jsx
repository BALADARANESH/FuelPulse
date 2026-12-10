import { useState, useEffect } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useTheme } from '../context/ThemeContext'
import { isAdminUser } from '../lib/firestore'
import LoginForm from '../components/auth/LoginForm'
import RegisterForm from '../components/auth/RegisterForm'
import VerifyCodeForm from '../components/auth/VerifyCodeForm'
import ForgotPassword from '../components/auth/ForgotPassword'
import { ThreeDCrest } from '../components/ui/ThreeDHeroBanner'
import {
  ShieldCheck, Zap, BarChart2, Bell, Cloud, CloudOff, ChevronDown, ChevronUp, Sun, Moon
} from 'lucide-react'
import toast from 'react-hot-toast'

const AuthPage = () => {
  const {
    user,
    loading,
    pendingRegistration,
    verifyRegistrationCode,
    checkCloudEmailVerified,
    resendRegistrationCode,
    cancelRegistration,
    isFirebaseConfigured,
    cloudProject,
    connectCloudSync,
  } = useAuth()
  const { isDark, toggleTheme } = useTheme()

  const [mode, setMode] = useState(() => (pendingRegistration ? 'verify' : 'login'))
  const [verifyState, setVerifyState] = useState(() => ({
    email: pendingRegistration?.email || '',
    code: pendingRegistration?.code || '',
    verifyMode: pendingRegistration?.mode || 'otp',
    emailStatus: pendingRegistration?.emailStatus || null,
  }))
  const [showCloudSetup, setShowCloudSetup] = useState(false)
  const [cloudInput, setCloudInput] = useState('')

  useEffect(() => {
    if (pendingRegistration) {
      setMode('verify')
      setVerifyState({
        email: pendingRegistration.email,
        code: pendingRegistration.code || '',
        verifyMode: pendingRegistration.mode || 'otp',
        emailStatus: pendingRegistration.emailStatus || null,
      })
    }
  }, [pendingRegistration])

  if (loading) return null
  if (user && user.isVerified !== false) {
    return <Navigate to={isAdminUser(user) ? '/database' : '/'} replace />
  }

  const handleCodeSent = (res) => {
    setVerifyState({
      email: res.email,
      code: res.code || '',
      verifyMode: res.mode || 'otp',
      emailStatus: res.emailStatus || null,
    })
    setMode('verify')
  }

  const handleVerifySuccess = async () => {
    toast.success('Email verified successfully! Welcome to FuelPulse.')
  }

  const handleCheckCloudVerified = async (silent = false) => {
    const ok = await checkCloudEmailVerified()
    if (ok) {
      toast.success('Email verified via Firebase! Welcome to FuelPulse.')
    } else if (!silent) {
      toast('Email not verified yet — please click the link in your inbox.', { icon: '✉️' })
    }
    return ok
  }

  const handleResend = async () => {
    const res = await resendRegistrationCode()
    if (res?.mode === 'firebase-link') {
      toast.success('Verification email resent! Check your Inbox or Spam.')
    } else if (res?.code) {
      setVerifyState((prev) => ({
        ...prev,
        code: res.code,
        emailStatus: res.emailStatus || null,
      }))
      if (res.emailStatus?.sentViaApi) {
        toast.success('New verification code sent to your mail!')
      } else {
        toast('New verification code ready!', { icon: '✉️' })
      }
    }
  }

  const handleBackFromVerify = async () => {
    const isAdminChallenge = Boolean(pendingRegistration?.isAdminOtp)
    await cancelRegistration()
    setMode(isAdminChallenge ? 'login' : 'register')
  }

  const handleConnectCloud = async (e) => {
    e.preventDefault()
    try {
      const cfg = await connectCloudSync(cloudInput)
      setCloudInput('')
      setShowCloudSetup(false)
      toast.success(`Cloud Sync connected to ${cfg.projectId}! Sign in or register to sync across devices.`)
    } catch (err) {
      toast.error(err.message || 'Invalid Firebase configuration.')
    }
  }

  return (
    <div className="min-h-screen pastel-canvas text-[#1E293B] dark:text-coastal-cream flex flex-col justify-center py-10 sm:px-6 lg:px-8 relative overflow-hidden">
      {/* Subtle 3D Floating Pastel Spheres (pure CSS radial lighting, zero GPU blur) */}
      <div
        aria-hidden="true"
        className="pointer-events-none hidden md:block absolute top-14 left-12 w-24 h-24 rounded-full animate-float-3d opacity-85 dark:opacity-35"
        style={{
          background: 'radial-gradient(circle at 30% 30%, #FFFDF8 0%, #F4BAA3 65%, #D9957B 100%)',
          boxShadow: '0 18px 30px -10px rgba(217, 149, 123, 0.45)',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none hidden md:block absolute bottom-16 right-14 w-28 h-28 rounded-full animate-float-3d opacity-85 dark:opacity-30"
        style={{
          animationDelay: '1.5s',
          background: 'radial-gradient(circle at 30% 30%, #FFFDF8 0%, #A6C8E2 65%, #619DC6 100%)',
          boxShadow: '0 18px 30px -10px rgba(97, 157, 198, 0.4)',
        }}
      />

      {/* Top-right Theme Toggle */}
      <div className="fixed top-4 right-4 z-20">
        <button
          onClick={toggleTheme}
          className="p-2.5 rounded-xl border border-[#DFD7C4] dark:border-[#3A3650] bg-[#FFFDF8] dark:bg-[#272436] shadow-[0_3px_0_#DDD4C1] dark:shadow-[0_3px_0_#12101B] text-[#486B8A] dark:text-coastal-peach active:translate-y-[1px] transition-all"
          title={isDark ? 'Switch to Pastel Light Mode' : 'Switch to Twilight Dark Mode'}
          aria-label="Toggle theme"
        >
          {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4 text-coastal-blue" />}
        </button>
      </div>

      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center px-4 relative z-10">
        <div className="mb-4 flex justify-center">
          <ThreeDCrest />
        </div>
        <h1 className="text-3xl font-black text-[#1E293B] dark:text-coastal-cream tracking-tight">FuelPulse</h1>
        <p className="text-sm text-[#486B8A] dark:text-coastal-sky mt-1 font-semibold">Smart Fuel. Smarter Journeys.</p>

        {/* Cloud Sync Status Pill */}
        <div className="mt-3 flex justify-center">
          {isFirebaseConfigured ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFFDF8] dark:bg-[#272436] border border-[#A6C8E2] dark:border-coastal-blue/40 text-[#225073] dark:text-coastal-sky text-[11px] font-semibold shadow-[0_2px_0_#C9DCEB] dark:shadow-none">
              <Cloud className="w-3.5 h-3.5 text-[#E07F5B] dark:text-coastal-peach" />
              <span>Cloud Sync Active ({cloudProject?.projectId})</span>
            </span>
          ) : (
            <button
              type="button"
              onClick={() => setShowCloudSetup((s) => !s)}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-coastal-peach/35 border border-coastal-peach text-[#7A321A] dark:text-coastal-peach hover:bg-coastal-peach/50 text-[11px] font-semibold transition-colors"
            >
              <CloudOff className="w-3.5 h-3.5" />
              <span>Local Device Mode · Connect Cloud Sync</span>
              {showCloudSetup ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            </button>
          )}
        </div>

        {/* Optional Quick Cloud Connect Panel */}
        {!isFirebaseConfigured && showCloudSetup && (
          <form
            onSubmit={handleConnectCloud}
            className="mt-3 card text-left space-y-2.5"
          >
            <div className="text-xs font-bold text-[#1E293B] dark:text-coastal-cream flex items-center gap-1.5">
              <Cloud className="w-4 h-4 text-coastal-blue" />
              <span>Connect Firebase Cloud Storage</span>
            </div>
            <p className="text-[11px] text-[#486B8A] dark:text-coastal-sky leading-relaxed">
              Paste your Firebase Web App <code className="text-[#A84D30] dark:text-coastal-peach font-semibold">firebaseConfig</code> snippet or JSON below to sync across all devices.
            </p>
            <textarea
              rows={3}
              required
              value={cloudInput}
              onChange={(e) => setCloudInput(e.target.value)}
              placeholder={'{\n  apiKey: "AIza...",\n  authDomain: "...",\n  projectId: "..."\n}'}
              className="input-field text-[11px] font-mono"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCloudSetup(false)}
                className="btn-ghost text-xs py-1 px-2.5"
              >
                Cancel
              </button>
              <button type="submit" className="btn-primary text-xs py-1.5 px-3">
                Connect Cloud
              </button>
            </div>
          </form>
        )}
      </div>

      <div className="mt-6 sm:mx-auto sm:w-full sm:max-w-md px-4 relative z-10">
        <div className="card p-6">
          <div className="mb-6 border-b border-[#E6DFCF] dark:border-[#3A3650] pb-4">
            <h2 className="text-xl font-bold text-[#1E293B] dark:text-coastal-cream">
              {mode === 'login' && 'Sign in to FuelPulse'}
              {mode === 'register' && 'Create your account'}
              {mode === 'verify' && 'Email Verification'}
              {mode === 'forgot' && 'Reset Password'}
            </h2>
            <p className="text-xs text-[#486B8A] dark:text-coastal-sky mt-1">
              {mode === 'login' && 'Track vehicle mileage, expenses & maintenance'}
              {mode === 'register' && 'Start tracking your vehicles and fuel efficiency'}
              {mode === 'verify' && 'Verify your email inbox before opening FuelPulse'}
              {mode === 'forgot' && 'Get back into your FuelPulse account'}
            </p>
          </div>

          {mode === 'login' && (
            <LoginForm
              onSwitchToRegister={() => setMode('register')}
              onSwitchToForgotPassword={() => setMode('forgot')}
            />
          )}

          {mode === 'register' && (
            <RegisterForm
              onSwitchToLogin={() => setMode('login')}
              onCodeSent={handleCodeSent}
            />
          )}

          {mode === 'verify' && (
            <VerifyCodeForm
              email={verifyState.email}
              mode={verifyState.verifyMode}
              expectedCode={verifyState.code}
              emailStatus={verifyState.emailStatus}
              hideFallbackCode={Boolean(pendingRegistration?.isAdminOtp)}
              onCheckCloudVerified={handleCheckCloudVerified}
              onVerifySuccess={async (enteredCode) => {
                await verifyRegistrationCode(enteredCode || verifyState.code)
                await handleVerifySuccess()
              }}
              onResendCode={handleResend}
              onBack={handleBackFromVerify}
            />
          )}

          {mode === 'forgot' && (
            <ForgotPassword onBackToLogin={() => setMode('login')} />
          )}
        </div>

        {/* 3D Feature Highlights */}
        <div className="mt-6 grid grid-cols-2 gap-3 text-left">
          <div className="p-3 rounded-xl bg-[#FFFDF8] dark:bg-[#272436] border border-[#DFD7C4] dark:border-[#3A3650] shadow-[0_3px_0_#DDD4C1] dark:shadow-[0_3px_0_#12101B] flex items-center gap-2.5">
            <Zap className="w-4 h-4 text-[#E07F5B] dark:text-coastal-peach flex-shrink-0" />
            <span className="text-xs text-[#1E293B] dark:text-coastal-cream font-semibold">Full-to-Full Mileage</span>
          </div>
          <div className="p-3 rounded-xl bg-[#FFFDF8] dark:bg-[#272436] border border-[#DFD7C4] dark:border-[#3A3650] shadow-[0_3px_0_#DDD4C1] dark:shadow-[0_3px_0_#12101B] flex items-center gap-2.5">
            <BarChart2 className="w-4 h-4 text-coastal-blue dark:text-coastal-sky flex-shrink-0" />
            <span className="text-xs text-[#1E293B] dark:text-coastal-cream font-semibold">8 Analytics Charts</span>
          </div>
          <div className="p-3 rounded-xl bg-[#FFFDF8] dark:bg-[#272436] border border-[#DFD7C4] dark:border-[#3A3650] shadow-[0_3px_0_#DDD4C1] dark:shadow-[0_3px_0_#12101B] flex items-center gap-2.5">
            <ShieldCheck className="w-4 h-4 text-coastal-blue dark:text-coastal-sky flex-shrink-0" />
            <span className="text-xs text-[#1E293B] dark:text-coastal-cream font-semibold">Bank-Grade PDFs</span>
          </div>
          <div className="p-3 rounded-xl bg-[#FFFDF8] dark:bg-[#272436] border border-[#DFD7C4] dark:border-[#3A3650] shadow-[0_3px_0_#DDD4C1] dark:shadow-[0_3px_0_#12101B] flex items-center gap-2.5">
            <Bell className="w-4 h-4 text-[#E07F5B] dark:text-coastal-peach flex-shrink-0" />
            <span className="text-xs text-[#1E293B] dark:text-coastal-cream font-semibold">Service Reminders</span>
          </div>
        </div>
      </div>
    </div>
  )
}

export default AuthPage
