'use client';

import React, { useEffect, useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { Pencil, ChevronLeft, ChevronRight, Calendar, X, RotateCcw, Activity, AlertTriangle, BarChart3 } from 'lucide-react';
import { EmployeeProfile, HRModal, SubTabBar, MONTH_NAMES, SHORT_MONTHS, formatTime } from './types';

interface DailyActivity {
  id: string;
  user_id: string;
  date: string;
  checkin_time: string | null;
  check_out_time: string | null;
  punch_mode: string | null;
  checkin_status: string | null;
  final_status: string | null;
  decision: string | null;
  reason: string | null;
}

interface MonthlySummaryRow {
  id: string;
  user_id: string;
  user_name: string | null;
  total_presents: number;
  total_lates: number;
  total_half_days: number;
  total_absents: number;
  final_payable_days: number;
}

export default function OverviewModule({
  employees,
  selectedDate,
  onDateChange,
  selectedYear,
  selectedMonthIdx,
  onSaved,
  leftSlot,
}: {
  employees: EmployeeProfile[];
  selectedDate: string;
  onDateChange: (d: string) => void;
  selectedYear: number;
  selectedMonthIdx: number;
  onSaved: (msg: string) => void;
  leftSlot?: React.ReactNode;
}) {
  const router = useRouter();
  const [subTab, setSubTab] = useState<string>('live');
  const [dailyRows, setDailyRows] = useState<DailyActivity[]>([]);
  const [summaryRows, setSummaryRows] = useState<MonthlySummaryRow[]>([]);
  const [timingMap, setTimingMap] = useState<Map<string, string>>(new Map());
  const [holidayTemplates, setHolidayTemplates] = useState<Array<{ name: string; branch: string | null }>>([]);
  const [loading, setLoading] = useState(true);

  // Override Modal State
  const [editEmp, setEditEmp] = useState<EmployeeProfile | null>(null);
  const [editStatus, setEditStatus] = useState('On Time');
  const [editReason, setEditReason] = useState('');

  // Range Stepper + Custom Calendar Modal State (0=Today, 1=Yesterday, 2=Last Week, 3=Current Month, 4=Last Month, 5+=Older Months)
  const todayObj = new Date();
  const pad2 = (n: number) => String(n).padStart(2, '0');
  const toISO = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  const todayISO = toISO(todayObj);

  const [stepIndex, setStepIndex] = useState<number>(0);
  const [customDate, setCustomDate] = useState<string | null>(null);
  const [calOpen, setCalOpen] = useState(false);
  const [calYear, setCalYear] = useState(todayObj.getFullYear());
  const [calMonth, setCalMonth] = useState(todayObj.getMonth());

  const activeRange = useMemo(() => {
    if (customDate) {
      const d = new Date(`${customDate}T00:00:00`);
      return {
        label: `${pad2(d.getDate())} ${SHORT_MONTHS[d.getMonth()]}`,
        start: customDate,
        end: customDate,
        isSingleDay: true,
      };
    }
    if (stepIndex === 0) {
      return { label: 'Today', start: todayISO, end: todayISO, isSingleDay: true };
    }
    if (stepIndex === 1) {
      const y = new Date(todayObj);
      y.setDate(todayObj.getDate() - 1);
      const s = toISO(y);
      return { label: 'Yesterday', start: s, end: s, isSingleDay: true };
    }
    if (stepIndex === 2) {
      const startD = new Date(todayObj);
      startD.setDate(todayObj.getDate() - 6);
      return { label: 'Last Week', start: toISO(startD), end: todayISO, isSingleDay: false };
    }

    const monthsBack = stepIndex - 3;
    const target = new Date(todayObj.getFullYear(), todayObj.getMonth() - monthsBack, 1);
    const yr = target.getFullYear();
    const mo = target.getMonth();
    const lastDay = new Date(yr, mo + 1, 0).getDate();
    const start = `${yr}-${pad2(mo + 1)}-01`;
    const end = `${yr}-${pad2(mo + 1)}-${pad2(lastDay)}`;
    const label =
      monthsBack === 0
        ? 'Current Month'
        : monthsBack === 1
        ? 'Last Month'
        : `${SHORT_MONTHS[mo]} ${String(yr).slice(-2)}`;

    return { label, start, end, isSingleDay: false };
  }, [stepIndex, customDate, todayISO]);

  const isTodaySelected = !customDate && stepIndex === 0;

  const handlePrevStep = () => {
    setCustomDate(null);
    setStepIndex((s) => s + 1);
  };
  const handleNextStep = () => {
    setCustomDate(null);
    setStepIndex((s) => Math.max(0, s - 1));
  };

  useEffect(() => {
    if (activeRange.isSingleDay) {
      onDateChange(activeRange.start);
    }
  }, [activeRange]);

  const calCells = useMemo(() => {
    const firstDay = new Date(calYear, calMonth, 1).getDay();
    const startOffset = (firstDay + 6) % 7;
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
    const cells: Array<{ day: number | null; iso?: string }> = [];
    for (let i = 0; i < startOffset; i++) cells.push({ day: null });
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ day: d, iso: `${calYear}-${pad2(calMonth + 1)}-${pad2(d)}` });
    }
    return cells;
  }, [calYear, calMonth]);

  const fetchOverview = async () => {
    setLoading(true);
    const pad = (n: number) => String(n).padStart(2, '0');
    const variants = [
      MONTH_NAMES[selectedMonthIdx],
      SHORT_MONTHS[selectedMonthIdx],
      String(selectedMonthIdx + 1),
      pad(selectedMonthIdx + 1),
    ];

    const [dayRes, sumRes, asgnRes, ttRes, htRes] = await Promise.all([
      supabase
        .from('attendance_activities')
        .select('*')
        .gte('date', activeRange.start)
        .lte('date', activeRange.end)
        .order('date', { ascending: false }),
      supabase
        .from('monthly_attendance_summary')
        .select('id, user_id, user_name, total_presents, total_lates, total_half_days, total_absents, final_payable_days')
        .eq('year', selectedYear)
        .in('month', variants),
      supabase.from('user_template_assignments').select('user_id, timing_template_id'),
      supabase.from('timing_templates').select('id, name'),
      supabase
        .from('holiday_templates')
        .select('name, branch')
        .eq('year', selectedYear)
        .in('month', variants)
        .eq('is_active', true),
    ]);

    setDailyRows((dayRes.data as DailyActivity[]) || []);
    setSummaryRows((sumRes.data as MonthlySummaryRow[]) || []);

    const ttNameById = new Map<string, string>();
    for (const t of (ttRes.data as Array<{ id: string; name: string }>) || []) {
      ttNameById.set(t.id, t.name);
    }
    const uTiming = new Map<string, string>();
    for (const a of (asgnRes.data as Array<{ user_id: string; timing_template_id: string | null }>) || []) {
      if (a.timing_template_id && ttNameById.has(a.timing_template_id)) {
        uTiming.set(a.user_id, ttNameById.get(a.timing_template_id)!);
      }
    }
    setTimingMap(uTiming);
    setHolidayTemplates((htRes.data as Array<{ name: string; branch: string | null }>) || []);
    setLoading(false);
  };

  useEffect(() => {
    fetchOverview();
  }, [activeRange, selectedYear, selectedMonthIdx]);

  const dailyMap = useMemo(() => {
    const m = new Map<string, DailyActivity>();
    for (const r of dailyRows) m.set(r.user_id, r);
    return m;
  }, [dailyRows]);

  const displayedEmployees = useMemo(() => {
    if (subTab !== 'anomalies') return employees;
    return employees.filter((emp) => {
      const rec = dailyMap.get(emp.user_id);
      if (!rec) return true; // Absent
      const s = (rec.final_status || rec.checkin_status || '').toLowerCase();
      return !s.includes('on time') && s !== 'present';
    });
  }, [employees, dailyMap, subTab]);

  const openOverride = (emp: EmployeeProfile) => {
    const rec = dailyMap.get(emp.user_id);
    setEditEmp(emp);
    setEditStatus(rec?.final_status || rec?.checkin_status || 'Absent');
    setEditReason(rec?.reason || '');
  };

  const saveOverride = async () => {
    if (!editEmp) return;
    const existing = dailyMap.get(editEmp.user_id);
    if (existing) {
      await supabase
        .from('attendance_activities')
        .update({ final_status: editStatus, decision: 'HR', reason: editReason || null })
        .eq('id', existing.id);
    } else {
      await supabase.from('attendance_activities').insert({
        user_id: editEmp.user_id,
        user_name: editEmp.user_name,
        date: selectedDate,
        checkin_status: editStatus,
        final_status: editStatus,
        decision: 'HR',
        reason: editReason || null,
      });
    }
    setEditEmp(null);
    onSaved('Status Updated');
    fetchOverview();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
          {leftSlot}
          <SubTabBar
            tabs={[
              { id: 'live', label: 'Live Sheet', icon: <Activity size={16} />, iconOnly: true },
              { id: 'anomalies', label: 'Anomalies', icon: <AlertTriangle size={16} />, iconOnly: true },
              { id: 'monthly', label: 'Monthly Summary', icon: <BarChart3 size={16} />, iconOnly: true },
            ]}
            active={subTab}
            onChange={setSubTab}
          />
        </div>
        {subTab !== 'monthly' ? (
            <div style={{ display: 'flex', alignItems: 'center' }}>
              <button
                type="button"
                onClick={handlePrevStep}
                aria-label="Previous Range"
                style={{
                  background: 'transparent',
                  border: '1px solid rgba(255, 255, 255, 0.4)',
                  color: '#FFFFFF',
                  width: '32px',
                  height: '32px',
                  borderRadius: '50%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                }}
              >
                <ChevronLeft size={16} />
              </button>

              <span
                suppressHydrationWarning
                style={{
                  color: '#FFFFFF',
                  fontSize: '14px',
                  fontWeight: 500,
                  minWidth: '96px',
                  textAlign: 'center',
                  marginLeft: '10px',
                }}
              >
                {activeRange.label}
              </span>

              <div
                style={{
                  width: isTodaySelected ? '0px' : '32px',
                  marginLeft: isTodaySelected ? '0px' : '10px',
                  opacity: isTodaySelected ? 0 : 1,
                  overflow: 'hidden',
                  transition: 'all 0.3s ease',
                  display: 'flex',
                }}
              >
                <button
                  type="button"
                  onClick={handleNextStep}
                  aria-label="Next Range"
                  style={{
                    background: 'transparent',
                    border: '1px solid rgba(255, 255, 255, 0.4)',
                    color: '#FFFFFF',
                    width: '32px',
                    height: '32px',
                    borderRadius: '50%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    flexShrink: 0,
                  }}
                >
                  <ChevronRight size={16} />
                </button>
              </div>

              {/* Hidden Reset Icon Button (Same 32px size, right before Calendar) */}
              <div
                style={{
                  width: isTodaySelected ? '0px' : '32px',
                  marginLeft: isTodaySelected ? '0px' : '10px',
                  opacity: isTodaySelected ? 0 : 1,
                  overflow: 'hidden',
                  transition: 'all 0.3s ease',
                  display: 'flex',
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setCustomDate(null);
                    setStepIndex(0);
                    onDateChange(todayISO);
                  }}
                  aria-label="Reset to Today"
                  title="Reset to Today"
                  style={{
                    background: 'transparent',
                    border: '1px solid rgba(255, 255, 255, 0.4)',
                    color: '#FFFFFF',
                    width: '32px',
                    height: '32px',
                    borderRadius: '50%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    flexShrink: 0,
                  }}
                >
                  <RotateCcw size={15} />
                </button>
              </div>

              <button
                type="button"
                onClick={() => setCalOpen(true)}
                aria-label="Pick Custom Date"
                title="Pick Date"
                style={{
                  marginLeft: '10px',
                  background: customDate ? '#FFFFFF' : 'transparent',
                  border: '1px solid rgba(255, 255, 255, 0.4)',
                  color: customDate ? '#000000' : '#FFFFFF',
                  width: '32px',
                  height: '32px',
                  borderRadius: '50%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  flexShrink: 0,
                }}
              >
                <Calendar size={15} />
              </button>
            </div>
          ) : null}
      </div>

      {subTab !== 'monthly' ? (
        <div className="hr-table-box">
          <div className="hr-table-scroll">
            <table className="hr-table">
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>Branch</th>
                  <th>Templates</th>
                  <th>Check In</th>
                  <th>Check Out</th>
                  <th>Mode</th>
                  <th>Status</th>
                  <th>Decision</th>
                  <th style={{ textAlign: 'right' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={9} style={{ textAlign: 'center', padding: '32px' }}>Loading...</td></tr>
                ) : displayedEmployees.length === 0 ? (
                  <tr><td colSpan={9} style={{ textAlign: 'center', padding: '32px' }}>No Records</td></tr>
                ) : (
                  displayedEmployees.map((emp) => {
                    const rec = dailyMap.get(emp.user_id);
                    const status = rec?.final_status || rec?.checkin_status || 'Absent';
                    const empTiming = timingMap.get(emp.user_id) || '--';
                    const matchedHol =
                      holidayTemplates.find((h) => h.branch && h.branch === emp.branch) ||
                      holidayTemplates.find((h) => !h.branch);
                    return (
                      <tr key={emp.user_id}>
                        <td>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', lineHeight: 1.3 }}>
                            <span style={{ color: '#FFFFFF', fontSize: '14px', fontWeight: 500 }}>{emp.user_name || '--'}</span>
                            <span style={{ color: '#888', fontSize: '11px' }}>{emp.employee_id || '--'}</span>
                          </div>
                        </td>
                        <td>{emp.branch || '--'}</td>
                        <td>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', lineHeight: 1.3 }}>
                            <span style={{ color: '#FFFFFF', fontSize: '13px', fontWeight: 500 }}>{empTiming}</span>
                            <span style={{ color: '#888', fontSize: '11px' }}>{matchedHol?.name || 'No Holiday Tpl'}</span>
                          </div>
                        </td>
                        <td>{formatTime(rec?.checkin_time || null)}</td>
                        <td>{formatTime(rec?.check_out_time || null)}</td>
                        <td>{rec?.punch_mode || '--'}</td>
                        <td style={{ color: status === 'On Time' ? '#4ADE80' : status === 'Absent' ? '#EF4444' : '#FFFFFF', fontWeight: 500 }}>
                          {status}
                        </td>
                        <td>{rec?.decision || '--'}</td>
                        <td style={{ textAlign: 'right' }}>
                          <button
                            type="button"
                            onClick={() => router.push(`/hr/attendance/user/${emp.user_id}`)}
                            style={{ background: 'rgba(255,255,255,0.06)', border: 'none', color: '#FFFFFF', padding: '6px 10px', borderRadius: '8px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '12px' }}
                          >
                            <Pencil size={12} /> Edit
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="hr-table-box">
          <div className="hr-table-scroll">
            <table className="hr-table">
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>Present</th>
                  <th>Late</th>
                  <th>Half Day</th>
                  <th>Absent</th>
                  <th>Payable Days</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={6} style={{ textAlign: 'center', padding: '32px' }}>Loading...</td></tr>
                ) : summaryRows.length === 0 ? (
                  <tr><td colSpan={6} style={{ textAlign: 'center', padding: '32px' }}>No Summary</td></tr>
                ) : (
                  summaryRows.map((s) => (
                    <tr key={s.id}>
                      <td style={{ color: '#FFFFFF', fontWeight: 500 }}>{s.user_name || '--'}</td>
                      <td style={{ color: '#4ADE80' }}>{s.total_presents}</td>
                      <td>{s.total_lates}</td>
                      <td>{s.total_half_days}</td>
                      <td>{s.total_absents}</td>
                      <td style={{ color: '#FFFFFF', fontWeight: 600 }}>{s.final_payable_days}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Override Modal */}
      <HRModal open={Boolean(editEmp)} title={`Override — ${editEmp?.user_name || ''}`} onClose={() => setEditEmp(null)}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div>
            <label style={{ display: 'block', fontSize: '12px', color: '#888', marginBottom: '6px' }}>Status</label>
            <select className="hr-input" style={{ width: '100%' }} value={editStatus} onChange={(e) => setEditStatus(e.target.value)}>
              <option value="On Time">On Time</option>
              <option value="Late">Late</option>
              <option value="Half Day">Half Day</option>
              <option value="Absent">Absent</option>
            </select>
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '12px', color: '#888', marginBottom: '6px' }}>Reason</label>
            <input className="hr-input" style={{ width: '100%' }} placeholder="Reason" value={editReason} onChange={(e) => setEditReason(e.target.value)} />
          </div>
          <button
            type="button"
            onClick={saveOverride}
            style={{ background: '#FFFFFF', color: '#000', border: 'none', padding: '11px', borderRadius: '12px', fontSize: '14px', fontWeight: 600, cursor: 'pointer', marginTop: '4px' }}
          >
            Save Override
          </button>
        </div>
      </HRModal>

      {/* Custom Date Picker Calendar Modal */}
      {calOpen && typeof document !== 'undefined' && createPortal(
        <div
          onClick={() => setCalOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.78)',
            backdropFilter: 'blur(8px)',
            zIndex: 99999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '340px',
              backgroundColor: '#242424',
              border: '1px solid rgba(255,255,255,0.08)',
              borderRadius: '24px',
              padding: '20px',
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <button
                  type="button"
                  onClick={() => {
                    if (calMonth === 0) {
                      setCalMonth(11);
                      setCalYear((y) => y - 1);
                    } else {
                      setCalMonth((m) => m - 1);
                    }
                  }}
                  style={{ background: 'transparent', border: '1px solid rgba(255,255,255,0.3)', color: '#FFFFFF', width: '28px', height: '28px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
                >
                  <ChevronLeft size={14} />
                </button>
                <span style={{ fontSize: '15px', fontWeight: 600, color: '#FFFFFF', minWidth: '110px', textAlign: 'center' }}>
                  {MONTH_NAMES[calMonth]} {calYear}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (calMonth === 11) {
                      setCalMonth(0);
                      setCalYear((y) => y + 1);
                    } else {
                      setCalMonth((m) => m + 1);
                    }
                  }}
                  style={{ background: 'transparent', border: '1px solid rgba(255,255,255,0.3)', color: '#FFFFFF', width: '28px', height: '28px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
                >
                  <ChevronRight size={14} />
                </button>
              </div>

              <button
                type="button"
                onClick={() => setCalOpen(false)}
                aria-label="Close"
                style={{ background: 'rgba(255,255,255,0.08)', border: 'none', color: '#FFFFFF', width: '28px', height: '28px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
              >
                <X size={14} />
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '6px', textAlign: 'center' }}>
              {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((wd) => (
                <span key={wd} style={{ fontSize: '11px', color: '#888', fontWeight: 500 }}>
                  {wd}
                </span>
              ))}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '6px' }}>
              {calCells.map((cell, idx) => {
                if (!cell.day || !cell.iso) return <div key={idx} style={{ aspectRatio: '1/1' }} />;
                const isSelected = selectedDate === cell.iso;
                const isFuture = cell.iso > todayISO;
                return (
                  <button
                    key={cell.iso}
                    type="button"
                    disabled={isFuture}
                    onClick={() => {
                      setCustomDate(cell.iso!);
                      onDateChange(cell.iso!);
                      setCalOpen(false);
                    }}
                    style={{
                      width: '100%',
                      aspectRatio: '1/1',
                      borderRadius: '50%',
                      border: isSelected ? 'none' : '1px solid rgba(255,255,255,0.06)',
                      background: isSelected ? '#FFFFFF' : 'rgba(255,255,255,0.04)',
                      color: isSelected ? '#000000' : '#FFFFFF',
                      opacity: isFuture ? 0.25 : 1,
                      fontSize: '13px',
                      fontWeight: 600,
                      cursor: isFuture ? 'not-allowed' : 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {cell.day}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => {
                setCustomDate(null);
                setStepIndex(0);
                onDateChange(todayISO);
                setCalOpen(false);
              }}
              style={{ width: '100%', background: 'rgba(255,255,255,0.08)', border: 'none', color: '#FFFFFF', padding: '10px', borderRadius: '12px', fontSize: '13px', fontWeight: 600, cursor: 'pointer' }}
            >
              Today
            </button>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
