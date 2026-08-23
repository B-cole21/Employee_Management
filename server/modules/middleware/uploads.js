'use strict';

const path = require('path');
const fs = require('fs');
const multer = require('multer');

const uploadsRoot = path.join(__dirname, '../../uploads');
const leaveDocsDir = path.join(uploadsRoot, 'leave_docs');
const chatAttachDir = path.join(uploadsRoot, 'chat_attachments');

if (!fs.existsSync(leaveDocsDir)) fs.mkdirSync(leaveDocsDir, { recursive: true });
if (!fs.existsSync(chatAttachDir)) fs.mkdirSync(chatAttachDir, { recursive: true });

const avatarUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ok = ['image/jpeg', 'image/png', 'image/jpg', 'image/webp'];
    const allowed = ok.includes(file.mimetype);
    cb(allowed ? null : new Error('Profile photo must be JPEG, PNG, or WebP'), allowed);
  },
});

const chatAttachUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, chatAttachDir),
    filename: (_req, file, cb) =>
      cb(null, `${Date.now()}_${file.originalname.replace(/[^a-zA-Z0-9.\-_]/g, '_')}`),
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ok = [
      'image/jpeg', 'image/png', 'image/jpg', 'image/webp', 'image/gif',
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'text/plain',
    ];
    cb(ok.includes(file.mimetype) ? null : new Error('File type not allowed'), ok.includes(file.mimetype));
  },
});

const leaveAttachUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 6 },
  fileFilter: (_req, file, cb) => {
    const ok = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif'];
    cb(ok.includes(file.mimetype) ? null : new Error('Only photo files allowed (JPG, PNG, WebP, GIF)'), ok.includes(file.mimetype));
  },
});

module.exports = {
  uploadsRoot,
  leaveDocsDir,
  chatAttachDir,
  avatarUpload,
  chatAttachUpload,
  leaveAttachUpload,
};
