'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import MeteorShower from '@/components/MeteorShower';
import { supabase } from '@/lib/supabase';
import HRAttendanceShell from '@/components/hr-attendance/HRAttendanceShell';
import { MONTH_NAMES, SHORT_MONTHS } from '@/components/hr-attendance/types';

interface SummaryRow {
  id: string;
  user_id: string;
  user_name: string | null;
  month: string;
  year: number;
  total_presents: number;
  total_lates: number;
  total_half_days: number;
  total_absents: number;
  penalty_deduction_days: number;
  final_payable_days: number;
  updated_at: string | null;
}

interface PaidLeaveMini {
  user_id: string;
  leave_allowed: number;
  carry_forward: number;
  leaves_pending: number;
}

function formatSyncTime(iso: string | null): string {
  const d = iso ? new Date(iso) : new Date();
  if (Number.isNaN(d.getTime())) return '--';
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

export default function HRSummaryPage() {
  const router = useRouter();
  const [rows, setRows] = useState<SummaryRow[]>([]);
  const [leavesMap, setLeavesMap] = useState<Map<string, number>>(new Map());
  const [loadingRows, setLoadingRows] = useState(true);
  const [loadedKey, setLoadedKey] = useState('');

  return (
    <HRAttendanceShell title="Summary" showMonthPicker={false} inlineFilters={true}>
      {({ employees, selectedYear, selectedMonthIdx, loading, filterControls, monthPickerControl }) => {
        const key = `${selectedYear}-${selectedMonthIdx}`;

        // eslint-disable-next-line react-hooks/rules-of-hooks
        useEffect(() => {
          let active = true;
          async function fetchSummary() {
            setLoadingRows(true);
            const pad = (n: number) => String(n).padStart(2, '0');
            const variants = [
              MONTH_NAMES[selectedMonthIdx],
              SHORT_MONTHS[selectedMonthIdx],
              String(selectedMonthIdx + 1),
              pad(selectedMonthIdx + 1),
            ];
            const [sumRes, plRes] = await Promise.all([
              supabase
                .from('monthly_attendance_summary')
                .select('id, user_id, user_name, month, year, total_presents, total_lates, total_half_days, total_absents, penalty_deduction_days, final_payable_days, updated_at')
                .eq('year', selectedYear)
                .in('month', variants),
              supabase
                .from('paid_leaves')
                .select('user_id, leave_allowed, carry_forward, leaves_pending')
                .eq('year', selectedYear)
                .in('month', variants),
            ]);

            if (active) {
              setRows((sumRes.data as SummaryRow[]) || []);
              const lm = new Map<string, number>();
              for (const l of (plRes.data as PaidLeaveMini[]) || []) {
                const used = Math.max(0, Number(l.leave_allowed || 0) + Number(l.carry_forward || 0) - Number(l.leaves_pending || 0));
                lm.set(l.user_id, used);
              }
              setLeavesMap(lm);
              setLoadedKey(key);
              setLoadingRows(false);
            }
          }
          fetchSummary();
          return () => {
            active = false;
          };
        }, [key, selectedYear, selectedMonthIdx]);

        const empMap = new Map(employees.map((e) => [e.user_id, e]));
        const filteredRows = rows.filter((r) => empMap.has(r.user_id));

        const totalDaysInMonth = new Date(selectedYear, selectedMonthIdx + 1, 0).getDate();

        let totalMonthlySalary = 0;
        let totalPayableSalary = 0;

        for (const r of filteredRows) {
          const emp = empMap.get(r.user_id);
          const monthlySal = Number(emp?.in_hand_salary || 0);
          const totalAttend = Number(r.final_payable_days || 0);
          const leaveAdj = leavesMap.get(r.user_id) || 0;
          const perDay = totalDaysInMonth > 0 ? monthlySal / totalDaysInMonth : 0;
          const finalSal = Math.round(perDay * Math.min(totalDaysInMonth, totalAttend + leaveAdj));

          totalMonthlySalary += monthlySal;
          totalPayableSalary += finalSal;
        }

        const totalDeduction = Math.max(0, Math.round(totalMonthlySalary - totalPayableSalary));
        const payoutPct =
          totalMonthlySalary > 0 ? Math.min(100, Math.round((totalPayableSalary / totalMonthlySalary) * 100)) : 0;

        const isBusy = loading || loadingRows || loadedKey !== key;
        const monthShortLabel = `${SHORT_MONTHS[selectedMonthIdx]}-${String(selectedYear).slice(-2)}`;
        const monthNumPad = String(selectedMonthIdx + 1).padStart(2, '0');

        const kpis = [
          { label: 'Total Salary', sub: 'MONTHLY', value: `₹${Math.round(totalMonthlySalary).toLocaleString('en-IN')}`, color: '#4484FF', image: '/chkin.png', marginLeft: '-40px' },
          { label: 'Payable Salary', sub: 'FINAL', value: `₹${Math.round(totalPayableSalary).toLocaleString('en-IN')}`, color: '#34BB88', image: '/chkout.png', marginLeft: '-40px' },
          { label: 'Deduction', sub: 'TOTAL CUT', value: `₹${totalDeduction.toLocaleString('en-IN')}`, color: '#FD6579', image: '/brktime.png', flipImage: true, marginLeft: '-50px' },
          { label: 'Percentage', sub: 'PAYOUT', value: `${payoutPct}%`, color: '#FFE76B', image: '/fnlst.png', scale: 1.25, marginTop: '24px', marginLeft: '-35px' },
        ];

        return (
          <>
            {/* 4 Fox KPI Cards */}
            <section className="hr-kpi-grid">
              {kpis.map((card) => (
                <div
                  key={card.label}
                  style={{
                    backgroundColor: '#363636',
                    borderRadius: '20px',
                    padding: '16px',
                    height: '132px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'flex-start',
                    boxShadow: '0 4px 15px rgba(0,0,0,0.1)',
                    position: 'relative',
                    clipPath: 'inset(-200px -200px 0 -200px)',
                  }}
                >
                  <div style={{ position: 'absolute', inset: 0, borderRadius: '20px', overflow: 'hidden', zIndex: 0 }}>
                    <div className="top-right-pattern" style={{ opacity: 0.15, right: 'auto', left: '-20px', top: '-20px' }} />
                  </div>
                  <MeteorShower />
                  <div style={{ flexShrink: 0, marginLeft: card.marginLeft || '-40px', zIndex: 2, position: 'relative' }}>
                    <img
                      src={card.image}
                      alt={card.label}
                      style={{
                        width: 'auto',
                        height: '132px',
                        objectFit: 'contain',
                        transform: `${card.flipImage ? 'scaleX(-1)' : ''} ${card.scale ? `scale(${card.scale})` : ''}`.trim() || 'none',
                        filter: 'grayscale(100%)',
                        marginTop: card.marginTop || '0',
                      }}
                    />
                  </div>
                  <div style={{ position: 'absolute', top: '16px', right: '18px', zIndex: 3 }}>
                    <span style={{ color: 'var(--text-color)', fontSize: '13px', fontWeight: 500 }}>{card.label}</span>
                  </div>
                  <div
                    style={{
                      position: 'absolute',
                      bottom: 0,
                      left: 0,
                      right: 0,
                      height: '54px',
                      background: 'linear-gradient(to right, transparent 0%, transparent 20%, rgba(255, 255, 255, 0.1) 70%)',
                      backdropFilter: 'blur(10px)',
                      WebkitBackdropFilter: 'blur(10px)',
                      WebkitMaskImage: 'linear-gradient(to right, transparent 0%, transparent 20%, black 70%)',
                      maskImage: 'linear-gradient(to right, transparent 0%, transparent 20%, black 70%)',
                      borderTop: '1px solid rgba(255, 255, 255, 0.15)',
                      zIndex: 1,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'flex-end',
                      padding: '0 18px',
                      borderBottomLeftRadius: '20px',
                      borderBottomRightRadius: '20px',
                    }}
                  >
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', zIndex: 3 }}>
                      <span style={{ color: 'var(--text-color)', fontSize: '26px', fontWeight: 600, lineHeight: 1.1 }}>
                        {isBusy ? '—' : card.value}
                      </span>
                      <span style={{ color: card.color, fontSize: '10px', fontWeight: 500, letterSpacing: '0.6px' }}>
                        {card.sub}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </section>

            {/* Toolbar below KPIs: Search + Branch Filter on left, Month Picker on right */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
              {filterControls}
              {monthPickerControl}
            </div>

            {/* Compact Reconstructed Summary Table (All 18 fields grouped into 8 clean columns) */}
            <div className="hr-table-box">
              <div className="hr-table-scroll">
                <table className="hr-table" style={{ minWidth: '820px' }}>
                  <thead>
                    <tr>
                      <th>Employee</th>
                      <th>Month / Sync</th>
                      <th>Raw Counts</th>
                      <th>Final (P / H / A)</th>
                      <th>Attend / Leave</th>
                      <th>Monthly</th>
                      <th>Current</th>
                      <th style={{ textAlign: 'right' }}>Final Salary</th>
                    </tr>
                  </thead>
                  <tbody>
                    {isBusy ? (
                      <tr><td colSpan={8} style={{ textAlign: 'center', padding: '32px' }}>Loading...</td></tr>
                    ) : filteredRows.length === 0 ? (
                      <tr><td colSpan={8} style={{ textAlign: 'center', padding: '32px' }}>No Summary Records</td></tr>
                    ) : (
                      filteredRows.map((r) => {
                        const emp = empMap.get(r.user_id);
                        const empCode = emp?.employee_id || r.user_id.slice(0, 6).toUpperCase();
                        const entryId = `${empCode.replace(/[^A-Za-z0-9]/g, '')}${monthNumPad}${selectedYear}`;
                        const monthlySalary = Number(emp?.in_hand_salary || 0);
                        const onTime = Math.max(0, Number(r.total_presents || 0) - Number(r.total_lates || 0));
                        const lates = Number(r.total_lates || 0);
                        const halfdays = Number(r.total_half_days || 0);
                        const quarter = 0;
                        const absent = Number(r.total_absents || 0);

                        const lateToHalf = Math.floor(lates / 3);
                        const totalHalf = halfdays + lateToHalf;
                        const halfToAbsent = Math.floor(totalHalf / 2);
                        const finalHalfday = totalHalf % 2;
                        const finalAbsent = absent + halfToAbsent;
                        const totalAttendDays = Number(r.final_payable_days || 0);
                        const finalPresent = Math.max(0, totalDaysInMonth - finalAbsent);
                        const leaveAdjust = leavesMap.get(r.user_id) || 0;

                        const perDay = totalDaysInMonth > 0 ? monthlySalary / totalDaysInMonth : 0;
                        const currentSalary = Math.round(perDay * totalAttendDays);
                        const finalSalary = Math.round(perDay * Math.min(totalDaysInMonth, totalAttendDays + leaveAdjust));

                        return (
                          <tr
                            key={r.id}
                            onClick={() => router.push(`/hr/attendance/user/${r.user_id}`)}
                            style={{ cursor: 'pointer', transition: 'background-color 0.15s ease' }}
                            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.035)')}
                            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
                          >
                            {/* 1. Employee (Name + User Id + Entry Id) */}
                            <td>
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', lineHeight: 1.3 }}>
                                <span style={{ color: '#FFFFFF', fontSize: '14px', fontWeight: 500 }}>{emp?.user_name || r.user_name || '--'}</span>
                                <span style={{ color: '#888', fontSize: '11px' }}>{empCode} • {entryId}</span>
                              </div>
                            </td>

                            {/* 2. Month + Sync Time */}
                            <td>
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', lineHeight: 1.3 }}>
                                <span style={{ color: '#FFFFFF', fontSize: '13px', fontWeight: 500 }}>{monthShortLabel}</span>
                                <span style={{ color: '#777', fontSize: '11px' }}>{formatSyncTime(r.updated_at)}</span>
                              </div>
                            </td>

                            {/* 3. Raw Counts: Clean 2-Line Structured Breakdown */}
                            <td>
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', lineHeight: 1.2 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '12px' }}>
                                  <span style={{ color: '#888' }}>OT <strong style={{ color: '#FFFFFF' }}>{onTime}</strong></span>
                                  <span style={{ color: '#888' }}>Late <strong style={{ color: '#FFFFFF' }}>{lates}</strong></span>
                                  <span style={{ color: '#888' }}>Half <strong style={{ color: '#FFFFFF' }}>{halfdays}</strong></span>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '11px' }}>
                                  <span style={{ color: '#777' }}>Qtr <strong style={{ color: '#A3A3A3' }}>{quarter}</strong></span>
                                  <span style={{ color: '#777' }}>Abs <strong style={{ color: absent > 0 ? '#EF4444' : '#A3A3A3' }}>{absent}</strong></span>
                                </div>
                              </div>
                            </td>

                            {/* 4. Final Status: Final Present / Final Halfday / Final Absent */}
                            <td>
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', lineHeight: 1.3 }}>
                                <span style={{ color: '#4ADE80', fontSize: '13px', fontWeight: 600 }}>{finalPresent} Present</span>
                                <span style={{ color: '#888', fontSize: '11px' }}>
                                  {finalHalfday} Half • <span style={{ color: finalAbsent > 0 ? '#EF4444' : '#888' }}>{finalAbsent} Abs</span>
                                </span>
                              </div>
                            </td>

                            {/* 5. Total Attend Days + Leave Adjust */}
                            <td>
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', lineHeight: 1.3 }}>
                                <span style={{ color: '#FFFFFF', fontSize: '14px', fontWeight: 600 }}>{totalAttendDays} Days</span>
                                <span style={{ color: '#888', fontSize: '11px' }}>+{leaveAdjust} Leave Adj</span>
                              </div>
                            </td>

                            {/* 6. Monthly Salary */}
                            <td style={{ color: '#FFFFFF', fontWeight: 500 }}>₹{monthlySalary.toLocaleString('en-IN')}</td>

                            {/* 7. Current Salary */}
                            <td style={{ color: '#A3A3A3', fontWeight: 500 }}>₹{currentSalary.toLocaleString('en-IN')}</td>

                            {/* 8. Final Salary */}
                            <td style={{ textAlign: 'right', color: '#4ADE80', fontSize: '15px', fontWeight: 700 }}>
                              ₹{finalSalary.toLocaleString('en-IN')}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        );
      }}
    </HRAttendanceShell>
  );
}
