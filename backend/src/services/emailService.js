const nodemailer = require('nodemailer');
const prisma = require('../config/database');
const { buildEmailTemplate } = require('../templates/emailBuilder');

let transporter = null;
let lastSmtpError = null;

function checkIsPlaceholder(user, pass) {
  if (!user || !pass) return true;
  const u = String(user).toLowerCase().trim();
  const p = String(pass).toLowerCase().trim();
  return (
    u.includes('example.com') ||
    u.includes('your-brevo') ||
    u.includes('change-me') ||
    u === 'xxx@smtp-brevo.com' ||
    u.startsWith('xxx') ||
    u.endsWith('-xxx') ||
    p.includes('your-brevo') ||
    p.includes('change-me') ||
    p === 'xsmtpsib-xxx' ||
    p === 'xxx' ||
    p.endsWith('-xxx')
  );
}

async function verifySmtpConnection() {
  const host = process.env.SMTP_HOST;
  const port = parseInt(process.env.SMTP_PORT, 10) || 587;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;

  if (!host || !user || !pass) {
    lastSmtpError = 'SMTP credentials not configured';
    return {
      configured: false,
      isPlaceholder: false,
      verified: false,
      error: 'SMTP_HOST, SMTP_USER, or SMTP_PASS is missing in .env',
    };
  }

  if (checkIsPlaceholder(user, pass)) {
    lastSmtpError = 'Placeholder credentials detected';
    return {
      configured: true,
      isPlaceholder: true,
      verified: false,
      error: 'SMTP credentials in .env are placeholder values (xxx). Please provide real Brevo credentials.',
    };
  }

  try {
    const testTransporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass },
      connectionTimeout: 8000,
      greetingTimeout: 5000,
    });
    await testTransporter.verify();
    transporter = testTransporter;
    lastSmtpError = null;
    return {
      configured: true,
      isPlaceholder: false,
      verified: true,
      host,
      port,
      from: process.env.EMAIL_FROM || user,
    };
  } catch (err) {
    lastSmtpError = err.message;
    return {
      configured: true,
      isPlaceholder: false,
      verified: false,
      error: err.message,
    };
  }
}

function initEmailService() {
  const host = process.env.SMTP_HOST;
  const port = parseInt(process.env.SMTP_PORT, 10) || 587;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;

  if (!host || !user || !pass) {
    console.log('SMTP credentials not configured in .env. Emails will be logged only.');
    return;
  }

  if (checkIsPlaceholder(user, pass)) {
    console.log('SMTP in .env has placeholder credentials (xxx@smtp-brevo.com / xsmtpsib-xxx). Real emails will NOT be delivered until real Brevo credentials are added.');
    lastSmtpError = 'Placeholder credentials in .env';
    return;
  }

  transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
    connectionTimeout: 10000,
    greetingTimeout: 5000,
  });

  transporter.verify()
    .then(() => {
      lastSmtpError = null;
      console.log('SMTP (Brevo) connection successfully verified! Real email delivery is active.');
    })
    .catch((err) => {
      lastSmtpError = err.message;
      console.error('SMTP (Brevo) verification failed:', err.message);
      transporter = null;
    });
}

function getSmtpStatus() {
  const host = process.env.SMTP_HOST;
  const port = parseInt(process.env.SMTP_PORT, 10) || 587;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const from = process.env.EMAIL_FROM || user;

  const isConfigured = Boolean(host && user && pass);
  const isPlaceholder = checkIsPlaceholder(user, pass);
  const isReady = Boolean(transporter && !isPlaceholder);

  let maskedUser = null;
  if (user) {
    const parts = user.split('@');
    if (parts.length === 2) {
      maskedUser = `${parts[0].slice(0, 3)}***@${parts[1]}`;
    } else {
      maskedUser = `${user.slice(0, 3)}***`;
    }
  }

  return {
    configured: isConfigured,
    isPlaceholder,
    ready: isReady,
    host: host || null,
    port,
    from: from || null,
    user: maskedUser,
    lastError: lastSmtpError,
    status: isReady
      ? 'connected'
      : isPlaceholder
      ? 'placeholder_credentials'
      : isConfigured
      ? 'authentication_failed'
      : 'not_configured',
    message: isReady
      ? 'Brevo SMTP is connected and active. Real emails will be delivered.'
      : isPlaceholder
      ? 'SMTP credentials in .env are placeholder values (xxx). Real emails cannot be sent until you put your real Brevo SMTP login and master key in backend/.env.'
      : isConfigured
      ? `SMTP credentials configured but Brevo connection failed: ${lastSmtpError || 'Authentication failed'}`
      : 'SMTP not configured in .env. Emails will be logged to console only.',
  };
}

async function sendEmail({ to, subject, html, text }) {
  const host = process.env.SMTP_HOST;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;

  if (checkIsPlaceholder(user, pass) || !host || !user || !pass) {
    console.log(`[Email - Logged Only (Brevo Placeholder Credentials)] To: ${to} | Subject: ${subject}`);
    return {
      success: false,
      logged: true,
      error: 'Brevo SMTP credentials in .env are placeholders (xxx). Real emails cannot be delivered until valid Brevo SMTP credentials are provided in backend/.env.',
    };
  }

  if (!transporter) {
    const verifyRes = await verifySmtpConnection();
    if (!verifyRes.verified) {
      console.log(`[Email - Failed Connection] To: ${to} | Subject: ${subject} | Error: ${verifyRes.error}`);
      return { success: false, logged: true, error: verifyRes.error };
    }
  }

  const from = process.env.EMAIL_FROM || process.env.SMTP_USER;

  try {
    const info = await transporter.sendMail({ from, to, subject, html, text });
    return { success: true, messageId: info.messageId };
  } catch (error) {
    console.error('Email send error:', error.message);
    return { success: false, error: error.message };
  }
}

async function sendBulkEmail({ recipients, subject, templateName, templateData = {}, channel = 'email' }) {
  const results = { totalSent: 0, totalFailed: 0, errors: [] };

  const html = buildEmailTemplate(templateName, templateData);

  for (const recipient of recipients) {
    const { id, type, email: recipientEmail } = recipient;
    const recipientIdStr = id != null ? String(id) : null;

    if (!recipientEmail) {
      results.totalFailed++;
      results.errors.push({ id, error: 'No email address' });

      await prisma.notificationLog.create({
        data: {
          type: channel,
          channel: 'email',
          recipientType: type,
          recipientId: recipientIdStr,
          recipientContact: null,
          title: subject,
          body: templateData.message || subject,
          status: 'failed',
          error: 'No email address',
          sentAt: new Date(),
        },
      }).catch((e) => console.error('[NotificationLog] Failed to log missing email:', e.message));
      continue;
    }

    const sendResult = await sendEmail({ to: recipientEmail, subject, html });

    if (sendResult.success) {
      results.totalSent++;
    } else {
      results.totalFailed++;
      results.errors.push({ id, error: sendResult.error });
    }

    await prisma.notificationLog.create({
      data: {
        type: channel,
        channel: 'email',
        recipientType: type,
        recipientId: recipientIdStr,
        recipientContact: recipientEmail,
        title: subject,
        body: templateData.message || subject,
        status: sendResult.success ? 'sent' : 'failed',
        error: sendResult.error || null,
        sentAt: sendResult.success ? new Date() : null,
      },
    }).catch((e) => console.error('[NotificationLog] Failed to log email result:', e.message));
  }

  return results;
}

module.exports = {
  initEmailService,
  sendEmail,
  sendBulkEmail,
  getSmtpStatus,
  verifySmtpConnection,
};

