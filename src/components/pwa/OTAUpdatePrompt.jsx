import { useState, useEffect, useRef } from 'react'
import { RefreshCw, Sparkles, X } from 'lucide-react'
import toast from 'react-hot-toast'

const OTAUpdatePrompt = () => {
  const [needRefresh, setNeedRefresh] = useState(false)
  const waitingWorkerRef = useRef(null)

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
    let startupTimeoutId = null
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
        setNeedRefresh(true)
      }

      reg.addEventListener('updatefound', () => {
        const newWorker = reg.installing
        if (!newWorker) return
        newWorker.addEventListener('statechange', () => {
          if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
            waitingWorkerRef.current = newWorker
            setNeedRefresh(true)
            toast('New FuelPulse update downloaded Over-The-Air! Tap Update Now.', {
              icon: '🚀',
              duration: 8000,
            })
          }
        })
      })

      // Defer initial SW update check so startup stays zero-lag
      startupTimeoutId = setTimeout(triggerCheck, 4000)
      document.addEventListener('visibilitychange', onVisibilityChange)
      window.addEventListener('online', triggerCheck)
      intervalId = setInterval(triggerCheck, 15 * 60 * 1000)
    })

    return () => {
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      window.removeEventListener('online', triggerCheck)
      if (startupTimeoutId) clearTimeout(startupTimeoutId)
      if (intervalId) clearInterval(intervalId)
    }
  }, [])

  const handleApplyUpdate = () => {
    if (waitingWorkerRef.current) {
      waitingWorkerRef.current.postMessage({ type: 'SKIP_WAITING' })
    }
    setTimeout(() => window.location.reload(), 300)
  }

  if (!needRefresh) return null

  return (
    <div className="fixed top-4 right-4 left-4 sm:left-auto sm:right-6 sm:max-w-md z-50">
      <div className="p-3.5 bg-storm-900 border border-coastal-blue/60 rounded-2xl shadow-xl flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-coastal-blue/20 border border-coastal-blue/30 flex items-center justify-center flex-shrink-0">
            <Sparkles className="w-5 h-5 text-coastal-peach" />
          </div>
          <div>
            <div className="text-xs font-bold text-coastal-cream">OTA Update Ready!</div>
            <p className="text-[11px] text-coastal-sky">
              A newer version of FuelPulse was downloaded Over-The-Air.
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
