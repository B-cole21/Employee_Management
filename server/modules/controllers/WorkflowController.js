'use strict';

const { AppError } = require('../core/AppError');
const { normalizeAvatarFromMulterFile } = require('../core/avatarImage');

class WorkflowController {
  constructor(workflowService) {
    this.workflowService = workflowService;
  }

  handleError(res, err) {
    if (res.headersSent) {
      console.error('[WorkflowController] error after response sent:', err);
      return;
    }
    if (err instanceof AppError) {
      return res.status(err.statusCode).json({ success: false, message: err.message, code: err.code });
    }
    console.error('[WorkflowController]', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }

  submitEmployeeProfile = async (req, res) => {
    try {
      const body = req.body || {};
      const profileData = { ...body };
      if (req.file) {
        const avatar = await normalizeAvatarFromMulterFile(req.file);
        if (avatar) {
          profileData.avatar = avatar.buffer;
          profileData.avatar_mime = avatar.mime;
        }
      }
      const data = await this.workflowService.submitEmployeeProfile(req.user, profileData);
      return res.status(201).json({ success: true, data });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  getCredentialsQueue = async (req, res) => {
    try {
      const rows = await this.workflowService.getCredentialsQueue(req.user);
      return res.json({ success: true, data: Array.isArray(rows) ? rows : [] });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  assignCredentials = async (req, res) => {
    try {
      const data = await this.workflowService.assignCredentials(
        req.user,
        req.params.id,
        req.body || {}
      );
      return res.json({
        success: true,
        data: {
          id: Number(data.id),
          username: data.username,
          role: data.role,
        },
      });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

}

module.exports = WorkflowController;
