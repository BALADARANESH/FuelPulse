import { useState, useEffect } from 'react'
import { RefreshCw, Sparkles, X, CheckCircle2 } from 'lucide-react'
import toast from 'react-hot-toast'

const OTAUpdatePrompt = () => {
  const [needRefresh, setNeedRefresh] = useState(false)

  useEffect(() => {
    // Only in browser environment with Service Worker support
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return

    let refreshing = false
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!refreshing) {
        refreshing = true
        window.location.reload()
      }
    })

    // Listen for Service Worker updates
    navigator.serviceWorker.getRegistration().then((reg) => {
      if (!reg) return

      reg.addEventListener('updatefound', () => {
        const newWorker = reg.installing
        if (!newWorker) return
        newWorker.addEventListener('statechange', () => {
          if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
            setNeedRefresh(true)
            toast('🚀 New FuelPulse update downloaded Over-The-Air! Click to apply.', {
              duration: 8000,
            })
          }
        })
      })

      // Periodically check for updates (every 30 minutes)
      const interval = setInterval(() => {
        reg.update().catch(() => {})
      }, 30 * 60 * 1000)

      return () => clearInterval(interval)
    })
  }, [])

  const handleApplyUpdate = () => {
    window.location.reload()
  }

  if (!needRefresh) return null

  return (
    <div className="fixed top-4 right-4 left-4 sm:left-auto sm:right-6 sm:max-w-md z-50 animate-in slide-in-from-top-4 duration-300">
      <div className="p-3.5 bg-storm-900 border border-electric-400/50 rounded-2xl shadow-2xl shadow-storm-950/80 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-electric-500/20 border border-electric-500/30 flex items-center justify-center flex-shrink-0 text-electric-400">
            <Sparkles className="w-5 h-5 text-amber-400 animate-pulse" />
          </div>
          <div>
            <div className="text-xs font-bold text-white flex items-center gap-1.5">
              <span>OTA Update Ready!</span>
            </div>
            <p className="text-[11px] text-slate-300">
              A newer version of FuelPulse was downloaded Over-The-Air.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-shrink-0">
          <button
            onClick={handleApplyUpdate}
            className="px-3 py-1.5 bg-electric-600 hover:bg-electric-500 text-white text-xs font-bold rounded-xl flex items-center gap-1 shadow-md shadow-electric-600/30 transition-all active:scale-95"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Update Now</span>
          </button>
          <button
            onClick={() => setNeedRefresh(false)}
            className="p-1 rounded-lg text-slate-400 hover:text-white"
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
