import { useState } from 'react'
import { Download, X, Sparkles } from 'lucide-react'
import usePWAInstall from '../../hooks/usePWAInstall'
import logoSvg from '../../assets/logo.svg'

const InstallPrompt = () => {
  const { isInstallable, isInstalled, install } = usePWAInstall()
  const [dismissed, setDismissed] = useState(false)

  const isIOS = typeof navigator !== 'undefined' && /iphone|ipad|ipod/i.test(navigator.userAgent)

  if (isInstalled || dismissed || (!isInstallable && !isIOS)) return null

  return (
    <div className="fixed bottom-20 lg:bottom-6 right-4 left-4 lg:left-auto lg:right-6 lg:max-w-md z-50">
      <div className="p-4 bg-[#FFFDF8] dark:bg-[#272436] border border-[#DFD7C4] dark:border-[#3A3650] rounded-2xl shadow-[0_5px_0_#DDD4C1,0_14px_26px_-10px_rgba(72,107,138,0.2)] dark:shadow-[0_5px_0_#12101B] flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-coastal-blue/15 border border-coastal-blue/30 flex items-center justify-center flex-shrink-0">
            <img src={logoSvg} alt="FuelPulse" className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-sm font-bold text-[#162636] dark:text-coastal-cream">Install FuelPulse App</span>
              <Sparkles className="w-3.5 h-3.5 text-coastal-peach" />
            </div>
            <p className="text-xs text-storm-600 dark:text-coastal-sky">
              {isInstallable
                ? 'Install on your home screen for quick offline access.'
                : 'Tap Share & "Add to Home Screen" to install.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-shrink-0">
          {isInstallable && (
            <button
              onClick={install}
              className="px-3 py-1.5 bg-coastal-blue hover:bg-electric-600 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 transition-colors active:scale-95"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Install</span>
            </button>
          )}
          <button
            onClick={() => setDismissed(true)}
            className="p-1.5 rounded-lg text-storm-600 dark:text-coastal-sky hover:bg-coastal-sky/20 dark:hover:bg-storm-800 transition-colors"
            title="Dismiss"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  )
}

export default InstallPrompt
