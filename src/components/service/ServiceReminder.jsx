import { useState } from 'react'
import {
  Wrench, CheckCircle, AlertTriangle, AlertOctagon,
  Clock, Mail, Send
} from 'lucide-react'
import { formatDistance, formatDate } from '../../lib/formatters'
import { formatServiceAlertEmail, buildGmailComposeUrl } from '../../lib/emailService'
import Badge from '../ui/Badge'
import EmailAlertModal from './EmailAlertModal'
import { useAuth } from '../../context/AuthContext'

const ServiceReminder = ({
  vehicle,
  lastRecord = null,
  reminderThresholdKm = 500,
  onScheduleService,
}) => {
  const { user } = useAuth()
  const [isEmailModalOpen, setIsEmailModalOpen] = useState(false)

  if (!vehicle) return null

  const currentOdo = Number(vehicle.currentOdometer || 0)
  const lastServiceOdo = Number(vehicle.lastServiceOdometer || vehicle.initialOdometer || 0)
  const interval = Number(vehicle.serviceIntervalKm || 3000)
  const nextServiceOdo = Number(lastRecord?.nextServiceOdometer || (lastServiceOdo + interval))
  const remainingKm = nextServiceOdo - currentOdo

  let status = 'green'
  let title = 'Service Not Due'
  let icon = CheckCircle
  let description = `${formatDistance(remainingKm)} remaining until your next scheduled service.`
  let badgeText = 'Healthy'

  if (remainingKm < 0) {
    status = 'red'
    title = 'Service Overdue'
    icon = AlertOctagon
    description = `Service was due ${formatDistance(Math.abs(remainingKm))} ago! Immediate maintenance recommended.`
    badgeText = 'Overdue'
  } else if (remainingKm <= reminderThresholdKm) {
    status = 'yellow'
    title = 'Service Due Soon'
    icon = AlertTriangle
    description = `Vehicle service approaching in ${formatDistance(remainingKm)}. Schedule an appointment.`
    badgeText = 'Due Soon'
  }

  const IconComponent = icon
  const recipient = user?.email || ''
  const { subject: alertSubject, bodyText: alertBody } = formatServiceAlertEmail({
    vehicle,
    currentOdometer: currentOdo,
    nextServiceOdometer: nextServiceOdo,
    remainingKm,
    status: status === 'red' ? 'overdue' : 'due_soon',
    user,
  })
  const tapToMailHref = buildGmailComposeUrl(recipient, alertSubject, alertBody)

  const borderClasses = {
    green: 'border-emerald-500/30 bg-emerald-500/5',
    yellow: 'border-amber-500/40 bg-amber-500/10 shadow-lg shadow-amber-500/5',
    red: 'border-red-500/50 bg-red-500/10 shadow-lg shadow-red-500/10 animate-pulse',
  }

  return (
    <>
      <div className={`p-4 lg:p-5 rounded-2xl border ${borderClasses[status]} transition-all flex flex-col justify-between`}>
        <div>
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mb-3">
            <div className="flex items-center gap-3">
              <div
                className={`p-2.5 rounded-xl border ${
                  status === 'red'
                    ? 'bg-red-500/20 text-red-500 dark:text-red-400 border-red-500/40'
                    : status === 'yellow'
                    ? 'bg-amber-500/20 text-amber-600 dark:text-amber-400 border-amber-500/40'
                    : 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border-emerald-500/40'
                }`}
              >
                <IconComponent className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="text-sm font-bold text-storm-900 dark:text-white">{title}</h4>
                  <Badge variant={status}>{badgeText}</Badge>
                </div>
                <p className="text-xs text-storm-600 dark:text-slate-300 mt-0.5">{description}</p>
              </div>
            </div>

            {/* Quick Email Alert & 1-Tap Mail Buttons */}
            <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
              <a
                href={tapToMailHref}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 bg-[#FFFDF8] dark:bg-[#272436] border border-[#A6C8E2] dark:border-coastal-blue/50 text-[#225073] dark:text-coastal-sky hover:bg-coastal-sky/20 shadow-[0_2px_0_#C9DCEB] dark:shadow-[0_2px_0_#12101B] transition-all"
                title={`Tap to open email ready to send to ${recipient || 'your inbox'}`}
              >
                <Send className="w-3.5 h-3.5 text-coastal-blue" />
                <span>Tap to Mail</span>
              </a>

              <button
                type="button"
                onClick={() => setIsEmailModalOpen(true)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all shadow-sm ${
                  status === 'red'
                    ? 'bg-red-600 hover:bg-red-700 text-white animate-bounce'
                    : status === 'yellow'
                    ? 'bg-amber-500 hover:bg-amber-600 text-white'
                    : 'bg-storm-200 dark:bg-storm-800 text-storm-700 dark:text-slate-200 hover:bg-storm-300 dark:hover:bg-storm-700'
                }`}
                title="Preview and send automated email alert"
              >
                <Mail className="w-3.5 h-3.5" />
                <span>{status === 'red' ? '🚨 Overdue Alert' : status === 'yellow' ? '✉️ Due Soon Alert' : '✉️ Auto Alert'}</span>
              </button>
            </div>
          </div>

          {/* Milestone Stats */}
          <div className="grid grid-cols-3 gap-2 my-3 p-3 bg-storm-100 dark:bg-storm-900/60 rounded-xl border border-storm-200 dark:border-storm-700/60 text-xs">
            <div>
              <span className="text-storm-500 dark:text-slate-500 block text-[10px] uppercase font-semibold">Current Odometer</span>
              <span className="font-bold text-storm-900 dark:text-white font-mono">{formatDistance(currentOdo)}</span>
            </div>
            <div>
              <span className="text-storm-500 dark:text-slate-500 block text-[10px] uppercase font-semibold">Next Service At</span>
              <span className="font-bold text-electric-600 dark:text-electric-400 font-mono">{formatDistance(nextServiceOdo)}</span>
            </div>
            <div>
              <span className="text-storm-500 dark:text-slate-500 block text-[10px] uppercase font-semibold">Interval</span>
              <span className="font-bold text-storm-700 dark:text-slate-300">{formatDistance(interval)}</span>
            </div>
          </div>

          {lastRecord && (
            <div className="text-[11px] text-storm-500 dark:text-slate-400 flex items-center gap-1.5 mb-3">
              <Clock className="w-3.5 h-3.5" />
              <span>
                Last serviced on {formatDate(lastRecord.serviceDate)} at {formatDistance(lastRecord.odometer)} ({lastRecord.serviceType})
              </span>
            </div>
          )}
        </div>

        {onScheduleService && (
          <div className="pt-3 border-t border-storm-200 dark:border-storm-700/60 flex items-center justify-between">
            <span className="text-xs text-storm-500 dark:text-slate-400">Keep maintenance logs updated</span>
            <button
              onClick={() => onScheduleService(vehicle)}
              className="btn-primary text-xs py-1.5 px-3"
            >
              <Wrench className="w-3.5 h-3.5" />
              <span>Record Maintenance</span>
            </button>
          </div>
        )}
      </div>

      <EmailAlertModal
        isOpen={isEmailModalOpen}
        onClose={() => setIsEmailModalOpen(false)}
        vehicle={vehicle}
        lastRecord={lastRecord}
        user={user}
      />
    </>
  )
}

export default ServiceReminder
