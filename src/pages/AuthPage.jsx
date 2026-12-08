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
    emailStatus: pendingRegistration?.emailStatus || null,
  }))
  const [showCloudSetup, setShowCloudSetup] = useState(false)
  const [cloudInput, setCloudInput] = useState('')

  useEffect(() => {
    if (pendingRegistration) {
      setMode('verify')
      setVerifyState({
        email: pendingRegistration.email,
        code: pendingRegistration.code,
        emailStatus: pendingRegistration.emailStatus || null,
      })
    }
  }, [pendingRegistration])

  if (loading) return null
  if (user && user.isVerified !== false) return <Navigate to="/" replace />

  const handleCodeSent = ({ email, code, emailStatus }) => {
    setVerifyState({ email, code, emailStatus: emailStatus || null })
    setMode('verify')
  }

  const handleVerifySuccess = async () => {
    toast.success('Email verified successfully! Welcome to FuelPulse.')
  }

  const handleResend = async () => {
    const res = await resendRegistrationCode()
    if (res?.code) {
      setVerifyState((prev) => ({
        ...prev,
        code: res.code,
        emailStatus: res.emailStatus || null,
      }))
      if (res.emailStatus?.sentViaApi) {
        toast.success('New verification code sent to your mail!')
      } else {
        toast('New verification code ready! Check Inbox/Spam or tap Show Code below.', { icon: '✉️' })
      }
    }
  }

  const handleBackFromVerify = () => {
    cancelRegistration()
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
    <div className="min-h-screen bg-storm-950 flex flex-col justify-center py-10 sm:px-6 lg:px-8 relative overflow-hidden">
      {/* Background glow effects */}
      <div className="absolute top-1/4 -left-32 w-96 h-96 bg-electric-500/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-1/4 -right-32 w-96 h-96 bg-electric-400/10 rounded-full blur-3xl pointer-events-none" />

      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center z-10 px-4">
        <div className="inline-flex items-center justify-center p-3 rounded-2xl bg-storm-900 border border-storm-700/80 shadow-xl shadow-storm-950/40 mb-4">
          <img src={logoIcon} alt="FuelPulse" className="w-14 h-14 object-contain" />
        </div>
        <h1 className="text-3xl font-black text-white tracking-tight">FuelPulse</h1>
        <p className="text-sm text-electric-400 mt-1 font-semibold">Smart Fuel. Smarter Journeys.</p>

        {/* Cloud Sync Status Pill */}
        <div className="mt-3 flex justify-center">
          {isFirebaseConfigured ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[11px] font-semibold">
              <Cloud className="w-3.5 h-3.5 text-emerald-400" />
              <span>Cloud Sync Active ({cloudProject?.projectId})</span>
            </span>
          ) : (
            <button
              type="button"
              onClick={() => setShowCloudSetup((s) => !s)}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300 hover:bg-amber-500/25 text-[11px] font-semibold transition-colors"
            >
              <CloudOff className="w-3.5 h-3.5 text-amber-400" />
              <span>Local Device Mode · Connect Cloud Sync</span>
              {showCloudSetup ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            </button>
          )}
        </div>

        {/* Optional Quick Cloud Connect Panel */}
        {!isFirebaseConfigured && showCloudSetup && (
          <form
            onSubmit={handleConnectCloud}
            className="mt-3 p-3.5 rounded-2xl bg-storm-900/95 border border-storm-700 text-left space-y-2.5 shadow-xl"
          >
            <div className="text-xs font-bold text-white flex items-center gap-1.5">
              <Cloud className="w-4 h-4 text-electric-400" />
              <span>Connect Firebase Cloud Storage</span>
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              Paste your Firebase Web App <code className="text-electric-300">firebaseConfig</code> snippet or JSON below so your vehicles & fuel entries sync across every phone and PC.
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
                className="text-xs text-slate-400 hover:text-white px-2.5 py-1"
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

      <div className="mt-6 sm:mx-auto sm:w-full sm:max-w-md z-10 px-4">
        <div className="card shadow-2xl border-storm-700/80 bg-storm-900/95 backdrop-blur-xl">
          <div className="mb-6 border-b border-storm-800 pb-4">
            <h2 className="text-xl font-bold text-white">
              {mode === 'login' && 'Sign in to FuelPulse'}
              {mode === 'register' && 'Create your account'}
              {mode === 'verify' && 'Email Verification'}
              {mode === 'forgot' && 'Reset Password'}
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              {mode === 'login' && 'Track vehicle mileage, expenses & maintenance'}
              {mode === 'register' && 'Start tracking your vehicles and fuel efficiency'}
              {mode === 'verify' && 'Complete 6-digit email verification to open FuelPulse'}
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
              expectedCode={verifyState.code}
              emailStatus={verifyState.emailStatus}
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
        <div className="mt-8 grid grid-cols-2 gap-3 text-left">
          <div className="p-3 rounded-xl bg-storm-900/60 border border-storm-800/80 flex items-center gap-2.5">
            <Zap className="w-4 h-4 text-electric-400 flex-shrink-0" />
            <span className="text-xs text-slate-300 font-medium">Full-to-Full Mileage</span>
          </div>
          <div className="p-3 rounded-xl bg-storm-900/60 border border-storm-800/80 flex items-center gap-2.5">
            <BarChart2 className="w-4 h-4 text-electric-300 flex-shrink-0" />
            <span className="text-xs text-slate-300 font-medium">8 Recharts Analytics</span>
          </div>
          <div className="p-3 rounded-xl bg-storm-900/60 border border-storm-800/80 flex items-center gap-2.5">
            <ShieldCheck className="w-4 h-4 text-amber-400 flex-shrink-0" />
            <span className="text-xs text-slate-300 font-medium">Bank-Grade PDF Reports</span>
          </div>
          <div className="p-3 rounded-xl bg-storm-900/60 border border-storm-800/80 flex items-center gap-2.5">
            <Bell className="w-4 h-4 text-electric-200 flex-shrink-0" />
            <span className="text-xs text-slate-300 font-medium">Service Reminders</span>
          </div>
        </div>
      </div>
    </div>
  )
}

export default AuthPage
