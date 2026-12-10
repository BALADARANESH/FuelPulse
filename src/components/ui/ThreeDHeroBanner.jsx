import { useRef } from 'react'
import { Gauge, Fuel, Sparkles, ArrowUpRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { formatDistance, formatMileage, formatCurrency } from '../../lib/formatters'

/**
 * Compact 3D Isometric Fuel Crest for Auth / Login Header
 */
export const ThreeDCrest = () => {
  const cardRef = useRef(null)

  const handleMove = (e) => {
    if (typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches) return
    const el = cardRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const x = (e.clientX - rect.left) / rect.width - 0.5
    const y = (e.clientY - rect.top) / rect.height - 0.5
    el.style.transform = `perspective(700px) rotateX(${(-y * 16).toFixed(2)}deg) rotateY(${(x * 16).toFixed(2)}deg) translateZ(8px)`
  }

  const handleLeave = () => {
    if (cardRef.current) {
      cardRef.current.style.transform = 'perspective(700px) rotateX(0deg) rotateY(0deg) translateZ(0px)'
    }
  }

  return (
    <div
      className="inline-block scene-3d"
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
    >
      <div
        ref={cardRef}
        className="card-3d-surface relative w-24 h-24 rounded-3xl bg-gradient-to-br from-[#FFFDF8] via-[#F7DFD2] to-[#DCEBF6] dark:from-[#2E2A3E] dark:via-[#242034] dark:to-[#1E2532] border border-[#DFD7C4] dark:border-[#47415F] flex items-center justify-center shadow-[0_8px_0_#D8CEBA,0_18px_28px_-8px_rgba(97,157,198,0.35)] dark:shadow-[0_8px_0_#12101B,0_18px_28px_-8px_rgba(0,0,0,0.6)]"
      >
        {/* 3D Isometric Fuel Cube & Coral Droplet */}
        <svg viewBox="0 0 80 80" className="w-16 h-16 animate-float-3d" aria-hidden="true">
          <defs>
            <linearGradient id="fp3dLeft" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#619DC6" />
              <stop offset="100%" stopColor="#3B6F94" />
            </linearGradient>
            <linearGradient id="fp3dRight" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#A6C8E2" />
              <stop offset="100%" stopColor="#619DC6" />
            </linearGradient>
            <linearGradient id="fp3dTop" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#F4F0E2" />
              <stop offset="100%" stopColor="#A6C8E2" />
            </linearGradient>
            <linearGradient id="fp3dDrop" x1="0" y1="0" x2="0.4" y2="1">
              <stop offset="0%" stopColor="#FAD5C5" />
              <stop offset="55%" stopColor="#F4BAA3" />
              <stop offset="100%" stopColor="#D67B5A" />
            </linearGradient>
          </defs>
          {/* Ground shadow */}
          <ellipse cx="40" cy="69" rx="22" ry="5" fill="rgba(59,111,148,0.22)" />
          {/* 3D Isometric Pedestal Cube */}
          <polygon points="40,18 64,30 40,42 16,30" fill="url(#fp3dTop)" />
          <polygon points="16,30 40,42 40,64 16,52" fill="url(#fp3dLeft)" />
          <polygon points="64,30 40,42 40,64 64,52" fill="url(#fp3dRight)" />
          {/* Glossy 3D Coral Fuel Drop */}
          <path
            d="M40 12 C40 12 53 27 53 36 C53 43.2 47.2 49 40 49 C32.8 49 27 43.2 27 36 C27 27 40 12 40 12 Z"
            fill="url(#fp3dDrop)"
            stroke="#FFFDF8"
            strokeWidth="1.8"
          />
          {/* Specular Shine */}
          <ellipse cx="35.5" cy="33" rx="2.6" ry="5.5" transform="rotate(-18 35.5 33)" fill="rgba(255,255,255,0.65)" />
        </svg>
      </div>
    </div>
  )
}

/**
 * Interactive 3D Isometric Telemetry Card for Dashboard
 */
const ThreeDHeroBanner = ({ vehicle, metrics, effectiveDistance, fuelRangeEstimate = null }) => {
  const surfaceRef = useRef(null)

  const handleMouseMove = (e) => {
    if (typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches) return
    const el = surfaceRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const x = (e.clientX - rect.left) / rect.width - 0.5
    const y = (e.clientY - rect.top) / rect.height - 0.5
    el.style.transform = `perspective(1100px) rotateX(${(-y * 5).toFixed(2)}deg) rotateY(${(x * 6).toFixed(2)}deg)`
  }

  const handleMouseLeave = () => {
    if (surfaceRef.current) {
      surfaceRef.current.style.transform = 'perspective(1100px) rotateX(0deg) rotateY(0deg)'
    }
  }

  return (
    <div
      className="scene-3d"
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
    >
      <div
        ref={surfaceRef}
        className="card-3d-surface relative overflow-hidden rounded-3xl p-5 lg:p-6 bg-gradient-to-br from-[#FFFDF8] via-[#FAEDE5] to-[#E6F0F8] dark:from-[#2A263B] dark:via-[#242034] dark:to-[#1F2937] border border-[#DFD7C4] dark:border-[#3E3956] shadow-[0_6px_0_#DDD4C1,0_16px_30px_-10px_rgba(97,157,198,0.24)] dark:shadow-[0_6px_0_#12101B,0_16px_30px_-10px_rgba(0,0,0,0.5)]"
      >
        {/* Subtle 3D Decorative Geometric Orbs (pure radial gradient, no blur filter) */}
        <div
          className="pointer-events-none absolute -top-10 -right-10 w-44 h-44 rounded-full opacity-55 dark:opacity-25"
          style={{
            background: 'radial-gradient(circle at 35% 35%, #F4BAA3 0%, rgba(244,186,163,0) 70%)',
          }}
        />
        <div
          className="pointer-events-none absolute -bottom-12 left-1/3 w-48 h-48 rounded-full opacity-45 dark:opacity-20"
          style={{
            background: 'radial-gradient(circle at 40% 40%, #A6C8E2 0%, rgba(166,200,226,0) 70%)',
          }}
        />

        {/* Layered 3D Perspective Stage */}
        <div
          className="relative z-10 flex flex-col lg:flex-row items-center justify-between gap-6"
          style={{ transformStyle: 'preserve-3d' }}
        >
          {/* Left Telemetry Content (floating forward in Z-space) */}
          <div
            className="flex-1 space-y-3 text-center lg:text-left w-full"
            style={{ transform: 'translateZ(18px)' }}
          >
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#F4BAA3]/35 dark:bg-[#F4BAA3]/20 border border-[#F4BAA3] dark:border-[#F4BAA3]/40 text-[#7A321A] dark:text-[#F4BAA3] text-xs font-bold shadow-[0_3px_0_rgba(216,148,122,0.5)]">
              <Sparkles className="w-3.5 h-3.5" />
              <span>
                {vehicle
                  ? `${vehicle.name} · ${(vehicle.regNumber || '').toUpperCase()}`
                  : 'FuelPulse 3D Telemetry'}
              </span>
            </div>

            <h2 className="text-xl sm:text-2xl lg:text-[26px] font-black text-[#1E293B] dark:text-[#F4F0E2] tracking-tight">
              {vehicle
                ? `${vehicle.brand || ''} ${vehicle.model || vehicle.name}`.trim()
                : 'Welcome to Your Smart Garage'}
            </h2>

            {/* 3D Floating Stat Pills */}
            <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-stretch justify-center lg:justify-start gap-2.5 pt-1">
              <div className="px-3 py-2 rounded-2xl bg-[#FFFDF8] dark:bg-[#1B1826] border border-[#DFD7C4] dark:border-[#3A3650] shadow-[0_4px_0_#DFD6C2] dark:shadow-[0_4px_0_#110F18] flex items-center gap-2 transition-transform hover:-translate-y-0.5">
                <Gauge className="w-4 h-4 text-[#619DC6] flex-shrink-0" />
                <div className="text-left min-w-0">
                  <span className="block text-[10px] uppercase font-bold text-[#486B8A] dark:text-[#A6C8E2]">
                    Odometer
                  </span>
                  <span className="font-mono font-black text-xs text-[#1E293B] dark:text-[#F4F0E2] truncate block">
                    {formatDistance(vehicle?.currentOdometer || 0)}
                  </span>
                </div>
              </div>

              <div className="px-3 py-2 rounded-2xl bg-[#FFFDF8] dark:bg-[#1B1826] border border-[#DFD7C4] dark:border-[#3A3650] shadow-[0_4px_0_#DFD6C2] dark:shadow-[0_4px_0_#110F18] flex items-center gap-2 transition-transform hover:-translate-y-0.5">
                <Fuel className="w-4 h-4 text-[#E07F5B] dark:text-[#F4BAA3] flex-shrink-0" />
                <div className="text-left min-w-0">
                  <span className="block text-[10px] uppercase font-bold text-[#486B8A] dark:text-[#A6C8E2]">
                    Avg Mileage
                  </span>
                  <span className="font-mono font-black text-xs text-[#1E293B] dark:text-[#F4F0E2] truncate block">
                    {formatMileage(metrics?.overallAverage, vehicle?.fuelType)}
                  </span>
                </div>
              </div>

              <div className="px-3 py-2 rounded-2xl bg-[#FFFDF8] dark:bg-[#1B1826] border border-[#DFD7C4] dark:border-[#3A3650] shadow-[0_4px_0_#DFD6C2] dark:shadow-[0_4px_0_#110F18] flex items-center gap-2 transition-transform hover:-translate-y-0.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#619DC6] flex-shrink-0 shadow-[0_0_8px_#619DC6]" />
                <div className="text-left min-w-0">
                  <span className="block text-[10px] uppercase font-bold text-[#486B8A] dark:text-[#A6C8E2] truncate">
                    Tracked ({formatDistance(effectiveDistance || 0)})
                  </span>
                  <span className="font-mono font-black text-xs text-[#1E293B] dark:text-[#F4F0E2] truncate block">
                    {formatCurrency(metrics?.totalExpense || 0)}
                  </span>
                </div>
              </div>

              {fuelRangeEstimate && (
                <div className="col-span-2 sm:col-span-1 px-3 py-2 rounded-2xl bg-[#FFFDF8] dark:bg-[#1B1826] border border-[#F4BAA3] dark:border-[#F4BAA3]/45 shadow-[0_4px_0_#E6C5B8] dark:shadow-[0_4px_0_#110F18] flex items-center gap-2.5 transition-transform hover:-translate-y-0.5">
                  <div className="w-10 h-2.5 rounded-full bg-[#E6DFCF] dark:bg-[#2E2A3E] overflow-hidden shadow-inner flex-shrink-0">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${fuelRangeEstimate.percentLeft}%`,
                        background: fuelRangeEstimate.percentLeft <= 20 ? '#EF4444' : 'linear-gradient(90deg, #619DC6, #F4BAA3)',
                      }}
                    />
                  </div>
                  <div className="text-left min-w-0">
                    <span className="block text-[10px] uppercase font-bold text-[#7A321A] dark:text-[#F4BAA3]">
                      Est. Range Left
                    </span>
                    <span className="font-mono font-black text-xs text-[#1E293B] dark:text-[#F4F0E2] truncate block">
                      ~{fuelRangeEstimate.remainingRangeKm} km ({fuelRangeEstimate.percentLeft}%)
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right 3D Isometric Fuel Dispenser & Interactive Orbit Stage (elevated forward at Z=28px) */}
          <div className="flex items-center gap-3 flex-shrink-0" style={{ transform: 'translateZ(28px)' }}>
            <div className="animate-float-3d drop-shadow-[0_14px_18px_rgba(59,111,148,0.22)]">
              <svg viewBox="0 0 180 140" className="w-40 sm:w-44 h-auto" aria-hidden="true">
                <defs>
                  <linearGradient id="isoBodyFront" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#619DC6" />
                    <stop offset="100%" stopColor="#3B6F94" />
                  </linearGradient>
                  <linearGradient id="isoBodySide" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#A6C8E2" />
                    <stop offset="100%" stopColor="#619DC6" />
                  </linearGradient>
                  <linearGradient id="isoTopCap" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#F4F0E2" />
                    <stop offset="100%" stopColor="#DFD7C4" />
                  </linearGradient>
                  <linearGradient id="isoPeach" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#FAD6C6" />
                    <stop offset="100%" stopColor="#E68A68" />
                  </linearGradient>
                </defs>

                {/* Base shadow */}
                <ellipse cx="90" cy="126" rx="64" ry="9" fill="rgba(59,111,148,0.18)" />

                {/* 3D Platform Pedestal */}
                <polygon points="90,94 146,110 90,126 34,110" fill="url(#isoTopCap)" stroke="#CFC6B2" strokeWidth="1" />
                <polygon points="34,110 90,126 90,132 34,116" fill="#B5C9D8" />
                <polygon points="146,110 90,126 90,132 146,116" fill="#8DB3CE" />

                {/* 3D Fuel Dispenser Tower */}
                {/* Top face */}
                <polygon points="78,24 114,34 86,46 50,36" fill="url(#isoTopCap)" />
                {/* Left face */}
                <polygon points="50,36 86,46 86,112 50,100" fill="url(#isoBodyFront)" />
                {/* Right face */}
                <polygon points="114,34 86,46 86,112 114,98" fill="url(#isoBodySide)" />

                {/* 3D Recessed Digital Display Screen */}
                <polygon points="56,46 80,53 80,72 56,65" fill="#1E293B" />
                <polygon points="58,48 78,54 78,69 58,63" fill="#F4F0E2" />
                {/* Screen readout bars */}
                <line x1="61" y1="53" x2="74" y2="57" stroke="#619DC6" strokeWidth="2.5" strokeLinecap="round" />
                <line x1="61" y1="59" x2="70" y2="62" stroke="#F4BAA3" strokeWidth="2.5" strokeLinecap="round" />

                {/* Peach Nozzle Hose */}
                <path
                  d="M114 55 C132 60 132 95 114 92"
                  fill="none"
                  stroke="#E68A68"
                  strokeWidth="4.5"
                  strokeLinecap="round"
                />
                <circle cx="114" cy="55" r="4" fill="#F4BAA3" stroke="#FFFDF8" strokeWidth="1.5" />

                {/* Floating 3D Coral Fuel Droplet Badge */}
                <g transform="translate(122, 16)">
                  <circle cx="20" cy="20" r="18" fill="url(#isoPeach)" stroke="#FFFDF8" strokeWidth="2" />
                  <path
                    d="M20 9 C20 9 27 17 27 22 C27 25.9 23.9 29 20 29 C16.1 29 13 25.9 13 22 C13 17 20 9 20 9 Z"
                    fill="#FFFDF8"
                  />
                </g>

                {/* Floating 3D Sky Ring */}
                <g transform="translate(16, 54)">
                  <rect x="0" y="0" width="24" height="24" rx="7" fill="#A6C8E2" stroke="#FFFDF8" strokeWidth="2" />
                  <path d="M7 14 L11 10 L14 13 L18 8" fill="none" stroke="#1E293B" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                </g>
              </svg>
            </div>

            <Link
              to="/analytics"
              className="hidden sm:inline-flex flex-col items-center justify-center p-3 rounded-2xl bg-[#FFFDF8] dark:bg-[#1B1826] border border-[#DFD7C4] dark:border-[#3A3650] shadow-[0_4px_0_#DDD4C1] dark:shadow-[0_4px_0_#110F18] hover:-translate-y-0.5 transition-transform text-xs font-bold text-[#486B8A] dark:text-[#A6C8E2]"
              title="Open 3D & Full Analytics"
            >
              <ArrowUpRight className="w-5 h-5 text-[#619DC6] mb-1" />
              <span>Charts</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}

export default ThreeDHeroBanner
