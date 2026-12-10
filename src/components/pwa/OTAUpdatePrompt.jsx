import { useState, useEffect, useRef } from 'react'
import { RefreshCw, Sparkles, X } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { recordOtaUpdateEvent } from '../../lib/firestore'
import toast from 'react-hot-toast'

const APP_VERSION = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : 'latest'

const OTAUpdatePrompt = () => {
  const { user } = useAuth()
  const [needRefresh, setNeedRefresh] = useState(false)
  const waitingWorkerRef = useRef(null)
  const detectedAtRef = useRef(Date.now())

  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return

    let refreshing = false
    const onControllerChange = () => {
      if (!refreshing) {
        refreshing = true
        window.location.reload()
      }
    }
    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange)

    let intervalId = null
    let regRef = null

    const triggerCheck = () => {
      if (regRef) {
        regRef.update().catch(() => {})
      }
    }

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        triggerCheck()
      }
    }

    navigator.serviceWorker.getRegistration().then((reg) => {
      if (!reg) return
      regRef = reg

      if (reg.waiting && navigator.serviceWorker.controller) {
        waitingWorkerRef.current = reg.waiting
        detectedAtRef.current = Date.now()
        setNeedRefresh(true)
      }

      reg.addEventListener('updatefound', () => {
        const newWorker = reg.installing
        if (!newWorker) return
        detectedAtRef.current = Date.now()
        newWorker.addEventListener('statechange', () => {
          if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
            waitingWorkerRef.current = newWorker
            setNeedRefresh(true)
            toast('New FuelPulse update ready! Tap Update Now.', {
              icon: '🚀',
              duration: 7000,
            })
          }
        })
      })

      // Check immediately on mount, resume, and reconnect
      triggerCheck()
      document.addEventListener('visibilitychange', onVisibilityChange)
      window.addEventListener('online', triggerCheck)
      intervalId = setInterval(triggerCheck, 10 * 60 * 1000)
    })

    return () => {
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      window.removeEventListener('online', triggerCheck)
      if (intervalId) clearInterval(intervalId)
    }
  }, [])

  const handleApplyUpdate = () => {
    const durationMs = Math.max(100, Date.now() - detectedAtRef.current)
    const fromVersion = localStorage.getItem('fuelpulse_installed_version') || 'prev'
    recordOtaUpdateEvent({
      userId: user?.uid || null,
      userEmail: user?.email || '',
      displayName: user?.displayName || '',
      fromVersion,
      toVersion: APP_VERSION,
      trigger: 'ota-prompt',
      durationMs,
    })
    localStorage.setItem('fuelpulse_installed_version', APP_VERSION)
    if (waitingWorkerRef.current) {
      waitingWorkerRef.current.postMessage({ type: 'SKIP_WAITING' })
    }
    setTimeout(() => window.location.reload(), 200)
  }

  if (!needRefresh) return null

  return (
    <div className="fixed top-4 right-4 left-4 sm:left-auto sm:right-6 sm:max-w-md z-50">
      <div className="p-3.5 bg-[#221F30] border border-coastal-blue/60 rounded-2xl shadow-xl flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-coastal-blue/20 border border-coastal-blue/30 flex items-center justify-center flex-shrink-0">
            <Sparkles className="w-5 h-5 text-coastal-peach" />
          </div>
          <div>
            <div className="text-xs font-bold text-coastal-cream">OTA Update Ready!</div>
            <p className="text-[11px] text-coastal-sky">
              A newer version of FuelPulse is downloaded.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-shrink-0">
          <button
            onClick={handleApplyUpdate}
            className="px-3 py-1.5 bg-coastal-blue hover:bg-electric-600 text-white text-xs font-bold rounded-xl flex items-center gap-1 transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Update Now</span>
          </button>
          <button
            onClick={() => setNeedRefresh(false)}
            className="p-1 rounded-lg text-coastal-sky hover:text-coastal-cream"
            title="Dismiss"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  )
}

export default OTAUpdatePrompt
