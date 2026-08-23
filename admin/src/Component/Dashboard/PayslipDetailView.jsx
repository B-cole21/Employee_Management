import React from 'react';
import { FaFileInvoiceDollar } from 'react-icons/fa';
import PayslipBreakdown from '../shared/PayslipBreakdown';

const PayslipDetailView = ({ payslip, employeeName }) => {
  if (!payslip) return null;

  const title = employeeName || payslip.employeeName || `Employee #${payslip.employeeId}`;
  const isFinalized =
    payslip.detailStatus === 'finalized' || payslip.payrollStatus === 'finalized';

  return (
    <div className="payslip-card">
      <div className="payslip-card-header">
        <FaFileInvoiceDollar />
        <span>Payslip — {title}</span>
        {isFinalized ? (
          <span className="payslip-status-badge payslip-status-badge--final">Complete</span>
        ) : (
          <span className="payslip-status-badge">Pending</span>
        )}
      </div>
      <div className="payslip-body">
        <PayslipBreakdown
          payslip={payslip}
          variant="admin"
          rowClassName="payslip-row"
          sectionClassName="payslip-section"
          sectionTitleClassName="payslip-section-title"
          subtotalClassName="payslip-row-subtotal"
          deductionClassName="payslip-deduction"
          netClassName="payslip-row net"
        />
      </div>
    </div>
  );
};

export default PayslipDetailView;
