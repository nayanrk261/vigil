const nodemailer = require('nodemailer');

let developmentTransporter;

async function getTransporter() {
  if (process.env.NODE_ENV !== 'production') {
    if (!developmentTransporter) {
      const mailtrapHost = process.env.MAILTRAP_HOST;
      if (mailtrapHost) {
        developmentTransporter = nodemailer.createTransport({
          host: mailtrapHost,
          port: Number(process.env.MAILTRAP_PORT) || 2525,
          secure: process.env.MAILTRAP_SECURE === 'true',
          auth: {
            user: process.env.MAILTRAP_USER,
            pass: process.env.MAILTRAP_PASS,
          },
        });
      } else {
        developmentTransporter = nodemailer.createTransport(await nodemailer.createTestAccount().then((account) => ({
          host: 'smtp.ethereal.email',
          port: 587,
          secure: false,
          auth: { user: account.user, pass: account.pass },
        })));
      }
    }
    return developmentTransporter;
  }

  if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) {
    throw new Error('Production SMTP settings are incomplete');
  }

  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT) || 587,
    secure: process.env.SMTP_SECURE === 'true',
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
}

function formatMessage(payload) {
  const { event, incident, service, project } = payload;
  const actorLine = incident.actor?.email ? `Actor: ${incident.actor.email}\n` : '';
  return [
    `Event: ${event}`,
    `Incident: ${incident.title}`,
    `Status: ${incident.status}`,
    `Severity: ${incident.severity}`,
    `Service: ${service.name} (${service.url})`,
    `Project: ${project.name}`,
    `Opened: ${incident.openedAt}`,
    actorLine.trimEnd(),
  ]
    .filter(Boolean)
    .join('\n');
}

async function sendEmail(target, payload) {
  const transporter = await getTransporter();
  const info = await transporter.sendMail({
    from: process.env.SMTP_FROM || 'Vigil Alerts <alerts@vigil.local>',
    to: target,
    subject: `Vigil ${payload.event}: ${payload.incident.title}`,
    text: formatMessage(payload),
  });
  const previewUrl = process.env.NODE_ENV === 'production' ? undefined : nodemailer.getTestMessageUrl(info);
  return { messageId: info.messageId, previewUrl };
}

function resetDevelopmentTransporter() {
  developmentTransporter = undefined;
}

module.exports = {
  formatMessage,
  resetDevelopmentTransporter,
  sendEmail,
};
