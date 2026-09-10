const baseLayout = (title, bodyContent) => `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title}</title>
  <style>
    body { margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #f4f4f7; color: #333; }
    .container { max-width: 600px; margin: 0 auto; background: #fff; }
    .header { background: #6C63FF; padding: 24px 32px; text-align: center; }
    .header h1 { color: #fff; margin: 0; font-size: 22px; font-weight: 600; }
    .body { padding: 32px; }
    .body p { line-height: 1.6; margin: 0 0 16px; font-size: 15px; }
    .btn { display: inline-block; padding: 12px 28px; background: #6C63FF; color: #fff !important; text-decoration: none; border-radius: 6px; font-weight: 600; margin: 16px 0; }
    .footer { padding: 20px 32px; background: #f9f9fb; text-align: center; font-size: 12px; color: #999; border-top: 1px solid #eee; }
    .code { font-size: 28px; letter-spacing: 6px; font-weight: 700; color: #6C63FF; text-align: center; padding: 16px; background: #f4f4f7; border-radius: 8px; margin: 16px 0; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header"><h1>Torkk</h1></div>
    <div class="body">${bodyContent}</div>
    <div class="footer">
      Torkk Women-Only Ride Hailing &copy; ${new Date().getFullYear()}<br>
      This is an automated message, please do not reply.
    </div>
  </div>
</body>
</html>`;

const templates = {
  welcome: (data) => `
    <h2 style="margin-top:0">Welcome to Torkk, ${data.name || 'there'}!</h2>
    <p>We're excited to have you on board. Torkk provides safe, women-only ride hailing for our community.</p>
    <p>Your account has been created successfully. You can now start booking rides through the app.</p>
    ${data.ctaUrl ? `<a href="${data.ctaUrl}" class="btn">Open Torkk</a>` : ''}
  `,

  ride_receipt: (data) => `
    <h2 style="margin-top:0">Ride Receipt</h2>
    <p>Hi ${data.name || 'there'},</p>
    <p>Your ride has been completed successfully.</p>
    <p><strong>Ride #:</strong> ${data.rideNumber || 'N/A'}</p>
    <p><strong>From:</strong> ${data.pickup || 'N/A'}</p>
    <p><strong>To:</strong> ${data.dropoff || 'N/A'}</p>
    <p><strong>Amount:</strong> &#8377;${data.amount || '0.00'}</p>
    ${data.rating ? `<p><strong>Your Rating:</strong> ${'&#9733;'.repeat(data.rating)}</p>` : ''}
  `,

  otp: (data) => `
    <h2 style="margin-top:0">Your Verification Code</h2>
    <p>Hi ${data.name || 'there'},</p>
    <p>Use the following code to verify your account:</p>
    <div class="code">${data.otp || '------'}</div>
    <p>This code expires in ${data.expiresIn || '10 minutes'}. Do not share this code with anyone.</p>
  `,

  broadcast: (data) => `
    <h2 style="margin-top:0">${data.title || 'Update from Torkk'}</h2>
    <p>${(data.message || '').replace(/\n/g, '<br>')}</p>
    ${data.ctaUrl ? `<a href="${data.ctaUrl}" class="btn">${data.ctaLabel || 'Learn More'}</a>` : ''}
  `,

  ride_update: (data) => `
    <h2 style="margin-top:0">Ride Update</h2>
    <p>Hi ${data.name || 'there'},</p>
    <p>${data.message || 'Your ride status has been updated.'}</p>
    ${data.driverName ? `<p><strong>Driver:</strong> ${data.driverName}</p>` : ''}
    ${data.vehicle ? `<p><strong>Vehicle:</strong> ${data.vehicle}</p>` : ''}
  `,

  password_reset: (data) => `
    <h2 style="margin-top:0">Reset Your Password</h2>
    <p>Hi ${data.name || 'there'},</p>
    <p>We received a request to reset your password. Use the code below:</p>
    <div class="code">${data.otp || data.code || '------'}</div>
    <p>If you didn't request this, please ignore this email.</p>
  `,

  driver_approved: (data) => `
    <h2 style="margin-top:0">Application Approved!</h2>
    <p>Hi ${data.name || 'there'},</p>
    <p>Congratulations! Your driver application has been approved. You can now start accepting rides on the Torkk platform.</p>
    ${data.ctaUrl ? `<a href="${data.ctaUrl}" class="btn">Start Driving</a>` : ''}
  `,

  driver_rejected: (data) => `
    <h2 style="margin-top:0">Application Update</h2>
    <p>Hi ${data.name || 'there'},</p>
    <p>Unfortunately, your driver application was not approved at this time.</p>
    ${data.reason ? `<p><strong>Reason:</strong> ${data.reason}</p>` : ''}
    <p>You may re-apply after addressing the issues mentioned above.</p>
  `,

  support_reply: (data) => `
    <h2 style="margin-top:0">Support Ticket Reply</h2>
    <p>Hi ${data.name || 'there'},</p>
    <p>There's a new reply on your support ticket <strong>${data.ticketNumber || ''}</strong>:</p>
    <p style="padding:12px 16px;background:#f4f4f7;border-left:3px solid #6C63FF;margin:16px 0;font-style:italic;">
      "${data.replyMessage || ''}"
    </p>
    ${data.ctaUrl ? `<a href="${data.ctaUrl}" class="btn">View Ticket</a>` : ''}
  `,

  custom: (data) => `
    <h2 style="margin-top:0">${data.title || 'Notification'}</h2>
    <p>${(data.message || '').replace(/\n/g, '<br>')}</p>
    ${data.ctaUrl ? `<a href="${data.ctaUrl}" class="btn">${data.ctaLabel || 'View'}</a>` : ''}
  `,
};

function buildEmailTemplate(templateName, data = {}) {
  const templateFn = templates[templateName] || templates.custom;
  const body = templateFn(data);
  return baseLayout(data.title || 'Torkk', body);
}

module.exports = { buildEmailTemplate, templates };
