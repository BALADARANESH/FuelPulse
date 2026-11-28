import { createContext, useContext, useEffect, useState, useCallback } from 'react'
import { subscribeVehicles, updateVehicle } from '../lib/firestore'
import { useAuth } from './AuthContext'

const VehicleContext = createContext(null)

export const useVehicle = () => {
  const ctx = useContext(VehicleContext)
  if (!ctx) throw new Error('useVehicle must be used within VehicleProvider')
  return ctx
}

export const VehicleProvider = ({ children }) => {
  const { user } = useAuth()
  const [vehicles, setVehicles] = useState([])
  const [selectedVehicle, setSelectedVehicle] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!user) {
      setVehicles([])
      setSelectedVehicle(null)
      setLoading(false)
      return
    }
    setLoading(true)
    const unsub = subscribeVehicles(user.uid, (vehicleList) => {
      setVehicles(vehicleList)
      // Auto-select first vehicle if none selected
      setSelectedVehicle(prev => {
        if (!prev && vehicleList.length > 0) return vehicleList[0]
        if (prev) {
          const updated = vehicleList.find(v => v.id === prev.id)
          return updated || (vehicleList[0] || null)
        }
        return null
      })
      setLoading(false)
    })
    return unsub
  }, [user])

  const switchVehicle = useCallback((vehicle) => {
    setSelectedVehicle(vehicle)
  }, [])

  const updateCurrentOdometer = useCallback(async (vehicleId, odometer) => {
    if (!user) return
    await updateVehicle(user.uid, vehicleId, { currentOdometer: odometer })
  }, [user])

  return (
    <VehicleContext.Provider value={{
      vehicles, selectedVehicle, loading,
      switchVehicle, updateCurrentOdometer
    }}>
      {children}
    </VehicleContext.Provider>
  )
}
