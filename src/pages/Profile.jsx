import { useState } from 'react'
import { User, Mail, Shield, Check, LogOut, Car } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useVehicle } from '../context/VehicleContext'
import toast from 'react-hot-toast'

const Profile = () => {
  const { user, profile, updateUserProfile, logout } = useAuth()
  const { vehicles } = useVehicle()

  const [displayName, setDisplayName] = useState(user?.displayName || profile?.displayName || '')
  const [loading, setLoading] = useState(false)

  const handleUpdate = async (e) => {
    e.preventDefault()
    if (!displayName.trim()) return
    setLoading(true)
    try {
      await updateUserProfile({ displayName })
      toast.success('Profile updated successfully!')
    } catch (err) {
      console.error(err)
      toast.error('Failed to update profile.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="page-title">User Profile</h1>
        <p className="text-xs text-slate-400 mt-1">
          Manage your driver identity and account security.
        </p>
      </div>

      <div className="card space-y-5">
        <div className="flex items-center gap-4 border-b border-storm-200 dark:border-storm-700/80 pb-5">
          <div className="w-16 h-16 rounded-2xl bg-electric-600 flex items-center justify-center text-white text-2xl font-bold shadow-lg shadow-electric-600/30">
            {(displayName || user?.email || 'U')[0].toUpperCase()}
          </div>
          <div>
            <h3 className="text-lg font-bold text-storm-900 dark:text-white">{displayName || 'FuelPulse Driver'}</h3>
            <p className="text-xs text-storm-600 dark:text-slate-400 font-mono">{user?.email}</p>
            <div className="mt-1.5 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
              <Shield className="w-3 h-3" />
              <span>Verified Account</span>
            </div>
          </div>
        </div>

        <form onSubmit={handleUpdate} className="space-y-4">
          <div>
            <label className="label">Display Name</label>
            <div className="relative max-w-md">
              <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Your full name"
                className="input-field pl-10"
              />
            </div>
          </div>

          <div>
            <label className="label">Email Address (Immutable)</label>
            <div className="relative max-w-md">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                disabled
                value={user?.email || ''}
                className="input-field pl-10 opacity-60 cursor-not-allowed"
              />
            </div>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={loading}
              className="btn-primary"
            >
              {loading ? 'Saving Changes...' : 'Update Profile'}
            </button>
          </div>
        </form>
      </div>

      {/* Fleet Summary for User */}
      <div className="card space-y-3">
        <div className="flex items-center gap-2">
          <Car className="w-5 h-5 text-electric-400" />
          <h3 className="section-title">My Registered Vehicles ({vehicles.length})</h3>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
          {vehicles.map((v) => (
            <div key={v.id} className="p-3 bg-storm-50 dark:bg-storm-900 rounded-xl border border-storm-200 dark:border-storm-700/80 flex items-center justify-between">
              <div>
                <h4 className="text-sm font-bold text-storm-900 dark:text-white">{v.name}</h4>
                <p className="text-xs text-storm-600 dark:text-slate-400 font-mono font-bold uppercase">{v.regNumber?.toUpperCase()}</p>
              </div>
              <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-electric-500/10 text-electric-400 border border-electric-500/20">
                {v.fuelType}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

export default Profile
