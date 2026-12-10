import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Mail, Send, Copy, ExternalLink, Check, AlertOctagon,
  AlertTriangle, Shield, CheckCircle, Clock, Settings as SettingsIcon
} from 'lucide-react'
import Modal from '../ui/Modal'
import Badge from '../ui/Badge'
import {
  formatServiceAlertEmail,
  sendServiceAlertEmail,
  buildMailtoUrl,
  buildGmailComposeUrl,
} from '../../lib/emailService'
import { isAdminUser } from '../../lib/firestore'
import { formatDistance } from '../../lib/formatters'
import toast from 'react-hot-toast'

const EmailAlertModal = ({
  isOpen,
  onClose,
  vehicle,
  lastRecord = null,
  user,
}) => {
  if (!vehicle) return null

  const currentOdo = Number(vehicle.currentOdometer || 0)
  const lastServiceOdo = Number(
    lastRecord?.odometer || vehicle.lastServiceOdometer || vehicle.initialOdometer || 0
  )
  const interval = Number(vehicle.serviceIntervalKm || 3000)
  const nextServiceOdo = Number(
    lastRecord?.nextServiceOdometer || (lastServiceOdo + interval)
  )
  const remainingKm = nextServiceOdo - currentOdo
  const isOverdue = remainingKm < 0
  const absRemaining = Math.abs(remainingKm)

  const [recipient, setRecipient] = useState(
    user?.email || ''
  )
  const [sending, setSending] = useState(false)
  const [copied, setCopied] = useState(false)
  const [dispatchInfo, setDispatchInfo] = useState(null)

  const { subject, bodyText } = formatServiceAlertEmail({
    vehicle,
    currentOdometer: currentOdo,
    nextServiceOdometer: nextServiceOdo,
    remainingKm,
    status: isOverdue ? 'overdue' : 'due_soon',
    user: { ...user, email: recipient },
  })
  const gmailHref = buildGmailComposeUrl(recipient, subject, bodyText)
  const mailtoHref = buildMailtoUrl(recipient, subject, bodyText)

  const handleSend = async () => {
    setSending(true)
    setDispatchInfo(null)
    try {
      const res = await sendServiceAlertEmail({
        vehicle,
        currentOdometer: currentOdo,
        nextServiceOdometer: nextServiceOdo,
        remainingKm,
        status: isOverdue ? 'overdue' : 'due_soon',
        user,
        customRecipient: recipient,
        isManual: true,
      })
      if (res?.sentViaApi) {
        onClose()
      } else {
        setDispatchInfo({
          needsActivation: Boolean(res?.needsActivation),
          message:
            res?.apiMessage ||
            'Automated server mail is not configured yet. Click "Send via Gmail" below to send right away.',
        })
      }
    } catch (err) {
      console.error(err)
      toast.error('Failed to dispatch alert.')
    } finally {
      setSending(false)
    }
  }

  const handleCopy = () => {
    navigator.clipboard.writeText(`Subject: ${subject}\n\n${bodyText}`)
    setCopied(true)
    toast.success('Email alert copied to clipboard!')
    setTimeout(() => setCopied(false), 2000)
  }

  const handleOpenClient = () => {
    openMailClient(recipient, subject, bodyText)
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Automated Service Email Alert"
      maxWidth="max-w-2xl"
    >
      <div className="space-y-4">
        {/* Status Highlight Banner */}
        <div
          className={`p-4 rounded-xl border flex items-center justify-between gap-3 ${
            isOverdue
              ? 'bg-red-500/10 border-red-500/30 text-red-400'
              : 'bg-amber-500/10 border-amber-500/30 text-amber-400'
          }`}
        >
          <div className="flex items-center gap-3">
            {isOverdue ? (
              <AlertOctagon className="w-6 h-6 flex-shrink-0" />
            ) : (
              <AlertTriangle className="w-6 h-6 flex-shrink-0" />
            )}
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-sm text-storm-900 dark:text-white">
                  {vehicle.name} ({vehicle.regNumber?.toUpperCase()})
                </span>
                <Badge variant={isOverdue ? 'red' : 'yellow'}>
                  {isOverdue ? 'Overdue' : 'Due Soon'}
                </Badge>
              </div>
              <p className="text-xs opacity-90 mt-0.5">
                {isOverdue
                  ? `Service was due ${formatDistance(absRemaining)} ago!`
                  : `Scheduled service approaching in ${formatDistance(absRemaining)}.`}
              </p>
            </div>
          </div>

          <div className="text-right text-xs font-mono font-bold hidden sm:block">
            <span className="text-storm-600 dark:text-slate-400 block text-[10px] uppercase">Current Odometer</span>
            <span className="text-storm-900 dark:text-white">{formatDistance(currentOdo)}</span>
          </div>
        </div>

        {/* Recipient Input */}
        <div>
          <label className="label">Send Email Alert To</label>
          <div className="relative">
            <Mail className="w-4 h-4 text-storm-500 dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="email"
              required
              value={recipient}
              onChange={(e) => setRecipient(e.target.value)}
              placeholder="e.g. yourname@gmail.com"
              className="input-field pl-10 text-xs font-mono"
            />
          </div>
          <p className="text-[11px] text-storm-500 dark:text-slate-400 mt-1">
            FuelPulse sends an automatic notification when your cumulative distance reaches or passes the service threshold.
          </p>
        </div>

        {/* Formatted Email Preview */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-storm-700 dark:text-slate-300">Email Message Preview</span>
            <button
              onClick={handleCopy}
              className="text-electric-600 dark:text-electric-400 hover:underline flex items-center gap-1"
            >
              {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
              <span>{copied ? 'Copied' : 'Copy Text'}</span>
            </button>
          </div>

          <div className="p-3.5 rounded-xl bg-storm-100 dark:bg-storm-950 border border-storm-200 dark:border-storm-800 font-mono text-[11px] text-storm-800 dark:text-slate-300 space-y-2 whitespace-pre-wrap max-h-56 overflow-y-auto leading-relaxed select-text">
            <div className="font-bold text-storm-900 dark:text-white border-b border-storm-200 dark:border-storm-800 pb-1">
              Subject: {subject}
            </div>
            <div>{bodyText}</div>
          </div>
        </div>

        {dispatchInfo && (
          <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/40 text-xs text-amber-800 dark:text-amber-300 space-y-2">
            <p className="font-semibold">
              {dispatchInfo.needsActivation
                ? `1-Time Confirmation Sent to ${recipient}`
                : `Instant 1-Tap Mail Ready for ${recipient}`}
            </p>
            <p>
              {dispatchInfo.needsActivation
                ? `Check ${recipient} (Inbox or Spam) once to confirm automated alerts, or tap "Tap to Mail (Gmail)" right below.`
                : `Tap "Tap to Mail (Gmail)" or "Mail App" below to send this alert straight to ${recipient}.`}
            </p>
            {isAdminUser(user) && (
              <Link
                to="/settings"
                onClick={onClose}
                className="inline-flex items-center gap-1.5 font-bold underline text-coastal-blue dark:text-coastal-sky"
              >
                <SettingsIcon className="w-3.5 h-3.5" />
                <span>Admin: Open Mail Relay Settings →</span>
              </Link>
            )}
          </div>
        )}

        {/* Action Buttons */}
        <div className="pt-2 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 border-t border-storm-200 dark:border-storm-700/80">
          <button
            type="button"
            onClick={onClose}
            className="btn-ghost text-xs"
          >
            Close
          </button>

          <a
            href={gmailHref}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-secondary text-xs flex items-center justify-center gap-1.5"
            title="Tap to compose and send this alert in Gmail"
          >
            <Mail className="w-3.5 h-3.5 text-coastal-blue" />
            <span>Tap to Mail (Gmail)</span>
          </a>

          <a
            href={mailtoHref}
            className="btn-secondary text-xs flex items-center justify-center gap-1.5"
            title="Open in your default email software (Gmail, Outlook, Mail app)"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Mail App</span>
          </a>

          <button
            type="button"
            onClick={handleSend}
            disabled={sending || !recipient}
            className="btn-primary text-xs flex items-center justify-center gap-1.5"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{sending ? 'Sending Alert...' : 'Send Alert Email Now'}</span>
          </button>
        </div>
      </div>
    </Modal>
  )
}

export default EmailAlertModal
