'use client';

import React from 'react';
import HRAttendanceShell from '@/components/hr-attendance/HRAttendanceShell';
import HolidaysModule from '@/components/hr-attendance/HolidaysModule';

export default function HRHolidaysPage() {
  return (
    <HRAttendanceShell title="Holidays" showMonthPicker={false} inlineFilters={true}>
      {({ employees, selectedYear, selectedMonthIdx, onSaved, monthPickerControl }) => (
        <HolidaysModule
          employees={employees}
          selectedYear={selectedYear}
          selectedMonthIdx={selectedMonthIdx}
          onSaved={onSaved}
          monthPickerControl={monthPickerControl}
        />
      )}
    </HRAttendanceShell>
  );
}
