import { useState, useEffect } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import LoginForm from '../components/auth/LoginForm'
import RegisterForm from '../components/auth/RegisterForm'
import VerifyCodeForm from '../components/auth/VerifyCodeForm'
import ForgotPassword from '../components/auth/ForgotPassword'
import logoIcon from '../assets/logo-icon.svg'
import { ShieldCheck, Zap, BarChart2, Bell, Cloud, CloudOff, ChevronDown, ChevronUp } from 'lucide-react'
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
  if (user && user.isVerified !== false) return <Navigate to="/" replace />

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
    await cancelRegistration()
    setMode('register')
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
    <div className="min-h-screen bg-[#0F1A24] text-[#F4F0E2] flex flex-col justify-center py-10 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center px-4">
        <div className="inline-flex items-center justify-center p-3 rounded-2xl bg-[#152432] border border-[#2A4359] shadow-lg mb-4">
          <img src={logoIcon} alt="FuelPulse" className="w-14 h-14 object-contain" />
        </div>
        <h1 className="text-3xl font-black text-[#F4F0E2] tracking-tight">FuelPulse</h1>
        <p className="text-sm text-[#A6C8E2] mt-1 font-semibold">Smart Fuel. Smarter Journeys.</p>

        {/* Cloud Sync Status Pill */}
        <div className="mt-3 flex justify-center">
          {isFirebaseConfigured ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#619DC6]/15 border border-[#619DC6]/40 text-[#A6C8E2] text-[11px] font-semibold">
              <Cloud className="w-3.5 h-3.5 text-[#F4BAA3]" />
              <span>Cloud Sync Active ({cloudProject?.projectId})</span>
            </span>
          ) : (
            <button
              type="button"
              onClick={() => setShowCloudSetup((s) => !s)}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F4BAA3]/15 border border-[#F4BAA3]/40 text-[#F4BAA3] hover:bg-[#F4BAA3]/25 text-[11px] font-semibold transition-colors"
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
            className="mt-3 p-3.5 rounded-2xl bg-[#152432] border border-[#2A4359] text-left space-y-2.5 shadow-lg"
          >
            <div className="text-xs font-bold text-[#F4F0E2] flex items-center gap-1.5">
              <Cloud className="w-4 h-4 text-[#619DC6]" />
              <span>Connect Firebase Cloud Storage</span>
            </div>
            <p className="text-[11px] text-[#A6C8E2] leading-relaxed">
              Paste your Firebase Web App <code className="text-[#F4BAA3]">firebaseConfig</code> snippet or JSON below to sync vehicles &amp; fuel entries across all devices.
            </p>
            <textarea
              rows={3}
              required
              value={cloudInput}
              onChange={(e) => setCloudInput(e.target.value)}
              placeholder={'{\n  apiKey: "AIza...",\n  authDomain: "...",\n  projectId: "..."\n}'}
              className="w-full px-3 py-2 rounded-xl text-[11px] font-mono bg-[#0F1A24] border border-[#2A4359] text-[#F4F0E2] focus:outline-none focus:border-[#619DC6]"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCloudSetup(false)}
                className="text-xs text-[#A6C8E2] hover:text-[#F4F0E2] px-2.5 py-1"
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

      <div className="mt-6 sm:mx-auto sm:w-full sm:max-w-md px-4">
        <div className="rounded-2xl p-6 shadow-xl border border-[#2A4359] bg-[#152432]">
          <div className="mb-6 border-b border-[#2A4359] pb-4">
            <h2 className="text-xl font-bold text-[#F4F0E2]">
              {mode === 'login' && 'Sign in to FuelPulse'}
              {mode === 'register' && 'Create your account'}
              {mode === 'verify' && 'Email Verification'}
              {mode === 'forgot' && 'Reset Password'}
            </h2>
            <p className="text-xs text-[#A6C8E2] mt-1">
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

        {/* Feature Highlights */}
        <div className="mt-6 grid grid-cols-2 gap-3 text-left">
          <div className="p-3 rounded-xl bg-[#152432] border border-[#2A4359] flex items-center gap-2.5">
            <Zap className="w-4 h-4 text-[#F4BAA3] flex-shrink-0" />
            <span className="text-xs text-[#F4F0E2] font-medium">Full-to-Full Mileage</span>
          </div>
          <div className="p-3 rounded-xl bg-[#152432] border border-[#2A4359] flex items-center gap-2.5">
            <BarChart2 className="w-4 h-4 text-[#A6C8E2] flex-shrink-0" />
            <span className="text-xs text-[#F4F0E2] font-medium">8 Analytics Charts</span>
          </div>
          <div className="p-3 rounded-xl bg-[#152432] border border-[#2A4359] flex items-center gap-2.5">
            <ShieldCheck className="w-4 h-4 text-[#619DC6] flex-shrink-0" />
            <span className="text-xs text-[#F4F0E2] font-medium">Bank-Grade PDFs</span>
          </div>
          <div className="p-3 rounded-xl bg-[#152432] border border-[#2A4359] flex items-center gap-2.5">
            <Bell className="w-4 h-4 text-[#F4BAA3] flex-shrink-0" />
            <span className="text-xs text-[#F4F0E2] font-medium">Service Reminders</span>
          </div>
        </div>
      </div>
    </div>
  )
}

export default AuthPage
