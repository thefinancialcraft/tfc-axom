'use client';

import React from 'react';
import HRAttendanceShell from '@/components/hr-attendance/HRAttendanceShell';
import PayrollModule from '@/components/hr-attendance/PayrollModule';

export default function HRPayrollPage() {
  return (
    <HRAttendanceShell title="Payroll">
      {({ employees, selectedYear, selectedMonthIdx, onSaved }) => (
        <PayrollModule
          employees={employees}
          selectedYear={selectedYear}
          selectedMonthIdx={selectedMonthIdx}
          onSaved={onSaved}
        />
      )}
    </HRAttendanceShell>
  );
}
