'use client';

import React, { useEffect, useState, useMemo } from 'react';
import MeteorShower from '@/components/MeteorShower';
import { supabase } from '@/lib/supabase';
import HRAttendanceShell from '@/components/hr-attendance/HRAttendanceShell';
import OverviewModule from '@/components/hr-attendance/OverviewModule';

export default function HRAttendanceOverviewPage() {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const todayISO = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;

  const [selectedDate, setSelectedDate] = useState<string>(todayISO);
  const [todayStatuses, setTodayStatuses] = useState<Array<{ user_id: string; checkin_status: string | null; final_status: string | null }>>([]);

  useEffect(() => {
    let active = true;
    async function loadStatuses() {
      const { data } = await supabase
        .from('attendance_activities')
        .select('user_id, checkin_status, final_status')
        .eq('date', selectedDate);
      if (active) {
        setTodayStatuses((data as Array<{ user_id: string; checkin_status: string | null; final_status: string | null }>) || []);
      }
    }
    loadStatuses();
    return () => {
      active = false;
    };
  }, [selectedDate]);

  return (
    <HRAttendanceShell title="Overview" showMonthPicker={false} inlineFilters={true}>
      {({ employees, selectedYear, selectedMonthIdx, loading, onSaved, filterControls }) => {
        const map = new Map<string, { checkin_status: string | null; final_status: string | null }>();
        for (const r of todayStatuses) map.set(r.user_id, r);

        let present = 0;
        let late = 0;
        let halfDay = 0;
        let absent = 0;
        for (const emp of employees) {
          const rec = map.get(emp.user_id);
          if (!rec) {
            absent++;
            continue;
          }
          const s = (rec.final_status || rec.checkin_status || '').toLowerCase();
          if (s.includes('on time') || s.includes('ontime') || s === 'present') present++;
          else if (s.includes('late')) late++;
          else if (s.includes('half') || s.includes('quarter')) halfDay++;
          else absent++;
        }

        const totalEmployees = employees.length;
        const attendedCount = present + late + halfDay;
        const attendancePct = totalEmployees > 0 ? Math.round((attendedCount / totalEmployees) * 100) : 0;

        const kpis = [
          { label: 'Attendance', sub: 'RATE', value: `${attendancePct}%`, color: '#34BB88', image: '/chkin.png', marginLeft: '-40px' },
          { label: 'Checked In', sub: 'EMPLOYEES', value: `${attendedCount}/${totalEmployees}`, color: '#4484FF', image: '/chkout.png', marginLeft: '-40px' },
          { label: 'Late & Half', sub: 'ISSUES', value: String(late + halfDay), color: '#FFE76B', image: '/brktime.png', flipImage: true, marginLeft: '-50px' },
          { label: 'Absent', sub: 'MISSING', value: String(absent), color: '#FD6579', image: '/fnlst.png', scale: 1.25, marginTop: '24px', marginLeft: '-35px' },
        ];

        return (
          <>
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
                        {loading ? '—' : card.value}
                      </span>
                      <span style={{ color: card.color, fontSize: '10px', fontWeight: 500, letterSpacing: '0.6px' }}>
                        {card.sub}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </section>

            <OverviewModule
              employees={employees}
              selectedDate={selectedDate}
              onDateChange={setSelectedDate}
              selectedYear={selectedYear}
              selectedMonthIdx={selectedMonthIdx}
              onSaved={onSaved}
              leftSlot={filterControls}
            />
          </>
        );
      }}
    </HRAttendanceShell>
  );
}
