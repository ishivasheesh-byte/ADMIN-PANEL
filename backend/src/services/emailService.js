const nodemailer = require('nodemailer');
const prisma = require('../config/database');
const { buildEmailTemplate } = require('../templates/emailBuilder');

let transporter = null;

function initEmailService() {
  const host = process.env.SMTP_HOST;
  const port = parseInt(process.env.SMTP_PORT, 10) || 587;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;

  if (!host || !user || !pass) {
    console.log('SMTP credentials not configured. Emails will be logged only.');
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
    .then(() => console.log('SMTP connection verified'))
    .catch((err) => {
      console.error('SMTP verification failed:', err.message);
      transporter = null;
    });
}

async function sendEmail({ to, subject, html, text }) {
  if (!transporter) {
    console.log(`[Email - Logged] To: ${to} | Subject: ${subject}`);
    return { success: false, logged: true, error: 'SMTP not configured' };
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

    if (!recipientEmail) {
      results.totalFailed++;
      results.errors.push({ id, error: 'No email address' });

      await prisma.notificationLog.create({
        data: {
          type: channel,
          channel: 'email',
          recipientType: type,
          recipientId: id,
          recipientContact: null,
          title: subject,
          body: templateData.message || subject,
          status: 'failed',
          error: 'No email address',
          sentAt: new Date(),
        },
      });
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
        recipientId: id,
        recipientContact: recipientEmail,
        title: subject,
        body: templateData.message || subject,
        status: sendResult.success ? 'sent' : 'failed',
        error: sendResult.error || null,
        sentAt: sendResult.success ? new Date() : null,
      },
    });
  }

  return results;
}

module.exports = {
  initEmailService,
  sendEmail,
  sendBulkEmail,
};
