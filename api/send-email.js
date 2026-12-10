/**
 * Vercel Serverless Function for sending transactional FuelPulse emails
 * (Service Alerts & Verification Codes) via Brevo (`BREVO_API_KEY`) or Resend (`RESEND_API_KEY`).
 * Zero external npm dependencies.
 */
let cachedBrevoSender = null

const resolveBrevoSender = async (brevoKey, fallbackEmail) => {
  if (process.env.BREVO_SENDER_EMAIL) return process.env.BREVO_SENDER_EMAIL
  if (cachedBrevoSender) return cachedBrevoSender
  try {
    const accResp = await fetch('https://api.brevo.com/v3/account', {
      headers: { 'api-key': brevoKey, Accept: 'application/json' },
    })
    if (accResp.ok) {
      const acc = await accResp.json().catch(() => null)
      if (acc?.email) {
        cachedBrevoSender = acc.email
        return cachedBrevoSender
      }
    }
  } catch {
    // ignore lookup failure and use fallback
  }
  return fallbackEmail
}

export default async function handler(req, res) {
  const resendKey = process.env.RESEND_API_KEY
  const brevoKey = process.env.BREVO_API_KEY

  if (req.method === 'GET') {
    return res.status(200).json({
      configured: Boolean(resendKey || brevoKey),
      provider: brevoKey ? 'brevo' : resendKey ? 'resend' : null,
    })
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' })
  }

  try {
    const { to, subject, text, html } = req.body || {}
    if (!to || !subject || (!text && !html)) {
      return res.status(400).json({ ok: false, error: 'Missing to, subject, or message body' })
    }

    if (!resendKey && !brevoKey) {
      return res.status(200).json({
        ok: false,
        configured: false,
        reason: 'Email service key (BREVO_API_KEY or RESEND_API_KEY) is not configured on the server.',
      })
    }

    // 1. Brevo if configured (free 300/day to any Gmail/Inbox without custom domain)
    if (brevoKey) {
      const senderEmail = await resolveBrevoSender(brevoKey, to)
      const resp = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'api-key': brevoKey,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          sender: { name: 'FuelPulse Alerts', email: senderEmail },
          to: [{ email: to }],
          subject,
          textContent: text || subject,
          ...(html ? { htmlContent: html } : {}),
        }),
      })
      const data = await resp.json().catch(() => ({}))
      if (resp.ok) {
        return res.status(200).json({ ok: true, configured: true, provider: 'brevo', id: data?.messageId })
      }
      if (!resendKey) {
        return res.status(200).json({
          ok: false,
          configured: true,
          provider: 'brevo',
          error: data?.message || 'Brevo delivery failed',
        })
      }
    }

    // 3. Resend fallback / primary
    const fromAddress = process.env.RESEND_FROM_EMAIL || 'FuelPulse <onboarding@resend.dev>'
    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromAddress,
        to: [to],
        subject,
        text: text || subject,
        ...(html ? { html } : {}),
      }),
    })

    const data = await resp.json().catch(() => ({}))
    if (!resp.ok) {
      return res.status(200).json({
        ok: false,
        configured: true,
        provider: 'resend',
        error: data?.message || 'Resend delivery failed',
      })
    }

    return res.status(200).json({ ok: true, configured: true, provider: 'resend', id: data?.id })
  } catch (err) {
    return res.status(200).json({ ok: false, error: err?.message || 'Dispatch failed' })
  }
}
