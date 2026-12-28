'use client';

import React, { useEffect, useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import MeteorShower from '@/components/MeteorShower';
import { supabase } from '@/lib/supabase';
import { Camera, Fingerprint, Layers, ChevronLeft, ChevronRight, Calendar, X } from 'lucide-react';

interface ActivityRow {
  id: string;
  user_id: string;
  date: string;
  atn_token: string | null;
  checkin_time: string | null;
  check_out_time: string | null;
  punch_mode: string | null;
  checkin_status: string | null;
  final_status: string | null;
}

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const FULL_MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function formatDate(dateStr: string): string {
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return `${String(d.getDate()).padStart(2, '0')} ${SHORT_MONTHS[d.getMonth()]}`;
}

function getDayName(dateStr: string): string {
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return '—';
  return DAYS[d.getDay()];
}

function formatTime(iso: string | null): string {
  if (!iso) return '--:--';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

function getStatusColor(status: string | null): string {
  const s = (status || '').toLowerCase();
  if (s.includes('on time') || s.includes('ontime') || s === 'present') return '#34BB88';
  if (s.includes('late')) return '#FFE76B';
  if (s.includes('half') || s.includes('quarter')) return '#4484FF';
  if (s.includes('absent')) return '#FD6579';
  return '#A3A3A3';
}

function renderModeBadge(mode: string | null) {
  const m = (mode || '').toLowerCase();
  if (m.includes('bio') || m.includes('finger')) {
    return (
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '6px',
          padding: '5px 12px',
          borderRadius: '999px',
          background: 'rgba(52, 187, 136, 0.12)',
          border: '1px solid rgba(52, 187, 136, 0.25)',
          color: '#34BB88',
          fontSize: '12px',
          fontWeight: 500,
        }}
      >
        <Fingerprint size={14} />
        Biometric
      </span>
    );
  }
  if (m.includes('selfie') || m.includes('selfi') || m.includes('cam')) {
    return (
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '6px',
          padding: '5px 12px',
          borderRadius: '999px',
          background: 'rgba(68, 132, 255, 0.12)',
          border: '1px solid rgba(68, 132, 255, 0.25)',
          color: '#4484FF',
          fontSize: '12px',
          fontWeight: 500,
        }}
      >
        <Camera size={14} />
        Selfie
      </span>
    );
  }
  if (m.includes('hybrid')) {
    return (
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '6px',
          padding: '5px 12px',
          borderRadius: '999px',
          background: 'rgba(255, 231, 107, 0.12)',
          border: '1px solid rgba(255, 231, 107, 0.25)',
          color: '#FFE76B',
          fontSize: '12px',
          fontWeight: 500,
        }}
      >
        <Layers size={14} />
        Hybrid
      </span>
    );
  }
  return <span style={{ color: '#666' }}>--</span>;
}

export default function AttendanceActivitiesPage() {
  const now = new Date();
  const [stepIndex, setStepIndex] = useState<number>(0); // Default: Today (0=Today, 1=Yesterday, 2=Last Week, 3=Current Month, 4=Last Month, 5+=Older Months)
  const [customDate, setCustomDate] = useState<string | null>(null);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [calViewYear, setCalViewYear] = useState(now.getFullYear());
  const [calViewMonth, setCalViewMonth] = useState(now.getMonth());
  const [rows, setRows] = useState<ActivityRow[]>([]);
  const [todayRows, setTodayRows] = useState<ActivityRow[]>([]);
  const [employeeId, setEmployeeId] = useState<string>('');
  const [loading, setLoading] = useState(true);

  const filterRange = useMemo(() => {
    const pad = (n: number) => String(n).padStart(2, '0');
    const toISO = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

    if (customDate) {
      return {
        label: formatDate(customDate),
        title: `${formatDate(customDate)} ${customDate.slice(0, 4)}`,
        start: customDate,
        end: customDate,
      };
    }

    const today = new Date();
    if (stepIndex === 0) {
      const s = toISO(today);
      return { label: 'Today', title: 'Today', start: s, end: s };
    }
    if (stepIndex === 1) {
      const y = new Date(today);
      y.setDate(today.getDate() - 1);
      const s = toISO(y);
      return { label: 'Yesterday', title: 'Yesterday', start: s, end: s };
    }
    if (stepIndex === 2) {
      const startD = new Date(today);
      startD.setDate(today.getDate() - 6);
      return { label: 'Last Week', title: 'Last 7 Days', start: toISO(startD), end: toISO(today) };
    }

    const monthsBack = stepIndex - 3; // 0 = Current Month, 1 = Last Month, 2+ = Older Months
    const target = new Date(today.getFullYear(), today.getMonth() - monthsBack, 1);
    const yr = target.getFullYear();
    const mo = target.getMonth();
    const lastDay = new Date(yr, mo + 1, 0).getDate();
    const start = `${yr}-${pad(mo + 1)}-01`;
    const end = `${yr}-${pad(mo + 1)}-${pad(lastDay)}`;

    const label =
      monthsBack === 0
        ? 'This Month'
        : monthsBack === 1
        ? 'Last Month'
        : `${SHORT_MONTHS[mo]} ${String(yr).slice(-2)}`;

    return { label, title: `${FULL_MONTHS[mo]} ${yr}`, start, end };
  }, [stepIndex, customDate]);

  const handlePrevFilter = () => {
    setCustomDate(null);
    setStepIndex((s) => s + 1);
  };
  const handleNextFilter = () => {
    setCustomDate(null);
    setStepIndex((s) => Math.max(0, s - 1));
  };

  const calCells = useMemo(() => {
    const firstDay = new Date(calViewYear, calViewMonth, 1).getDay();
    const startOffset = (firstDay + 6) % 7; // Mon=0..Sun=6
    const daysInMonth = new Date(calViewYear, calViewMonth + 1, 0).getDate();
    const pad = (n: number) => String(n).padStart(2, '0');

    const cells: Array<{ day: number | null; iso?: string }> = [];
    for (let i = 0; i < startOffset; i++) cells.push({ day: null });
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ day: d, iso: `${calViewYear}-${pad(calViewMonth + 1)}-${pad(d)}` });
    }
    return cells;
  }, [calViewYear, calViewMonth]);

  useEffect(() => {
    let active = true;

    async function fetchActivities() {
      setLoading(true);
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();

        if (!user) {
          if (active) setLoading(false);
          return;
        }

        const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
          now.getDate()
        ).padStart(2, '0')}`;

        const [actRes, todayRes, profRes] = await Promise.all([
          supabase
            .from('attendance_activities')
            .select('id, user_id, date, atn_token, checkin_time, check_out_time, punch_mode, checkin_status, final_status')
            .eq('user_id', user.id)
            .gte('date', filterRange.start)
            .lte('date', filterRange.end)
            .order('date', { ascending: false }),
          supabase
            .from('attendance_activities')
            .select('id, user_id, date, atn_token, checkin_time, check_out_time, punch_mode, checkin_status, final_status')
            .eq('user_id', user.id)
            .eq('date', todayStr),
          supabase
            .from('user_profiles')
            .select('employee_id')
            .eq('user_id', user.id)
            .maybeSingle(),
        ]);

        if (!actRes.error && active) {
          setRows((actRes.data as ActivityRow[]) || []);
        }
        if (!todayRes.error && active) {
          setTodayRows((todayRes.data as ActivityRow[]) || []);
        }
        if (active && profRes.data?.employee_id) {
          setEmployeeId(profRes.data.employee_id);
        }
      } catch (err) {
        console.error('Activities fetch error:', err);
      } finally {
        if (active) setLoading(false);
      }
    }

    fetchActivities();
    return () => {
      active = false;
    };
  }, [filterRange]);

  const todayKpis = useMemo(() => {
    const checkIns = todayRows
      .map((r) => (r.checkin_time ? new Date(r.checkin_time).getTime() : NaN))
      .filter((t) => !Number.isNaN(t));
    const checkOuts = todayRows
      .map((r) => (r.check_out_time ? new Date(r.check_out_time).getTime() : NaN))
      .filter((t) => !Number.isNaN(t));

    const firstInMs = checkIns.length > 0 ? Math.min(...checkIns) : null;
    const lastOutMs = checkOuts.length > 0 ? Math.max(...checkOuts) : null;

    let workHours = '0h 00m';
    if (firstInMs != null && lastOutMs != null && lastOutMs > firstInMs) {
      const diffMins = Math.floor((lastOutMs - firstInMs) / 60000);
      const hrs = Math.floor(diffMins / 60);
      const mins = diffMins % 60;
      workHours = `${hrs}h ${String(mins).padStart(2, '0')}m`;
    }

    return [
      {
        label: 'First Punch',
        sub: 'CHECK-IN',
        value: firstInMs ? formatTime(new Date(firstInMs).toISOString()) : '--:--',
        color: '#34BB88',
        image: '/chkin.png',
        marginLeft: '-40px',
      },
      {
        label: 'Last Punch',
        sub: 'CHECK-OUT',
        value: lastOutMs ? formatTime(new Date(lastOutMs).toISOString()) : '--:--',
        color: '#FFE76B',
        image: '/chkout.png',
        marginLeft: '-40px',
      },
      {
        label: 'Today Logs',
        sub: 'PUNCHES',
        value: String(todayRows.length).padStart(2, '0'),
        color: '#4484FF',
        image: '/brktime.png',
        flipImage: true,
        marginLeft: '-50px',
      },
      {
        label: 'Work Hours',
        sub: 'TODAY',
        value: workHours,
        color: '#FD6579',
        image: '/fnlst.png',
        scale: 1.25,
        marginTop: '24px',
        marginLeft: '-35px',
      },
    ];
  }, [todayRows]);

  const rangeFilter = (
    <div style={{ display: 'flex', alignItems: 'center' }}>
      <button
        onClick={handlePrevFilter}
        aria-label="Previous Range"
        style={{
          background: 'transparent',
          border: '1px solid rgba(255, 255, 255, 0.4)',
          color: 'var(--color-white)',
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
          color: 'var(--text-color)',
          fontSize: '14px',
          fontWeight: 500,
          minWidth: '84px',
          textAlign: 'center',
          marginLeft: '10px',
        }}
      >
        {filterRange.label}
      </span>

      <div
        style={{
          width: !customDate && stepIndex === 0 ? '0px' : '32px',
          marginLeft: !customDate && stepIndex === 0 ? '0px' : '10px',
          opacity: !customDate && stepIndex === 0 ? 0 : 1,
          overflow: 'hidden',
          transition: 'all 0.3s ease',
          display: 'flex',
        }}
      >
        <button
          onClick={handleNextFilter}
          aria-label="Next Range"
          style={{
            background: 'transparent',
            border: '1px solid rgba(255, 255, 255, 0.4)',
            color: 'var(--color-white)',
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

      {/* Custom Calendar Icon Button */}
      <button
        type="button"
        onClick={() => setCalendarOpen(true)}
        aria-label="Pick Custom Date"
        title="Pick Date"
        style={{
          marginLeft: '10px',
          background: customDate ? '#FFFFFF' : 'transparent',
          border: '1px solid rgba(255, 255, 255, 0.4)',
          color: customDate ? '#000000' : 'var(--color-white)',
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
  );

  return (
    <main
      className="page-fade-in"
      style={{
        position: 'relative',
        width: '100%',
        paddingBottom: '120px',
        backgroundColor: 'var(--color-bg)',
      }}
    >
      <style>{`
        .act-wrap {
          width: 100%;
          padding: 0 24px;
        }
        .act-kpi-grid {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 16px;
          margin-bottom: 24px;
        }
        @media (max-width: 960px) {
          .act-kpi-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }
        .act-table-card {
          background: linear-gradient(180deg, #2B2B2B 0%, #222222 100%);
          border: 1px solid rgba(255, 255, 255, 0.07);
          border-radius: 22px;
          overflow: hidden;
          box-shadow: 0 8px 28px rgba(0, 0, 0, 0.25);
        }
        .act-table-scroll {
          width: 100%;
          overflow-x: auto;
        }
        .act-table {
          width: 100%;
          border-collapse: collapse;
          min-width: 720px;
          text-align: left;
        }
        .act-table thead tr {
          background: rgba(255, 255, 255, 0.03);
          border-bottom: 1px solid rgba(255, 255, 255, 0.07);
        }
        .act-table th {
          padding: 15px 18px;
          font-size: 12px;
          font-weight: 600;
          color: rgba(255, 255, 255, 0.5);
          text-transform: uppercase;
          letter-spacing: 0.6px;
          white-space: nowrap;
        }
        .act-table tbody tr {
          border-bottom: 1px solid rgba(255, 255, 255, 0.05);
          transition: background-color 0.2s ease;
        }
        .act-table tbody tr:hover {
          background-color: rgba(255, 255, 255, 0.035);
        }
        .act-table tbody tr:last-child {
          border-bottom: none;
        }
        .act-table td {
          padding: 15px 18px;
          font-size: 14px;
          color: #D4D4D4;
          vertical-align: middle;
          white-space: nowrap;
        }
      `}</style>

      <Header category="Attendance" title="Activities" actionButton={rangeFilter} />

      <div className="act-wrap">
        {/* 4 KPI Cards (Dashboard Fox Style) */}
        <section className="act-kpi-grid">
          {todayKpis.map((card) => (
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
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  borderRadius: '20px',
                  overflow: 'hidden',
                  zIndex: 0,
                }}
              >
                <div
                  className="top-right-pattern"
                  style={{ opacity: 0.15, right: 'auto', left: '-20px', top: '-20px' }}
                />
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
                <span style={{ color: 'var(--text-color)', fontSize: '13px', fontWeight: 500 }}>
                  {card.label}
                </span>
              </div>

              <div
                style={{
                  position: 'absolute',
                  bottom: 0,
                  left: 0,
                  right: 0,
                  height: '54px',
                  background:
                    'linear-gradient(to right, transparent 0%, transparent 20%, rgba(255, 255, 255, 0.1) 70%)',
                  backdropFilter: 'blur(10px)',
                  WebkitBackdropFilter: 'blur(10px)',
                  WebkitMaskImage:
                    'linear-gradient(to right, transparent 0%, transparent 20%, black 70%)',
                  maskImage:
                    'linear-gradient(to right, transparent 0%, transparent 20%, black 70%)',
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
                  <span style={{ color: 'var(--text-color)', fontSize: '22px', fontWeight: 600, lineHeight: 1.1 }}>
                    {loading ? '—' : card.value}
                  </span>
                  <span
                    style={{
                      color: card.color,
                      fontSize: '10px',
                      fontWeight: 500,
                      letterSpacing: '0.6px',
                    }}
                  >
                    {card.sub}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </section>

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '16px',
            flexWrap: 'wrap',
            gap: '12px',
          }}
        >
          <h2 style={{ color: 'var(--text-color)', fontSize: '20px', fontWeight: 600, margin: 0 }}>
            {filterRange.title}
          </h2>
          {rangeFilter}
        </div>

        <div
          style={{
            backgroundColor: '#262626',
            borderRadius: '16px',
            overflow: 'hidden',
            border: '1px solid rgba(255, 255, 255, 0.05)',
          }}
        >
          <div style={{ width: '100%', overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '680px', textAlign: 'left' }}>
              <thead>
                <tr style={{ backgroundColor: 'rgba(255, 255, 255, 0.02)', borderBottom: '1px solid rgba(255, 255, 255, 0.05)' }}>
                  <th style={{ padding: '15px 16px', color: '#888', fontSize: '13px', fontWeight: 500, whiteSpace: 'nowrap' }}>#</th>
                  <th style={{ padding: '15px 16px', color: '#888', fontSize: '13px', fontWeight: 500, whiteSpace: 'nowrap' }}>Emp ID</th>
                  <th style={{ padding: '15px 16px', color: '#888', fontSize: '13px', fontWeight: 500, whiteSpace: 'nowrap' }}>Token</th>
                  <th style={{ padding: '15px 16px', color: '#888', fontSize: '13px', fontWeight: 500, whiteSpace: 'nowrap' }}>Date</th>
                  <th style={{ padding: '15px 16px', color: '#888', fontSize: '13px', fontWeight: 500, whiteSpace: 'nowrap' }}>Day</th>
                  <th style={{ padding: '15px 16px', color: '#888', fontSize: '13px', fontWeight: 500, whiteSpace: 'nowrap' }}>Mode</th>
                  <th style={{ padding: '15px 16px', color: '#888', fontSize: '13px', fontWeight: 500, whiteSpace: 'nowrap', textAlign: 'right' }}>Time</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={7} style={{ padding: '32px', textAlign: 'center', color: '#888', fontSize: '14px' }}>
                      Loading...
                    </td>
                  </tr>
                ) : rows.length === 0 ? (
                  <tr>
                    <td colSpan={7} style={{ padding: '32px', textAlign: 'center', color: '#888', fontSize: '14px' }}>
                      No Activities
                    </td>
                  </tr>
                ) : (
                  rows.map((item, idx) => {
                    const m = (item.punch_mode || '').toLowerCase();
                    const isBio = m.includes('bio') || m.includes('finger');
                    const isHybrid = m.includes('hybrid');
                    return (
                      <tr
                        key={item.id}
                        style={{
                          borderBottom: idx !== rows.length - 1 ? '1px solid rgba(255, 255, 255, 0.05)' : 'none',
                        }}
                      >
                        <td style={{ padding: '15px 16px', color: '#888', fontSize: '14px', fontWeight: 500, whiteSpace: 'nowrap' }}>
                          #{idx + 1}
                        </td>
                        <td style={{ padding: '15px 16px', color: '#A3A3A3', fontSize: '14px', fontWeight: 500, whiteSpace: 'nowrap' }}>
                          {employeeId || (item.user_id ? item.user_id.slice(0, 8).toUpperCase() : '--')}
                        </td>
                        <td style={{ padding: '15px 16px', color: 'var(--text-color)', fontSize: '14px', fontWeight: 500, whiteSpace: 'nowrap' }}>
                          {item.atn_token || '—'}
                        </td>
                        <td style={{ padding: '15px 16px', color: '#A3A3A3', fontSize: '14px', whiteSpace: 'nowrap' }}>
                          {formatDate(item.date)}
                        </td>
                        <td style={{ padding: '15px 16px', color: '#A3A3A3', fontSize: '14px', whiteSpace: 'nowrap' }}>
                          {getDayName(item.date)}
                        </td>
                        <td style={{ padding: '15px 16px', color: '#A3A3A3', fontSize: '14px', whiteSpace: 'nowrap' }}>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                            {isBio ? (
                              <>
                                <Fingerprint size={16} />
                                By Fingerprint
                              </>
                            ) : isHybrid ? (
                              <>
                                <Layers size={16} />
                                By Hybrid
                              </>
                            ) : (
                              <>
                                <Camera size={16} />
                                By Selfie
                              </>
                            )}
                          </span>
                        </td>
                        <td style={{ padding: '15px 16px', color: 'var(--text-color)', fontSize: '14px', fontWeight: 500, textAlign: 'right', whiteSpace: 'nowrap' }}>
                          {formatTime(item.checkin_time || item.check_out_time)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Custom Date Picker Calendar Modal */}
      {calendarOpen && typeof document !== 'undefined' && createPortal(
        <div
          onClick={() => setCalendarOpen(false)}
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
            {/* Modal Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <button
                  type="button"
                  onClick={() => {
                    if (calViewMonth === 0) {
                      setCalViewMonth(11);
                      setCalViewYear((y) => y - 1);
                    } else {
                      setCalViewMonth((m) => m - 1);
                    }
                  }}
                  style={{
                    background: 'transparent',
                    border: '1px solid rgba(255,255,255,0.3)',
                    color: '#FFFFFF',
                    width: '28px',
                    height: '28px',
                    borderRadius: '50%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                  }}
                >
                  <ChevronLeft size={14} />
                </button>
                <span style={{ fontSize: '15px', fontWeight: 600, color: '#FFFFFF', minWidth: '110px', textAlign: 'center' }}>
                  {FULL_MONTHS[calViewMonth]} {calViewYear}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (calViewMonth === 11) {
                      setCalViewMonth(0);
                      setCalViewYear((y) => y + 1);
                    } else {
                      setCalViewMonth((m) => m + 1);
                    }
                  }}
                  style={{
                    background: 'transparent',
                    border: '1px solid rgba(255,255,255,0.3)',
                    color: '#FFFFFF',
                    width: '28px',
                    height: '28px',
                    borderRadius: '50%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                  }}
                >
                  <ChevronRight size={14} />
                </button>
              </div>

              <button
                type="button"
                onClick={() => setCalendarOpen(false)}
                aria-label="Close"
                style={{
                  background: 'rgba(255,255,255,0.08)',
                  border: 'none',
                  color: '#FFFFFF',
                  width: '28px',
                  height: '28px',
                  borderRadius: '50%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                }}
              >
                <X size={14} />
              </button>
            </div>

            {/* Weekdays */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '6px', textAlign: 'center' }}>
              {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((wd) => (
                <span key={wd} style={{ fontSize: '11px', color: '#888', fontWeight: 500 }}>
                  {wd}
                </span>
              ))}
            </div>

            {/* Days */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '6px' }}>
              {calCells.map((cell, idx) => {
                if (!cell.day || !cell.iso) {
                  return <div key={idx} style={{ aspectRatio: '1/1' }} />;
                }
                const isSelected = customDate === cell.iso;
                return (
                  <button
                    key={cell.iso}
                    type="button"
                    onClick={() => {
                      setCustomDate(cell.iso!);
                      setCalendarOpen(false);
                    }}
                    style={{
                      width: '100%',
                      aspectRatio: '1/1',
                      borderRadius: '50%',
                      border: isSelected ? 'none' : '1px solid rgba(255,255,255,0.06)',
                      background: isSelected ? '#FFFFFF' : 'rgba(255,255,255,0.04)',
                      color: isSelected ? '#000000' : '#FFFFFF',
                      fontSize: '13px',
                      fontWeight: 600,
                      cursor: 'pointer',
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

            {/* Footer Reset to Today */}
            <button
              type="button"
              onClick={() => {
                setCustomDate(null);
                setStepIndex(0);
                setCalendarOpen(false);
              }}
              style={{
                width: '100%',
                background: 'rgba(255,255,255,0.08)',
                border: 'none',
                color: '#FFFFFF',
                padding: '10px',
                borderRadius: '12px',
                fontSize: '13px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Today
            </button>
          </div>
        </div>,
        document.body
      )}

      <Footer />
      <div className="bottom-left-pattern" />
    </main>
  );
}
