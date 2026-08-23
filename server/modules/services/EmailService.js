'use strict';

const nodemailer = require('nodemailer');

let transporter = null;

function getTransporter() {
  if (transporter) return transporter;
  const {
    SMTP_HOST,
    SMTP_PORT,
    SMTP_USER,
    SMTP_PASS,
    SMTP_FROM,
  } = require('../../config');

  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) {
    console.warn('[EmailService] SMTP not configured. Emails will be logged to console only.');
    return null;
  }

  transporter = nodemailer.createTransport({
    host: SMTP_HOST,
    port: Number(SMTP_PORT) || 587,
    secure: Number(SMTP_PORT) === 465,
    auth: { user: SMTP_USER, pass: SMTP_PASS },
  });

  return transporter;
}

async function sendEmail({ to, subject, html }) {
  const { SMTP_FROM, isProduction } = require('../../config');
  const transport = getTransporter();

  if (!transport) {
    console.log(`[EmailService] [${isProduction ? 'PROD' : 'DEV'}] To: ${to}`);
    console.log(`[EmailService] Subject: ${subject}`);
    console.log(`[EmailService] Body: ${html.replace(/<[^>]+>/g, ' ').slice(0, 500)}`);
    return { sent: false, logged: true };
  }

  try {
    const info = await transport.sendMail({
      from: SMTP_FROM || SMTP_USER,
      to,
      subject,
      html,
    });
    console.log(`[EmailService] Email sent to ${to}: ${info.messageId}`);
    return { sent: true, messageId: info.messageId };
  } catch (err) {
    console.error(`[EmailService] Failed to send email to ${to}:`, err.message);
    throw err;
  }
}

function sendOtpEmail(to, otp) {
  const subject = 'Password Reset OTP — Employee Management System';
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto;">
      <h2 style="color: #6366f1;">Password Reset</h2>
      <p>You requested to reset your password. Use the OTP below:</p>
      <div style="text-align: center; padding: 24px; background: #f0f0ff; border-radius: 12px; margin: 20px 0;">
        <span style="font-size: 36px; font-weight: 800; letter-spacing: 8px; color: #4f46e5;">${otp}</span>
      </div>
      <p>This OTP expires in 10 minutes. If you didn't request this, ignore this email.</p>
      <hr style="border: none; border-top: 1px solid #e2e8f0;" />
      <p style="color: #94a3b8; font-size: 12px;">Employee Management System</p>
    </div>
  `;
  return sendEmail({ to, subject, html });
}

module.exports = { sendEmail, sendOtpEmail };
