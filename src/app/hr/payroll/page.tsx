'use client';

import React from 'react';
import HRAttendanceShell from '@/components/hr-attendance/HRAttendanceShell';
import PayrollModule from '@/components/hr-attendance/PayrollModule';

export default function HRPayrollPage() {
  return (
    <HRAttendanceShell title="Payroll" showMonthPicker={false} inlineFilters={true}>
      {({ employees, selectedYear, selectedMonthIdx, onSaved, filterControls, monthPickerControl }) => (
        <PayrollModule
          employees={employees}
          selectedYear={selectedYear}
          selectedMonthIdx={selectedMonthIdx}
          onSaved={onSaved}
          filterControls={filterControls}
          monthPickerControl={monthPickerControl}
        />
      )}
    </HRAttendanceShell>
  );
}
