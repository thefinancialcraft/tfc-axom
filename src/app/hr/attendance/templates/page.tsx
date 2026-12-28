'use client';

import React from 'react';
import HRAttendanceShell from '@/components/hr-attendance/HRAttendanceShell';
import TemplatesModule from '@/components/hr-attendance/TemplatesModule';

export default function HRTemplatesPage() {
  return (
    <HRAttendanceShell title="Templates" showMonthPicker={false}>
      {({ employees, onSaved }) => (
        <TemplatesModule employees={employees} onSaved={onSaved} />
      )}
    </HRAttendanceShell>
  );
}
