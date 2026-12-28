'use client';

import React from 'react';
import HRAttendanceShell from '@/components/hr-attendance/HRAttendanceShell';
import LeavesModule from '@/components/hr-attendance/LeavesModule';

export default function HRLeavesPage() {
  return (
    <HRAttendanceShell title="Leaves" showMonthPicker={false} inlineFilters={true}>
      {({ employees, selectedYear, selectedMonthIdx, onSaved, filterControls, monthPickerControl }) => (
        <LeavesModule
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
