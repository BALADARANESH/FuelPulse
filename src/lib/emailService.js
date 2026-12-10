/**
 * FuelPulse Automotive Email & Service Notification Service
 * Handles service interval checks, email alert dispatch, mailto fallbacks,
 * browser notifications, and audit logging.
 */

import dayjs from 'dayjs'
import toast from 'react-hot-toast'
import { getLocalCollection, getServiceRecords, getVehicle } from './firestore'

// Default email service configuration
const STORAGE_PREFIX = 'fuelpulse_email_alerts'
const MAIL_WEBHOOK_GLOBAL_KEY = 'fuelpulse_global_mail_webhook_url'

export const GOOGLE_APPS_SCRIPT_SNIPPET = `function doPost(e) {
  var data = JSON.parse(e.postData.contents);
  MailApp.sendEmail({
    to: data.to,
    subject: data.subject,
    body: data.text
  });
  return ContentService.createTextOutput("OK").setMimeType(ContentService.MimeType.TEXT);
}`

export const getMailWebhookUrl = (userId = 'guest') => {
  try {
    const settings = getServiceAlertSettings(userId)
    if (settings?.mailWebhookUrl) return settings.mailWebhookUrl
    return localStorage.getItem(MAIL_WEBHOOK_GLOBAL_KEY) || ''
  } catch {
    return ''
  }
}

export const saveMailWebhookUrl = (userId = 'guest', url = '') => {
  const clean = String(url || '').trim()
  try {
    if (clean) {
      localStorage.setItem(MAIL_WEBHOOK_GLOBAL_KEY, clean)
    } else {
      localStorage.removeItem(MAIL_WEBHOOK_GLOBAL_KEY)
    }
    const existing = getServiceAlertSettings(userId)
    saveServiceAlertSettings(userId, { ...existing, mailWebhookUrl: clean })
  } catch (err) {
    console.warn('Could not save mail webhook URL:', err)
  }
  return clean
}

export const getMailServerStatus = async () => {
  try {
    const resp = await fetch('/api/send-email')
    if (resp.ok) {
      return await resp.json()
    }
  } catch {
    // ignore offline/dev errors
  }
  return { configured: false, provider: null }
}

/**
 * Retrieve user's service alert email preferences
 */
export const getServiceAlertSettings = (userId) => {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}_settings_${userId}`)
    if (raw) return JSON.parse(raw)
  } catch (err) {
    console.warn('Error reading alert settings:', err)
  }
  return {
    enabled: true,
    recipientEmail: '',
    thresholdKm: 500, // Alert when remaining km <= 500
    alertOnOverdue: true,
    alertOnApproaching: true,
  }
}

/**
 * Save user's service alert email preferences
 */
export const saveServiceAlertSettings = (userId, settings) => {
  try {
    localStorage.setItem(
      `${STORAGE_PREFIX}_settings_${userId}`,
      JSON.stringify(settings)
    )
  } catch (err) {
    console.error('Error saving alert settings:', err)
  }
}

/**
 * Retrieve history of dispatched service alert emails
 */
export const getEmailAlertHistory = (userId) => {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}_history_${userId}`)
    if (raw) return JSON.parse(raw)
  } catch (err) {
    console.warn('Error reading alert history:', err)
  }
  return []
}

/**
 * Append to email alert history
 */
const recordAlertSent = (userId, alertRecord) => {
  try {
    const history = getEmailAlertHistory(userId)
    const updated = [alertRecord, ...history].slice(0, 50) // keep last 50
    localStorage.setItem(`${STORAGE_PREFIX}_history_${userId}`, JSON.stringify(updated))
  } catch (err) {
    console.error('Error recording alert history:', err)
  }
}

const escapeHtml = (val = '') =>
  String(val)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

/**
 * Format email subject, concise plain-text fallback, and modern Coastal Pastel HTML UI template
 */
export const formatServiceAlertEmail = ({
  vehicle,
  currentOdometer,
  nextServiceOdometer,
  remainingKm,
  status,
  milestoneLabel = '',
  user,
}) => {
  const isOverdue = remainingKm <= 0
  const isCritical = !isOverdue && remainingKm <= 250
  const isApproaching = !isOverdue && remainingKm <= 500
  const absRemaining = Math.abs(remainingKm)
  const vehicleName = vehicle.name || 'Vehicle'
  const regNumber = (vehicle.regNumber || 'N/A').toUpperCase()
  const vehicleType = vehicle.type || 'Automobile'
  const fuelType = vehicle.fuelType || 'Petrol'
  const interval = Number(vehicle.serviceIntervalKm || 3000)
  const curOdo = Number(currentOdometer || 0)
  const nextOdo = Number(nextServiceOdometer || 0)
  const stageTag = milestoneLabel ? `[${milestoneLabel}] ` : ''
  const dateFormatted = dayjs().format('DD MMM YYYY · hh:mm A')

  const subject = isOverdue
    ? `🚨 ${stageTag}Service Alert: ${vehicleName} (${regNumber}) is ${absRemaining.toLocaleString('en-IN')} km overdue!`
    : isApproaching
    ? `⚠️ ${stageTag}Service Reminder: ${vehicleName} (${regNumber}) has ${absRemaining.toLocaleString('en-IN')} km remaining`
    : `🛠️ ${stageTag}FuelPulse Status: ${vehicleName} (${regNumber}) Maintenance Summary`

  const statusText = isOverdue
    ? `OVERDUE BY ${absRemaining.toLocaleString('en-IN')} KM`
    : isApproaching
    ? `APPROACHING (${absRemaining.toLocaleString('en-IN')} KM LEFT)`
    : `HEALTHY (${absRemaining.toLocaleString('en-IN')} KM REMAINING)`

  const statusColors = isOverdue
    ? { bg: '#FEE2E2', border: '#EF4444', text: '#991B1B', bar: '#EF4444', badge: milestoneLabel || 'SERVICE OVERDUE' }
    : isCritical
    ? { bg: '#FFEDD5', border: '#EA580C', text: '#9A3412', bar: '#EA580C', badge: milestoneLabel || 'URGENT SERVICE' }
    : isApproaching
    ? { bg: '#FEF3C7', border: '#D97706', text: '#92400E', bar: '#F4BAA3', badge: milestoneLabel || 'DUE SOON' }
    : { bg: '#D1FAE5', border: '#10B981', text: '#065F46', bar: '#619DC6', badge: milestoneLabel || 'SCHEDULE HEALTHY' }

  const usedPercent = isOverdue
    ? 100
    : interval > 0
    ? Math.max(4, Math.min(100, Math.round(((interval - remainingKm) / interval) * 100)))
    : 50

  const checklist = [
    { icon: '🛢️', title: 'Engine Oil & Level Check', note: 'Replace oil & inspect gaskets' },
    { icon: '⚙️', title: 'Oil & Air Filters', note: 'Clean or replace clogged filters' },
    { icon: '🛑', title: 'Brake Pads & Fluid', note: 'Verify bite & reservoir level' },
    { icon: '⛓️', title: 'Chain / Belt Tension', note: 'Lubricate & adjust slack' },
    { icon: '🛞', title: 'Tyre Pressure & Tread', note: 'Check PSI & uneven wear' },
    { icon: '🔋', title: 'Battery & Coolant Check', note: 'Clean terminals & top up fluid' },
  ]

  const bodyText = `${vehicleName} (${regNumber}) · ${statusText}
Current Odometer: ${curOdo.toLocaleString('en-IN')} km
Next Service Due: ${nextOdo.toLocaleString('en-IN')} km
Remaining: ${isOverdue ? `Overdue by ${absRemaining.toLocaleString('en-IN')} km` : `${absRemaining.toLocaleString('en-IN')} km`}

Log service in FuelPulse: https://fuel-pulse-three.vercel.app/service`.trim()

  const htmlBody = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#F4F0E2;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1E293B;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:linear-gradient(135deg,#F4F0E2 0%,#F7DFD2 50%,#E7EEF2 100%);padding:28px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background-color:#FFFDF8;border-radius:24px;border:1px solid #DFD7C4;overflow:hidden;box-shadow:0 12px 30px rgba(72,107,138,0.14);">
          
          <!-- Header Banner -->
          <tr>
            <td style="background:linear-gradient(135deg,#1E293B 0%,#263E55 55%,#3B6F94 100%);padding:26px 28px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="vertical-align:middle;">
                    <div style="display:inline-block;padding:4px 12px;border-radius:999px;background-color:rgba(244,186,163,0.2);border:1px solid rgba(244,186,163,0.55);color:#F4BAA3;font-size:11px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;margin-bottom:8px;">
                      FuelPulse Maintenance Telemetry
                    </div>
                    <h1 style="margin:4px 0 0;font-size:22px;line-height:1.25;font-weight:800;color:#FFFDF8;letter-spacing:-0.02em;">
                      ${escapeHtml(vehicleName)}
                      <span style="display:inline-block;margin-left:8px;padding:3px 10px;border-radius:8px;background-color:rgba(255,253,248,0.15);color:#A6C8E2;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;font-weight:700;vertical-align:middle;">
                        ${escapeHtml(regNumber)}
                      </span>
                    </h1>
                    <p style="margin:6px 0 0;font-size:12px;color:#A6C8E2;">
                      ${escapeHtml(vehicleType)} · ${escapeHtml(fuelType)} · ${escapeHtml(dateFormatted)}
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Status Pill & Message -->
          <tr>
            <td style="padding:24px 28px 8px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:${statusColors.bg};border:1px solid ${statusColors.border};border-radius:16px;">
                <tr>
                  <td style="padding:14px 18px;">
                    <span style="display:inline-block;padding:3px 10px;border-radius:999px;background-color:${statusColors.border};color:#FFFFFF;font-size:10px;font-weight:800;letter-spacing:0.06em;text-transform:uppercase;">
                      ${escapeHtml(statusColors.badge)}
                    </span>
                    <div style="margin-top:8px;font-size:15px;font-weight:800;color:${statusColors.text};">
                      ${isOverdue
                        ? `Immediate Service Needed — Overdue by ${absRemaining.toLocaleString('en-IN')} km`
                        : isApproaching
                        ? `Scheduled Service Approaching — ${absRemaining.toLocaleString('en-IN')} km left`
                        : `Maintenance Status Summary — ${absRemaining.toLocaleString('en-IN')} km until next service`}
                    </div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- 3-Column Odometer KPI Cards -->
          <tr>
            <td style="padding:14px 28px 8px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td width="32%" style="background-color:#FAF7EE;border:1px solid #DFD7C4;border-radius:14px;padding:12px 10px;text-align:center;vertical-align:top;">
                    <div style="font-size:10px;font-weight:700;text-transform:uppercase;color:#486B8A;letter-spacing:0.05em;">Current Odo</div>
                    <div style="margin-top:4px;font-size:16px;font-weight:900;color:#1E293B;font-family:ui-monospace,Menlo,monospace;">
                      ${curOdo.toLocaleString('en-IN')} km
                    </div>
                  </td>
                  <td width="2%">&nbsp;</td>
                  <td width="32%" style="background-color:#FAF7EE;border:1px solid #DFD7C4;border-radius:14px;padding:12px 10px;text-align:center;vertical-align:top;">
                    <div style="font-size:10px;font-weight:700;text-transform:uppercase;color:#486B8A;letter-spacing:0.05em;">Next Service</div>
                    <div style="margin-top:4px;font-size:16px;font-weight:900;color:#3B6F94;font-family:ui-monospace,Menlo,monospace;">
                      ${nextOdo.toLocaleString('en-IN')} km
                    </div>
                  </td>
                  <td width="2%">&nbsp;</td>
                  <td width="32%" style="background-color:#FAF7EE;border:1px solid #DFD7C4;border-radius:14px;padding:12px 10px;text-align:center;vertical-align:top;">
                    <div style="font-size:10px;font-weight:700;text-transform:uppercase;color:#486B8A;letter-spacing:0.05em;">${isOverdue ? 'Overdue' : 'Remaining'}</div>
                    <div style="margin-top:4px;font-size:16px;font-weight:900;color:${statusColors.text};font-family:ui-monospace,Menlo,monospace;">
                      ${absRemaining.toLocaleString('en-IN')} km
                    </div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Service Interval Progress Meter -->
          <tr>
            <td style="padding:10px 28px 16px;">
              <div style="font-size:11px;font-weight:700;color:#486B8A;margin-bottom:6px;">
                Service Interval Usage (${interval.toLocaleString('en-IN')} km cycle · ${usedPercent}%)
              </div>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#EAE3D2;border-radius:999px;height:10px;overflow:hidden;">
                <tr>
                  <td width="${usedPercent}%" style="background-color:${statusColors.bar};height:10px;border-radius:999px;"></td>
                  <td width="${100 - usedPercent}%"></td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Inspection Checklist -->
          <tr>
            <td style="padding:4px 28px 18px;">
              <div style="font-size:12px;font-weight:800;text-transform:uppercase;letter-spacing:0.06em;color:#1E293B;margin-bottom:10px;">
                Recommended Workshop Checklist
              </div>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                ${[0, 2, 4]
                  .map(
                    (idx) => `<tr>
                  ${[checklist[idx], checklist[idx + 1]]
                    .map(
                      (item, colIdx) => `
                    <td width="49%" style="background-color:#FAF7EE;border:1px solid #E5DEC9;border-radius:12px;padding:10px 12px;vertical-align:top;">
                      <div style="font-size:12px;font-weight:700;color:#1E293B;">${item.icon} ${escapeHtml(item.title)}</div>
                      <div style="font-size:11px;color:#486B8A;margin-top:2px;">${escapeHtml(item.note)}</div>
                    </td>${colIdx === 0 ? '<td width="2%">&nbsp;</td>' : ''}`
                    )
                    .join('')}
                </tr>
                <tr><td colspan="3" height="8" style="font-size:1px;line-height:8px;">&nbsp;</td></tr>`
                  )
                  .join('')}
              </table>
            </td>
          </tr>

          <!-- Primary CTA Button -->
          <tr>
            <td align="center" style="padding:4px 28px 26px;">
              <a href="https://fuel-pulse-three.vercel.app/service" target="_blank" rel="noopener noreferrer" style="display:inline-block;background-color:#619DC6;color:#FFFFFF;text-decoration:none;font-size:13px;font-weight:800;padding:13px 28px;border-radius:14px;border-bottom:3px solid #3B6F94;">
                Record Maintenance in FuelPulse →
              </a>
              <p style="margin:12px 0 0;font-size:11px;color:#64748B;line-height:1.5;">
                Log your service entry after visiting the workshop to automatically reset your ${interval.toLocaleString('en-IN')} km countdown.
              </p>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color:#FAF7EE;border-top:1px solid #E5DEC9;padding:16px 28px;text-align:center;">
              <div style="font-size:12px;font-weight:800;color:#1E293B;">FuelPulse</div>
              <div style="font-size:11px;color:#486B8A;margin-top:2px;">Smart Fuel. Smarter Journeys.</div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`

  return { subject, bodyText, htmlBody }
}

/**
 * Dispatch Service Alert Email
 * 1. Sends via available Web Email API or Webhook
 * 2. Prepares mailto link for instant 1-click fallback
 * 3. Shows push notification & in-app toast
 * 4. Logs to local audit history
 */
/**
 * Shared email dispatcher helper:
 * 1) Vercel /api/send-email (Personal Google Apps Script relay / Brevo / Resend)
 * 2) Optional client Webhook
 * 3) FormSubmit AJAX fallback (15s timeout)
 */
const dispatchEmailPayload = async ({
  to,
  subject,
  text,
  html = '',
  userId = 'guest',
  overrideWebhookUrl = '',
  formSubmitFields = {},
  webhookExtra = {},
}) => {
  let sentViaApi = false
  let needsActivation = false
  let apiMessage = ''
  let provider = null

  const savedWebhookUrl = overrideWebhookUrl?.trim() || getMailWebhookUrl(userId)

  try {
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null
    const t = ctrl ? setTimeout(() => ctrl.abort(), 12000) : null
    const apiResp = await fetch('/api/send-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        to,
        subject,
        text,
        ...(html ? { html } : {}),
        ...(savedWebhookUrl ? { webhookUrl: savedWebhookUrl } : {}),
      }),
      signal: ctrl?.signal,
    })
    if (t) clearTimeout(t)
    const apiData = await apiResp.json().catch(() => ({}))
    if (apiResp.ok && apiData?.ok) {
      sentViaApi = true
      provider = apiData?.provider || 'api'
    } else if (apiData?.error) {
      apiMessage = apiData.error
    } else if (apiData?.configured === false && apiData?.reason) {
      apiMessage = apiData.reason
    }
  } catch {
    // static / offline host — continue to fallback
  }

  if (!sentViaApi) {
    try {
      const webhookUrl =
        import.meta.env?.VITE_SERVICE_ALERT_WEBHOOK_URL ||
        import.meta.env?.VITE_EMAIL_WEBHOOK_URL
      if (webhookUrl) {
        const resp = await fetch(webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ to, subject, text, ...webhookExtra }),
        })
        if (resp.ok) {
          sentViaApi = true
          provider = 'webhook'
        }
      }
    } catch (apiErr) {
      console.warn('Webhook dispatch skipped:', apiErr)
    }
  }

  if (!sentViaApi) {
    try {
      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null
      const t = ctrl ? setTimeout(() => ctrl.abort(), 15000) : null
      const formSubmitUrl = `https://formsubmit.co/ajax/${encodeURIComponent(to)}`
      const resp = await fetch(formSubmitUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          _subject: subject,
          _template: 'table',
          _captcha: 'false',
          ...formSubmitFields,
        }),
        signal: ctrl?.signal,
      })
      if (t) clearTimeout(t)
      const data = await resp.json().catch(() => ({}))
      const okFlag = data?.success === true || String(data?.success).toLowerCase() === 'true'
      if (resp.ok && okFlag) {
        sentViaApi = true
        provider = 'formsubmit'
      } else if (
        String(data?.message || '').toLowerCase().includes('activat') ||
        String(data?.success).toLowerCase() === 'false'
      ) {
        needsActivation = true
        apiMessage = data?.message || 'FormSubmit requires clicking the 1-time Activate Form link in your inbox.'
      }
    } catch (fsErr) {
      console.warn('FormSubmit dispatch timed out or skipped:', fsErr)
      if (!apiMessage) {
        apiMessage = 'Mail server is not connected yet. Connect Personal Gmail Script in Settings to send automatically.'
      }
    }
  }

  return { sentViaApi, needsActivation, apiMessage, provider }
}

export const sendServiceAlertEmail = async ({
  vehicle,
  currentOdometer,
  nextServiceOdometer,
  remainingKm,
  status,
  milestoneLabel = '',
  stageKey = '',
  user,
  customRecipient = null,
  overrideWebhookUrl = '',
  isManual = false,
}) => {
  if (!vehicle) return { success: false, error: 'Vehicle required' }

  const settings = getServiceAlertSettings(user?.uid || 'guest')
  const recipient = (customRecipient || settings.recipientEmail || user?.email || '').trim()
  if (!recipient) {
    if (isManual) toast.error('Please enter your email address for alerts.')
    return { success: false, error: 'Recipient email required' }
  }

  const { subject, bodyText, htmlBody } = formatServiceAlertEmail({
    vehicle,
    currentOdometer,
    nextServiceOdometer,
    remainingKm,
    status,
    milestoneLabel,
    user,
  })

  const alertRecord = {
    id: 'alert_' + Date.now() + Math.random().toString(36).substring(2, 6),
    date: new Date().toISOString(),
    recipient,
    vehicleId: vehicle.id,
    vehicleName: vehicle.name,
    regNumber: vehicle.regNumber,
    currentOdometer: Number(currentOdometer),
    nextServiceOdometer: Number(nextServiceOdometer),
    remainingKm: Number(remainingKm),
    status: remainingKm <= 0 ? 'overdue' : 'due_soon',
    milestoneLabel,
    stageKey,
    isManual,
    subject,
  }

  const dispatchResult = await dispatchEmailPayload({
    to: recipient,
    subject,
    text: bodyText,
    html: htmlBody,
    userId: user?.uid || 'guest',
    overrideWebhookUrl,
    formSubmitFields: {
      Vehicle: `${vehicle.name} (${vehicle.regNumber?.toUpperCase() || ''})`,
      Odometer: `${currentOdometer} km`,
      NextService: `${nextServiceOdometer} km`,
      Status: remainingKm < 0 ? `OVERDUE by ${Math.abs(remainingKm)} km` : `${remainingKm} km remaining`,
      Details: bodyText,
    },
    webhookExtra: {
      vehicleName: vehicle.name,
      currentOdometer,
      remainingKm,
    },
  })

  const { sentViaApi, needsActivation, apiMessage, provider } = dispatchResult

  // 2. Trigger native browser notification if enabled
  if (typeof window !== 'undefined' && 'Notification' in window) {
    if (Notification.permission === 'granted') {
      try {
        new Notification(subject, {
          body: `Odometer: ${currentOdometer} km | Next Service: ${nextServiceOdometer} km`,
          icon: '/icons/icon-192x192.png',
        })
      } catch (e) {
        // ignore
      }
    }
  }

  // 3. Record in audit history with real delivery status
  recordAlertSent(user?.uid || 'guest', { ...alertRecord, sentViaApi, provider })

  // 4. Clean User-Friendly In-App Notification Toast (never expose internal server/key wording to clients)
  if (sentViaApi) {
    toast.success(`Service alert email delivered to ${recipient}!`)
  } else if (needsActivation) {
    toast(
      `Check ${recipient} (Inbox/Spam) to confirm 1-time email activation, or tap "Tap to Mail" to send immediately.`,
      { icon: '✉️', duration: 6000 }
    )
  } else if (remainingKm <= 0) {
    toast(
      `🚨 Service Overdue (${Math.abs(remainingKm)} km). Tap "Tap to Mail" to email ${recipient}.`,
      { icon: '⚠️', duration: 6000 }
    )
  } else if (isManual) {
    toast(
      `Ready to send to ${recipient} — tap "Tap to Mail" to dispatch right now.`,
      { icon: '✉️', duration: 5000 }
    )
  }

  return {
    success: true,
    recipient,
    subject,
    bodyText,
    sentViaApi,
    needsActivation,
    apiMessage,
    provider,
    alertRecord,
  }
}

/**
 * Send 6-digit registration verification code to user's real email address
 */
export const sendVerificationCodeEmail = async (email, code, displayName = '') => {
  if (!email || !code) return { success: false, error: 'Email and code are required' }

  const recipientName = displayName || email.split('@')[0] || 'Driver'
  const subject = `Your FuelPulse Verification Code: ${code}`
  const bodyText = `Hello ${recipientName}, your FuelPulse verification code is ${code} (expires in 10 minutes).`
  const htmlBody = `<!DOCTYPE html>
<html lang="en">
<body style="margin:0;padding:24px 12px;background-color:#F4F0E2;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#1E293B;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:480px;background-color:#FFFDF8;border-radius:22px;border:1px solid #DFD7C4;overflow:hidden;">
          <tr>
            <td style="background:linear-gradient(135deg,#1E293B 0%,#3B6F94 100%);padding:22px 24px;text-align:center;">
              <div style="font-size:20px;font-weight:800;color:#FFFDF8;">FuelPulse</div>
              <div style="font-size:11px;color:#A6C8E2;margin-top:3px;">Email Verification</div>
            </td>
          </tr>
          <tr>
            <td style="padding:24px;text-align:center;">
              <p style="margin:0 0 14px;font-size:14px;color:#1E293B;">Hello <strong>${escapeHtml(recipientName)}</strong>, enter this code to verify your account:</p>
              <div style="display:inline-block;padding:14px 28px;border-radius:16px;background-color:#FAF7EE;border:2px solid #619DC6;font-family:ui-monospace,Menlo,monospace;font-size:28px;font-weight:900;letter-spacing:0.22em;color:#1E293B;">
                ${escapeHtml(code)}
              </div>
              <p style="margin:16px 0 0;font-size:12px;color:#486B8A;">Expires in 10 minutes.</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`

  const { sentViaApi, needsActivation, apiMessage, provider } = await dispatchEmailPayload({
    to: email,
    subject,
    text: bodyText,
    html: htmlBody,
    formSubmitFields: {
      'Verification Code': code,
      'Expires In': '10 Minutes',
      'Account Email': email,
      'User Name': recipientName,
      Instructions: `Enter code ${code} into FuelPulse to complete registration.`,
    },
    webhookExtra: {
      code,
      type: 'verification',
    },
  })

  // Record audit history in local storage
  try {
    const raw = localStorage.getItem('fuelpulse_sent_verification_emails')
    const history = raw ? JSON.parse(raw) : []
    const updated = [
      {
        email,
        code,
        sentAt: new Date().toISOString(),
        sentViaApi,
        provider,
      },
      ...history,
    ].slice(0, 20)
    localStorage.setItem('fuelpulse_sent_verification_emails', JSON.stringify(updated))
  } catch (e) {
    // ignore
  }

  return {
    success: true,
    sentViaApi,
    needsActivation,
    apiMessage,
    provider,
    email,
    code,
  }
}

/**
 * Helper to open user's webmail inbox in a new tab
 */
export const openEmailInbox = (email) => {
  if (email && email.toLowerCase().endsWith('@gmail.com')) {
    window.open('https://mail.google.com/mail/u/0/#inbox', '_blank')
  } else if (
    email &&
    (email.toLowerCase().endsWith('@outlook.com') ||
      email.toLowerCase().endsWith('@hotmail.com'))
  ) {
    window.open('https://outlook.live.com/mail/0/inbox', '_blank')
  } else if (email && email.toLowerCase().endsWith('@yahoo.com')) {
    window.open('https://mail.yahoo.com/', '_blank')
  } else {
    window.open(`mailto:${email}?subject=FuelPulse%20Verification`, '_blank')
  }
}

/**
 * Build direct Mailto & Gmail URLs (can be used on <a href> so mobile/desktop never popup-block)
 */
export const buildMailtoUrl = (recipient, subject, body) =>
  `mailto:${encodeURIComponent(recipient || '')}?subject=${encodeURIComponent(
    subject || ''
  )}&body=${encodeURIComponent(body || '')}`

export const buildGmailComposeUrl = (recipient, subject, body) =>
  `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(
    recipient || ''
  )}&su=${encodeURIComponent(subject || '')}&body=${encodeURIComponent(body || '')}`

/**
 * Helper to open user's default desktop/mobile email client pre-populated
 */
export const openMailClient = (recipient, subject, body) => {
  window.open(buildMailtoUrl(recipient, subject, body), '_blank')
}

/**
 * Helper to open Gmail web compose pre-populated
 */
export const openGmailCompose = (recipient, subject, body) => {
  window.open(buildGmailComposeUrl(recipient, subject, body), '_blank')
}

const MILESTONE_KEY_PREFIX = 'fuelpulse_milestone_alerts_'

export const getSentMilestoneHistory = (userId = 'guest') => {
  try {
    const raw = localStorage.getItem(`${MILESTONE_KEY_PREFIX}${userId}`)
    return raw ? JSON.parse(raw) : {}
  } catch {
    return {}
  }
}

const markMilestoneSent = (userId, milestoneId, payload) => {
  try {
    const existing = getSentMilestoneHistory(userId)
    existing[milestoneId] = { ...payload, sentAt: new Date().toISOString() }
    localStorage.setItem(`${MILESTONE_KEY_PREFIX}${userId}`, JSON.stringify(existing))
  } catch {
    // ignore storage errors
  }
}

const resolveCrossedMilestone = (remainingKm, customThresholdKm = 500) => {
  if (remainingKm <= 0) {
    return { stage: 'overdue', label: 'SERVICE OVERDUE' }
  }
  if (remainingKm <= 100) {
    return { stage: 'critical_100', label: '100 KM URGENT DEADLINE' }
  }
  if (remainingKm <= 250) {
    return { stage: 'warning_250', label: '250 KM SERVICE WARNING' }
  }
  const outerThreshold = Math.max(500, Number(customThresholdKm) || 500)
  if (remainingKm <= outerThreshold) {
    return { stage: `notice_${outerThreshold}`, label: `${outerThreshold} KM REMINDER` }
  }
  return null
}

/**
 * Multi-stage automatic mail evaluation triggered whenever odometer updates
 * (Log Ride, Add Fuel, Log Trip, or Edit Vehicle).
 * Fires silently at 500 km, 250 km, 100 km, and Overdue deadlines.
 */
export const checkAndTriggerServiceAlert = async (
  vehicle,
  newOdometer,
  user,
  lastRecord = null
) => {
  if (!vehicle || newOdometer === undefined || newOdometer === null) return null
  const uid = user?.uid || 'guest'

  const settings = getServiceAlertSettings(uid)
  if (!settings.enabled) return null

  // Resolve latest maintenance record automatically if caller didn't pass one
  let resolvedLastRecord = lastRecord
  if (!resolvedLastRecord && uid !== 'guest') {
    const cachedServices = getLocalCollection(uid, 'service_records')
      .filter((r) => r.vehicleId === vehicle.id)
    if (cachedServices.length > 0) {
      resolvedLastRecord = cachedServices[0]
    } else {
      try {
        const fetched = await getServiceRecords(uid, vehicle.id)
        resolvedLastRecord = fetched?.[0] || null
      } catch {
        resolvedLastRecord = null
      }
    }
  }

  const currentOdo = Number(newOdometer)
  const lastServiceOdo = Number(
    resolvedLastRecord?.odometer || vehicle.lastServiceOdometer || vehicle.initialOdometer || 0
  )
  const interval = Number(vehicle.serviceIntervalKm || 3000)
  const nextServiceOdo = Number(
    resolvedLastRecord?.nextServiceOdometer || (lastServiceOdo + interval)
  )
  const remainingKm = nextServiceOdo - currentOdo

  const milestone = resolveCrossedMilestone(remainingKm, settings.thresholdKm)
  if (!milestone) return null

  const milestoneId = `${vehicle.id}_${nextServiceOdo}_${milestone.stage}`
  const sentMap = getSentMilestoneHistory(uid)
  if (sentMap[milestoneId]) {
    // Already emailed automatically for this exact threshold stage in this service cycle
    return null
  }

  const res = await sendServiceAlertEmail({
    vehicle,
    currentOdometer: currentOdo,
    nextServiceOdometer: nextServiceOdo,
    remainingKm,
    status: remainingKm <= 0 ? 'overdue' : 'due_soon',
    milestoneLabel: milestone.label,
    stageKey: milestone.stage,
    user,
    isManual: false,
  })

  if (res?.sentViaApi) {
    markMilestoneSent(uid, milestoneId, {
      vehicleId: vehicle.id,
      vehicleName: vehicle.name,
      nextServiceOdo,
      remainingKm,
      stage: milestone.stage,
      label: milestone.label,
    })
  }

  return { ...res, milestone }
}

/**
 * Shared 1-line helper for Fuel, Trip, and Vehicle pages after an odometer change
 */
export const triggerServiceAlertByVehicleId = async (
  user,
  vehicleId,
  candidateOdometer,
  vehiclesList = []
) => {
  if (!user || !vehicleId || !candidateOdometer) return null
  const veh =
    vehiclesList.find((v) => v.id === vehicleId) ||
    (await getVehicle(user.uid, vehicleId).catch(() => null))
  if (!veh) return null
  return checkAndTriggerServiceAlert(veh, Number(candidateOdometer), user)
}
