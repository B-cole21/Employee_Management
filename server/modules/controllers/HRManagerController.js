const { AppError } = require('../core/AppError');

class HRManagerController {
  constructor(hrManagerService) {
    this.hrManagerService = hrManagerService;
  }

  handleError(res, err) {
    if (err instanceof AppError) {
      return res.status(err.statusCode).json({ success: false, message: err.message, code: err.code });
    }
    return res.status(500).json({ success: false, message: 'Server error' });
  }

  createEmployee = async (req, res) => {
    try {
      const data = await this.hrManagerService.createEmployee(req.user, req.body || {});
      return res.status(201).json({ success: true, data });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  updateEmployee = async (req, res) => {
    try {
      await this.hrManagerService.updateEmployee(req.user, req.params.empId, req.body || {});
      return res.json({ success: true });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  recordAttendance = async (req, res) => {
    try {
      const { empId, date, checkIn, checkOut, status } = req.body || {};
      await this.hrManagerService.recordAttendance(req.user, empId, date, checkIn, checkOut, status);
      return res.status(201).json({ success: true });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  updateAttendance = async (req, res) => {
    try {
      await this.hrManagerService.updateAttendance(req.user, req.params.attendanceId, req.body || {});
      return res.json({ success: true });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  deleteAttendance = async (req, res) => {
    try {
      await this.hrManagerService.deleteAttendance(req.user, req.params.id);
      return res.json({ success: true });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  submitAttendance = async (req, res) => {
    try {
      const { month, year, employeeIds } = req.body || {};
      const data = await this.hrManagerService.submitAttendance(req.user, month, year, employeeIds);
      return res.json({ success: true, data });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  getAttendanceWorkflow = async (req, res) => {
    try {
      const { month, year } = req.query || {};
      const data = await this.hrManagerService.getAttendanceWorkflow(req.user, month, year);
      return res.json({ success: true, data });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  getAttendanceReview = async (req, res) => {
    try {
      const { month, year, employeeId } = req.query || {};
      const data = await this.hrManagerService.getAttendanceReview(
        req.user,
        month,
        year,
        employeeId
      );
      return res.json({ success: true, data });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  getAttendanceReviewAll = async (req, res) => {
    try {
      const { month, year } = req.query || {};
      const data = await this.hrManagerService.getAttendanceReviewAll(req.user, month, year);
      return res.json({ success: true, data });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  approveAttendance = async (req, res) => {
    try {
      const { month, year, employeeIds } = req.body || {};
      const data = await this.hrManagerService.approveAttendance(req.user, month, year, employeeIds);
      return res.json({ success: true, data });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  approveLeave = async (req, res) => {
    try {
      await this.hrManagerService.approveLeave(req.user, req.params.leaveId);
      return res.json({ success: true });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  rejectLeave = async (req, res) => {
    try {
      await this.hrManagerService.rejectLeave(
        req.user,
        req.params.leaveId,
        (req.body || {}).reason || null
      );
      return res.json({ success: true });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  getClosedDays = async (req, res) => {
    try {
      const { yearMonth } = req.query || {};
      const data = await this.hrManagerService.getClosedDays(req.user, yearMonth);
      return res.json({ success: true, data });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  addClosedDay = async (req, res) => {
    try {
      const { date, title } = req.body || {};
      await this.hrManagerService.addClosedDay(req.user, date, title);
      return res.status(201).json({ success: true });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  removeClosedDay = async (req, res) => {
    try {
      await this.hrManagerService.removeClosedDay(req.user, req.params.date);
      return res.json({ success: true });
    } catch (err) {
      return this.handleError(res, err);
    }
  };
}

module.exports = HRManagerController;
