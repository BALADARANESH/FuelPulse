/**
 * Vercel Serverless Function for sending transactional FuelPulse emails
 * (Service Alerts & Verification Codes).
 * Supports Resend (`RESEND_API_KEY`) or Brevo (`BREVO_API_KEY`, free 300/day to any recipient)
 * with zero external npm dependencies.
 */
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

  if (!resendKey && !brevoKey) {
    return res.status(200).json({
      ok: false,
      configured: false,
      reason: 'Add BREVO_API_KEY or RESEND_API_KEY in Vercel Environment Variables to send automated emails.',
    })
  }

  try {
    const { to, subject, text } = req.body || {}
    if (!to || !subject || !text) {
      return res.status(400).json({ ok: false, error: 'Missing to, subject, or text' })
    }

    // 1. Prefer Brevo if configured (free 300/day to any Gmail/Inbox without custom domain)
    if (brevoKey) {
      const senderEmail = process.env.BREVO_SENDER_EMAIL || to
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
          textContent: text,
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

    // 2. Resend fallback / primary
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
        text,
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
