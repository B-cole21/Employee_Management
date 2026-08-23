'use strict';

/**
 * ApprovalCertificateService
 * Generates a PNG approval certificate using node-canvas.
 * Returns a Buffer that can be sent directly as a download.
 */

const { createCanvas } = require('canvas');

// ── Helpers ───────────────────────────────────────────────────────────────────

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = String(text).split(' ');
  let line = '';
  let currentY = y;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, currentY);
      line = word;
      currentY += lineHeight;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, x, currentY);
  return currentY + lineHeight;
}

function drawRoundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

// ── Main generator ────────────────────────────────────────────────────────────

/**
 * @param {object} opts
 * @param {string} opts.employeeName
 * @param {number} opts.employeeId
 * @param {string} opts.leaveType        e.g. "PAID"
 * @param {string} opts.startDate        "YYYY-MM-DD"
 * @param {string} opts.endDate          "YYYY-MM-DD"
 * @param {number} opts.totalDays
 * @param {string} opts.reason
 * @param {string} opts.status           "approved" | "rejected"
 * @param {object} opts.signature        parsed approval_signature JSON
 * @param {string} opts.approvedAt       ISO timestamp
 * @returns {Buffer}  PNG image buffer
 */
function generateCertificate(opts) {
  const {
    employeeName, employeeId, leaveType, startDate, endDate,
    totalDays, reason, status, signature, approvedAt,
  } = opts;

  const W = 800, H = 560;
  const canvas = createCanvas(W, H);
  const ctx    = canvas.getContext('2d');

  const isApproved = status === 'approved';
  const accentColor = isApproved ? '#16a34a' : '#dc2626';
  const accentLight = isApproved ? '#dcfce7' : '#fee2e2';
  const accentMid   = isApproved ? '#86efac' : '#fca5a5';

  // ── Background ──────────────────────────────────────────────────────────────
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);

  // Top accent bar
  ctx.fillStyle = accentColor;
  ctx.fillRect(0, 0, W, 8);

  // Subtle grid pattern
  ctx.strokeStyle = '#f1f5f9';
  ctx.lineWidth = 1;
  for (let x = 0; x < W; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
  for (let y = 0; y < H; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }

  // Card background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, W, H);

  // Re-draw white card with shadow effect
  ctx.shadowColor = 'rgba(0,0,0,0.08)';
  ctx.shadowBlur  = 0;
  ctx.fillStyle   = '#ffffff';
  ctx.fillRect(40, 40, W - 80, H - 80);
  ctx.shadowBlur  = 0;

  // Left accent stripe
  ctx.fillStyle = accentColor;
  ctx.fillRect(40, 40, 6, H - 80);

  // ── Header ──────────────────────────────────────────────────────────────────
  ctx.fillStyle = '#0f172a';
  ctx.font      = 'bold 13px sans-serif';
  ctx.fillText('EMPLOYEE MANAGEMENT SYSTEM', 70, 80);

  ctx.fillStyle = '#94a3b8';
  ctx.font      = '11px sans-serif';
  ctx.fillText('Leave Request Certificate', 70, 98);

  // Status stamp (top-right)
  const stampText = isApproved ? '✓  APPROVED' : '✗  REJECTED';
  const stampW = 140, stampH = 44;
  const stampX = W - 40 - stampW - 10;
  const stampY = 55;

  drawRoundRect(ctx, stampX, stampY, stampW, stampH, 8);
  ctx.fillStyle = accentLight;
  ctx.fill();
  ctx.strokeStyle = accentColor;
  ctx.lineWidth   = 2;
  ctx.stroke();

  ctx.fillStyle = accentColor;
  ctx.font      = 'bold 15px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(stampText, stampX + stampW / 2, stampY + 28);
  ctx.textAlign = 'left';

  // Divider
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth   = 1;
  ctx.beginPath();
  ctx.moveTo(70, 112); ctx.lineTo(W - 50, 112);
  ctx.stroke();

  // ── Employee info ────────────────────────────────────────────────────────────
  let y = 140;
  const col1 = 70, col2 = 420;
  const labelColor = '#64748b', valueColor = '#0f172a';

  const field = (label, value, cx, cy) => {
    ctx.fillStyle = labelColor;
    ctx.font      = '10px sans-serif';
    ctx.fillText(label.toUpperCase(), cx, cy);
    ctx.fillStyle = valueColor;
    ctx.font      = 'bold 13px sans-serif';
    ctx.fillText(String(value || '—'), cx, cy + 16);
  };

  field('Employee Name', employeeName,       col1, y);
  field('Employee ID',  `#${employeeId}`,    col2, y);

  y += 50;
  field('Leave Type',   leaveType,           col1, y);
  field('Total Days',   `${totalDays} day${totalDays !== 1 ? 's' : ''}`, col2, y);

  y += 50;
  field('Start Date',   startDate,           col1, y);
  field('End Date',     endDate,             col2, y);

  y += 50;
  // Reason (may wrap)
  ctx.fillStyle = labelColor;
  ctx.font      = '10px sans-serif';
  ctx.fillText('REASON', col1, y);
  ctx.fillStyle = valueColor;
  ctx.font      = 'bold 12px sans-serif';
  wrapText(ctx, reason || '—', col1, y + 16, W - col1 - 50, 18);

  // ── Approval signature block ─────────────────────────────────────────────────
  const sigY = H - 40 - 110;

  drawRoundRect(ctx, 70, sigY, W - 120, 100, 10);
  ctx.fillStyle = accentLight;
  ctx.fill();
  ctx.strokeStyle = accentMid;
  ctx.lineWidth   = 1.5;
  ctx.stroke();

  // Signature title
  ctx.fillStyle = accentColor;
  ctx.font      = 'bold 11px sans-serif';
  ctx.fillText(isApproved ? '✅  APPROVAL SIGNATURE' : '❌  REJECTION SIGNATURE', 86, sigY + 22);

  // Signature fields
  const sigFields = [
    ['HR Manager',  signature?.hr_name     || '—'],
    ['HR ID',       `#${signature?.hr_id || '—'}`],
    ['Username',    signature?.hr_username || '—'],
    ['Timestamp',   approvedAt ? new Date(approvedAt).toLocaleString() : '—'],
    ['Signature ID', signature?.signature_id || '—'],
    ['Status',      signature?.status || status?.toUpperCase() || '—'],
  ];

  const sigCol1 = 86, sigCol2 = 310, sigCol3 = 530;
  const sigRow1 = sigY + 44, sigRow2 = sigY + 76;

  const sigField = (label, value, cx, cy) => {
    ctx.fillStyle = '#64748b';
    ctx.font      = '9px sans-serif';
    ctx.fillText(label.toUpperCase(), cx, cy);
    ctx.fillStyle = '#0f172a';
    ctx.font      = 'bold 11px sans-serif';
    // Truncate long values
    const maxW = 200;
    let v = String(value);
    while (v.length > 4 && ctx.measureText(v).width > maxW) v = v.slice(0, -1);
    if (v !== String(value)) v += '…';
    ctx.fillText(v, cx, cy + 14);
  };

  sigField(sigFields[0][0], sigFields[0][1], sigCol1, sigRow1);
  sigField(sigFields[1][0], sigFields[1][1], sigCol2, sigRow1);
  sigField(sigFields[2][0], sigFields[2][1], sigCol3, sigRow1);
  sigField(sigFields[3][0], sigFields[3][1], sigCol1, sigRow2);
  sigField(sigFields[4][0], sigFields[4][1], sigCol2, sigRow2);
  sigField(sigFields[5][0], sigFields[5][1], sigCol3, sigRow2);

  // ── Footer ───────────────────────────────────────────────────────────────────
  ctx.fillStyle = '#94a3b8';
  ctx.font      = '9px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(
    `Generated on ${new Date().toLocaleString()} · This is an official document generated by the Employee Management System`,
    W / 2, H - 48
  );
  ctx.textAlign = 'left';

  return canvas.toBuffer('image/png');
}

module.exports = { generateCertificate };
