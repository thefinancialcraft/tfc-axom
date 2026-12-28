'use client';

import React, { useEffect, useState, useMemo } from 'react';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import MeteorShower from '@/components/MeteorShower';
import { supabase } from '@/lib/supabase';
import { ChevronLeft, ChevronRight, ShieldCheck, Lock, PhoneCall, UserCheck } from 'lucide-react';

interface PaidLeaveRow {
  id: string;
  user_id: string;
  user_name: string | null;
  month: string;
  year: number;
  leave_allowed: number;
  leaves_pending: number;
  carry_forward: number;
  justification_pct: number;
}

interface HolidayRow {
  id: string;
  user_id: string;
  set_on_date: string;
  occasion: string | null;
  decision: string | null;
  reason: string | null;
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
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

export default function HolidaysAndLeavesPage() {
  const now = new Date();
  const [selectedYear, setSelectedYear] = useState(now.getFullYear());
  const [selectedMonthIdx, setSelectedMonthIdx] = useState(now.getMonth());
  const [loading, setLoading] = useState(true);

  const [isCaller, setIsCaller] = useState<boolean>(false);
  const [yearLeaves, setYearLeaves] = useState<PaidLeaveRow[]>([]);
  const [holidays, setHolidays] = useState<HolidayRow[]>([]);
  const [leaveDates, setLeaveDates] = useState<Set<string>>(new Set());

  const isCurrentMonth =
    selectedYear === now.getFullYear() && selectedMonthIdx === now.getMonth();

  const handlePrevMonth = () => {
    if (selectedMonthIdx === 0) {
      setSelectedMonthIdx(11);
      setSelectedYear((y) => y - 1);
    } else {
      setSelectedMonthIdx((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (isCurrentMonth) return;
    if (selectedMonthIdx === 11) {
      setSelectedMonthIdx(0);
      setSelectedYear((y) => y + 1);
    } else {
      setSelectedMonthIdx((m) => m + 1);
    }
  };

  useEffect(() => {
    let active = true;

    async function fetchData() {
      setLoading(true);
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();

        if (!user) {
          if (active) setLoading(false);
          return;
        }

        const totalDays = new Date(selectedYear, selectedMonthIdx + 1, 0).getDate();
        const monthStart = `${selectedYear}-${String(selectedMonthIdx + 1).padStart(2, '0')}-01`;
        const monthEnd = `${selectedYear}-${String(selectedMonthIdx + 1).padStart(2, '0')}-${String(totalDays).padStart(2, '0')}`;

        const [profRes, leavesRes, holRes, actRes] = await Promise.all([
          supabase
            .from('user_profiles')
            .select('is_caller')
            .eq('user_id', user.id)
            .maybeSingle(),
          supabase
            .from('paid_leaves')
            .select('*')
            .eq('user_id', user.id)
            .eq('year', selectedYear)
            .order('created_at', { ascending: false }),
          supabase
            .from('holiday_allowed')
            .select('id, user_id, set_on_date, occasion, decision, reason')
            .eq('user_id', user.id)
            .gte('set_on_date', monthStart)
            .lte('set_on_date', monthEnd)
            .order('set_on_date', { ascending: true }),
          supabase
            .from('attendance_activities')
            .select('date, checkin_status, final_status')
            .eq('user_id', user.id)
            .gte('date', monthStart)
            .lte('date', monthEnd),
        ]);

        if (!active) return;

        setIsCaller(Boolean(profRes.data?.is_caller));
        setYearLeaves((leavesRes.data as PaidLeaveRow[]) || []);
        setHolidays((holRes.data as HolidayRow[]) || []);

        const takenSet = new Set<string>();
        for (const a of (actRes.data as Array<{ date: string; checkin_status: string | null; final_status: string | null }>) || []) {
          const s = (a.final_status || a.checkin_status || '').toLowerCase();
          if (s.includes('leave') || s.includes('absent')) {
            takenSet.add(a.date);
          }
        }
        setLeaveDates(takenSet);
      } catch (err) {
        console.error('Holidays & Leaves fetch error:', err);
      } finally {
        if (active) setLoading(false);
      }
    }

    fetchData();
    return () => {
      active = false;
    };
  }, [selectedYear, selectedMonthIdx]);

  // Current selected month's paid_leaves row
  const currentMonthLeave = useMemo(() => {
    const full = MONTH_NAMES[selectedMonthIdx].toLowerCase();
    const short = SHORT_MONTHS[selectedMonthIdx].toLowerCase();
    const numStr = String(selectedMonthIdx + 1);
    const padStr = numStr.padStart(2, '0');

    return (
      yearLeaves.find((r) => {
        const m = (r.month || '').toLowerCase();
        return m === full || m === short || m === numStr || m === padStr;
      }) || null
    );
  }, [yearLeaves, selectedMonthIdx]);

  const metrics = useMemo(() => {
    const allowed = Number(currentMonthLeave?.leave_allowed || 0);
    const carryForward = Number(currentMonthLeave?.carry_forward || 0);
    const totalPool = allowed + carryForward;
    const pending = Number(currentMonthLeave?.leaves_pending || 0);
    const used = Math.max(0, totalPool - pending);
    const remainingPct = totalPool > 0 ? Math.min(100, Math.round((pending / totalPool) * 100)) : 0;
    const justificationPct =
      currentMonthLeave?.justification_pct != null ? Number(currentMonthLeave.justification_pct) : 100;
    const isEligible = !isCaller || justificationPct >= 100;

    return {
      allowed,
      carryForward,
      totalPool,
      used,
      pending,
      remainingPct,
      justificationPct,
      isEligible,
    };
  }, [currentMonthLeave, isCaller]);

  const kpiCards = [
    { label: 'Allowed', sub: 'MONTHLY', value: metrics.allowed, color: '#4484FF', image: '/chkin.png', marginLeft: '-40px' },
    { label: 'Carry Forward', sub: 'PREVIOUS', value: metrics.carryForward, color: '#FFE76B', image: '/chkout.png', marginLeft: '-40px' },
    { label: 'Used', sub: 'TAKEN', value: metrics.used, color: '#FD6579', image: '/brktime.png', flipImage: true, marginLeft: '-50px' },
    { label: 'Pending', sub: 'BALANCE', value: metrics.pending, color: '#34BB88', image: '/fnlst.png', scale: 1.25, marginTop: '24px', marginLeft: '-35px' },
  ];

  const monthPicker = (
    <div style={{ display: 'flex', alignItems: 'center' }}>
      <button
        onClick={handlePrevMonth}
        aria-label="Previous Month"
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
          fontSize: '15px',
          fontWeight: 500,
          minWidth: '58px',
          textAlign: 'center',
          marginLeft: '12px',
        }}
      >
        {SHORT_MONTHS[selectedMonthIdx]} {String(selectedYear).slice(-2)}
      </span>

      <div
        style={{
          width: isCurrentMonth ? '0px' : '32px',
          marginLeft: isCurrentMonth ? '0px' : '12px',
          opacity: isCurrentMonth ? 0 : 1,
          overflow: 'hidden',
          transition: 'all 0.3s ease',
          display: 'flex',
        }}
      >
        <button
          onClick={handleNextMonth}
          aria-label="Next Month"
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
    </div>
  );

  const ringRadius = 66;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringOffset = ringCirc * (1 - metrics.remainingPct / 100);

  // Build Calendar Grid for Selected Month (Monday-first like Dashboard CalendarSection)
  const holidayDateSet = useMemo(() => new Set(holidays.map((h) => h.set_on_date)), [holidays]);

  const calendarCells = useMemo(() => {
    const firstDay = new Date(selectedYear, selectedMonthIdx, 1).getDay(); // 0=Sun..6=Sat
    const startOffset = (firstDay + 6) % 7; // Convert to Mon=0..Sun=6
    const daysInMonth = new Date(selectedYear, selectedMonthIdx + 1, 0).getDate();

    const cells: Array<{ day: number | null; dateStr?: string; isHoliday?: boolean; isLeave?: boolean }> = [];
    for (let i = 0; i < startOffset; i++) {
      cells.push({ day: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${selectedYear}-${String(selectedMonthIdx + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({
        day: d,
        dateStr,
        isHoliday: holidayDateSet.has(dateStr),
        isLeave: leaveDates.has(dateStr),
      });
    }
    return cells;
  }, [selectedYear, selectedMonthIdx, holidayDateSet, leaveDates]);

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
        .hl-container {
          width: 100%;
          padding: 0 24px;
          display: flex;
          flex-direction: column;
          gap: 20px;
        }
        .hl-kpi-grid {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 16px;
        }
        .hl-status-grid {
          display: grid;
          grid-template-columns: 1.15fr 0.85fr 1.15fr;
          gap: 16px;
        }
        @keyframes hlCometSlide {
          0% { transform: translateX(-120%); opacity: 0; }
          20% { opacity: 1; }
          80% { opacity: 1; }
          100% { transform: translateX(320%); opacity: 0; }
        }
        @keyframes hlCometPalette {
          0%, 24.9% {
            background: linear-gradient(90deg, transparent 0%, #34BB88 55%, #4ADE80 100%);
            box-shadow: 0 0 12px rgba(52, 187, 136, 0.8);
          }
          25%, 49.9% {
            background: linear-gradient(90deg, transparent 0%, #4484FF 55%, #60A5FA 100%);
            box-shadow: 0 0 12px rgba(68, 132, 255, 0.8);
          }
          50%, 74.9% {
            background: linear-gradient(90deg, transparent 0%, #A855F7 55%, #C084FC 100%);
            box-shadow: 0 0 12px rgba(168, 85, 247, 0.8);
          }
          75%, 100% {
            background: linear-gradient(90deg, transparent 0%, #FFE76B 55%, #FD6579 100%);
            box-shadow: 0 0 12px rgba(255, 231, 107, 0.8);
          }
        }
        .hl-comet-beam {
          width: 38%;
          height: 100%;
          border-radius: 999px;
          animation:
            hlCometSlide 2.6s cubic-bezier(0.4, 0, 0.2, 1) infinite,
            hlCometPalette 10.4s linear infinite;
        }
        .hl-table-box {
          background-color: #262626;
          border-radius: 16px;
          overflow: hidden;
          border: 1px solid rgba(255, 255, 255, 0.05);
        }
        .hl-table-wrap {
          width: 100%;
          overflow-x: auto;
        }
        .hl-table {
          width: 100%;
          border-collapse: collapse;
          min-width: 640px;
          text-align: left;
        }
        .hl-table thead tr {
          background-color: rgba(255, 255, 255, 0.02);
          border-bottom: 1px solid rgba(255, 255, 255, 0.05);
        }
        .hl-table th {
          padding: 15px 16px;
          color: #888;
          font-size: 13px;
          font-weight: 500;
          white-space: nowrap;
        }
        .hl-table td {
          padding: 15px 16px;
          font-size: 14px;
          color: #A3A3A3;
          border-bottom: 1px solid rgba(255, 255, 255, 0.05);
          white-space: nowrap;
        }
        .hl-table tbody tr:last-child td {
          border-bottom: none;
        }
        @media (max-width: 960px) {
          .hl-kpi-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
          .hl-status-grid {
            grid-template-columns: 1fr;
          }
        }
      `}</style>

      <Header category="Attendance" title="Holidays & Leaves" actionButton={monthPicker} />

      <div className="hl-container">
        {/* ROW 1: 4 Fox KPI Cards */}
        <section className="hl-kpi-grid">
          {kpiCards.map((card) => (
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

        {/* ROW 2: 2 Cards — Upfront Calendar + Combined Eligibility & Balance Ring */}
        <section className="hl-status-grid">
          {/* Card 1 (Upfront): Dashboard-Style Calendar (Purple = Week Off, Red = Leave) */}
          <div
            style={{
              backgroundColor: '#262626',
              border: '1px solid rgba(255, 255, 255, 0.06)',
              borderRadius: '20px',
              padding: '20px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: '12px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
              <h2 style={{ fontSize: '16px', fontWeight: 600, margin: 0 }}>Calendar</h2>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', fontSize: '11px', color: 'rgba(255,255,255,0.65)' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                  <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: '#A855F7' }} />
                  Week Off
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                  <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: '#FD6579' }} />
                  Leave
                </span>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '6px', textAlign: 'center' }}>
              {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((wd) => (
                <span key={wd} style={{ fontSize: '11px', fontWeight: 500, color: 'rgba(255,255,255,0.45)' }}>
                  {wd}
                </span>
              ))}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '6px' }}>
              {calendarCells.map((cell, idx) => {
                if (cell.day === null) {
                  return (
                    <div
                      key={idx}
                      style={{
                        width: '100%',
                        aspectRatio: '1/1',
                        maxHeight: '42px',
                        borderRadius: '50%',
                        border: '1px solid rgba(255,255,255,0.04)',
                      }}
                    />
                  );
                }

                const dotColor = cell.isLeave ? '#FD6579' : cell.isHoliday ? '#A855F7' : null;

                return (
                  <div
                    key={cell.dateStr}
                    title={cell.isLeave ? 'Leave' : cell.isHoliday ? 'Week Off' : undefined}
                    style={{
                      width: '100%',
                      aspectRatio: '1/1',
                      maxHeight: '42px',
                      borderRadius: '50%',
                      background: cell.isLeave
                        ? 'rgba(253, 101, 121, 0.16)'
                        : cell.isHoliday
                        ? 'rgba(168, 85, 247, 0.18)'
                        : 'rgba(255, 255, 255, 0.04)',
                      border: cell.isLeave
                        ? '1px solid rgba(253, 101, 121, 0.4)'
                        : cell.isHoliday
                        ? '1px solid rgba(168, 85, 247, 0.45)'
                        : '1px solid transparent',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      position: 'relative',
                      fontSize: '13px',
                      fontWeight: 600,
                      color: '#FFFFFF',
                    }}
                  >
                    <span style={{ lineHeight: 1 }}>{cell.day}</span>
                    {dotColor && (
                      <span
                        style={{
                          width: '5px',
                          height: '5px',
                          borderRadius: '50%',
                          background: dotColor,
                          marginTop: '2px',
                        }}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Card 2 (Middle): Transparent Latest 3 Holidays with Top-to-Bottom Fade */}
          <div
            style={{
              backgroundColor: 'transparent',
              border: '1px solid transparent',
              borderRadius: '20px',
              padding: '20px 10px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'flex-start',
              gap: '14px',
              position: 'relative',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 style={{ fontSize: '16px', fontWeight: 600, margin: 0, color: 'var(--text-color)' }}>Latest Holidays</h2>
              <span style={{ fontSize: '11px', color: '#A855F7', fontWeight: 600 }}>Top 4</span>
            </div>

            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '12px',
                WebkitMaskImage: 'linear-gradient(to bottom, black 55%, rgba(0,0,0,0.25) 100%)',
                maskImage: 'linear-gradient(to bottom, black 55%, rgba(0,0,0,0.25) 100%)',
              }}
            >
              {loading ? (
                <div style={{ fontSize: '13px', color: 'rgba(255,255,255,0.4)', padding: '12px 0' }}>Loading...</div>
              ) : holidays.length === 0 ? (
                <div style={{ fontSize: '13px', color: 'rgba(255,255,255,0.4)', padding: '12px 0' }}>No Holidays</div>
              ) : (
                holidays.slice(-4).reverse().map((h, idx) => {
                  const opacities = [1, 0.8, 0.56, 0.34];
                  return (
                    <div
                      key={h.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '12px',
                        padding: '12px 14px',
                        borderRadius: '14px',
                        background: 'rgba(255, 255, 255, 0.03)',
                        border: '1px solid rgba(255, 255, 255, 0.05)',
                        opacity: opacities[idx] ?? 0.4,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                        <span
                          style={{
                            width: '8px',
                            height: '8px',
                            borderRadius: '50%',
                            background: '#A855F7',
                            boxShadow: '0 0 8px rgba(168,85,247,0.7)',
                            flexShrink: 0,
                          }}
                        />
                        <div style={{ minWidth: 0 }}>
                          <div
                            style={{
                              fontSize: '14px',
                              fontWeight: 600,
                              color: '#FFFFFF',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}
                          >
                            {h.occasion || 'Week Off'}
                          </div>
                          <div style={{ fontSize: '11px', color: 'rgba(255,255,255,0.55)', marginTop: '2px' }}>
                            {formatDate(h.set_on_date)} • {getDayName(h.set_on_date).slice(0, 3)}
                          </div>
                        </div>
                      </div>

                      <span
                        style={{
                          fontSize: '10px',
                          fontWeight: 600,
                          color: (h.decision || 'System').toLowerCase() === 'system' ? '#4484FF' : '#FFE76B',
                          textTransform: 'uppercase',
                          letterSpacing: '0.5px',
                          flexShrink: 0,
                        }}
                      >
                        {h.decision || 'System'}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Card 3 (Right): Redesigned Eligibility + Circular Balance Graph */}
          <div
            style={{
              background: 'linear-gradient(160deg, #323232 0%, #222222 100%)',
              border: '1px solid rgba(255, 255, 255, 0.08)',
              borderRadius: '20px',
              padding: '20px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: '16px',
              position: 'relative',
              overflow: 'hidden',
            }}
          >
            <div className="top-right-pattern" style={{ opacity: 0.12, right: 'auto', left: '-20px', top: '-20px', zIndex: 0 }} />
            <MeteorShower />

            {/* Top Header Row: Status + Role Pills */}
            <div style={{ position: 'relative', zIndex: 2, display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    fontSize: '12px',
                    fontWeight: 600,
                    padding: '5px 12px',
                    borderRadius: '999px',
                    background: metrics.isEligible ? 'rgba(52, 187, 136, 0.16)' : 'rgba(253, 101, 121, 0.16)',
                    border: `1px solid ${metrics.isEligible ? 'rgba(52, 187, 136, 0.35)' : 'rgba(253, 101, 121, 0.35)'}`,
                    color: metrics.isEligible ? '#34BB88' : '#FD6579',
                  }}
                >
                  {metrics.isEligible ? <ShieldCheck size={14} /> : <Lock size={14} />}
                  {loading ? '—' : metrics.isEligible ? 'Eligible' : 'Locked'}
                </span>

                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    fontSize: '11px',
                    fontWeight: 600,
                    padding: '5px 10px',
                    borderRadius: '999px',
                    background: 'rgba(255,255,255,0.07)',
                    color: 'rgba(255,255,255,0.85)',
                  }}
                >
                  {isCaller ? <PhoneCall size={12} /> : <UserCheck size={12} />}
                  {isCaller ? 'Caller' : 'Non-Caller'}
                </span>
              </div>

              {isCaller && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: 'rgba(255,255,255,0.55)' }}>
                    <span>Justification</span>
                    <span style={{ color: '#FFFFFF', fontWeight: 600 }}>{metrics.justificationPct}%</span>
                  </div>
                  <div style={{ width: '100%', height: '5px', borderRadius: '999px', background: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
                    <div
                      style={{
                        width: `${metrics.justificationPct}%`,
                        height: '100%',
                        borderRadius: '999px',
                        background: metrics.justificationPct >= 100 ? '#34BB88' : '#FD6579',
                        transition: 'width 0.6s ease',
                      }}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Bottom: Sleek Ring + Compact Metrics */}
            <div
              style={{
                flex: 1,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-around',
                gap: '16px',
                position: 'relative',
                zIndex: 2,
                padding: isCaller ? '0' : '12px 0',
              }}
            >
              <div style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <svg width="136" height="136" style={{ transform: 'rotate(-90deg)' }}>
                  <circle cx="68" cy="68" r="56" style={{ stroke: 'rgba(255,255,255,0.08)', strokeWidth: '10px', fill: 'none' }} />
                  <circle
                    cx="68"
                    cy="68"
                    r="56"
                    style={{
                      stroke: '#34BB88',
                      strokeWidth: '10px',
                      fill: 'none',
                      strokeDasharray: 2 * Math.PI * 56,
                      strokeDashoffset: loading ? 2 * Math.PI * 56 : 2 * Math.PI * 56 * (1 - metrics.remainingPct / 100),
                      strokeLinecap: 'round',
                      transition: 'stroke-dashoffset 0.8s ease',
                    }}
                  />
                </svg>
                <div style={{ position: 'absolute', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                  <span style={{ fontSize: '20px', fontWeight: 700, color: '#FFFFFF', lineHeight: 1 }}>
                    {loading ? '—' : `${metrics.remainingPct}%`}
                  </span>
                  <span style={{ fontSize: '10px', color: 'rgba(255,255,255,0.55)', marginTop: '3px' }}>Balance</span>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div
                  style={{
                    background: 'rgba(255,255,255,0.04)',
                    border: '1px solid rgba(255,255,255,0.06)',
                    borderRadius: '12px',
                    padding: '10px 14px',
                    minWidth: '106px',
                  }}
                >
                  <div style={{ fontSize: '20px', fontWeight: 700, color: '#FFFFFF', lineHeight: 1.1 }}>
                    {loading ? '—' : metrics.totalPool}
                  </div>
                  <div style={{ fontSize: '11px', color: 'rgba(255,255,255,0.55)', marginTop: '2px' }}>Total Pool</div>
                </div>

                <div
                  style={{
                    background: 'rgba(168,85,247,0.08)',
                    border: '1px solid rgba(168,85,247,0.2)',
                    borderRadius: '12px',
                    padding: '10px 14px',
                    minWidth: '106px',
                  }}
                >
                  <div style={{ fontSize: '20px', fontWeight: 700, color: '#A855F7', lineHeight: 1.1 }}>
                    {loading ? '—' : `${String(holidays.length).padStart(2, '0')}`}
                  </div>
                  <div style={{ fontSize: '11px', color: 'rgba(255,255,255,0.55)', marginTop: '2px' }}>Holidays</div>
                </div>
              </div>
            </div>

            {/* Bottom Animated Carry-Forward Flow Strip */}
            <div
              style={{
                position: 'relative',
                zIndex: 2,
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
                padding: '11px 14px',
                borderRadius: '14px',
                background: 'rgba(255,255,255,0.035)',
                border: '1px solid rgba(255,255,255,0.06)',
              }}
            >
              <span
                style={{
                  fontSize: '11px',
                  fontWeight: 600,
                  color: 'rgba(255,255,255,0.65)',
                  background: 'rgba(255,255,255,0.06)',
                  padding: '3px 8px',
                  borderRadius: '8px',
                  flexShrink: 0,
                }}
              >
                {SHORT_MONTHS[(selectedMonthIdx + 11) % 12]}
              </span>

              <div
                style={{
                  flex: 1,
                  height: '4px',
                  borderRadius: '999px',
                  background: 'rgba(255,255,255,0.08)',
                  overflow: 'hidden',
                  position: 'relative',
                }}
              >
                <div className="hl-comet-beam" />
              </div>

              <span
                style={{
                  fontSize: '11px',
                  fontWeight: 600,
                  color: '#34BB88',
                  background: 'rgba(52,187,136,0.14)',
                  border: '1px solid rgba(52,187,136,0.28)',
                  padding: '3px 8px',
                  borderRadius: '8px',
                  flexShrink: 0,
                }}
              >
                {SHORT_MONTHS[selectedMonthIdx]} +{metrics.carryForward}
              </span>
            </div>
          </div>
        </section>

        {/* ROW 3A: Holidays Table (Per-User holiday_allowed) */}
        <section style={{ marginTop: '8px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
            <h2 style={{ color: 'var(--text-color)', fontSize: '20px', fontWeight: 600, margin: 0 }}>
              Holidays — {MONTH_NAMES[selectedMonthIdx]} {selectedYear}
            </h2>
            <span
              style={{
                fontSize: '12px',
                fontWeight: 600,
                color: '#FFE76B',
                background: 'rgba(255, 231, 107, 0.12)',
                padding: '4px 12px',
                borderRadius: '999px',
              }}
            >
              {loading ? '—' : `${holidays.length} Week Offs`}
            </span>
          </div>

          <div className="hl-table-box">
            <div className="hl-table-wrap">
              <table className="hl-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Day</th>
                    <th>Occasion</th>
                    <th>Decision By</th>
                    <th>Reason</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={5} style={{ textAlign: 'center', padding: '32px', color: '#888' }}>
                        Loading...
                      </td>
                    </tr>
                  ) : holidays.length === 0 ? (
                    <tr>
                      <td colSpan={5} style={{ textAlign: 'center', padding: '32px', color: '#888' }}>
                        No Holidays
                      </td>
                    </tr>
                  ) : (
                    holidays.map((h) => {
                      const isSystem = (h.decision || 'System').toLowerCase() === 'system';
                      return (
                        <tr key={h.id}>
                          <td style={{ color: 'var(--text-color)', fontWeight: 500 }}>{formatDate(h.set_on_date)}</td>
                          <td>{getDayName(h.set_on_date)}</td>
                          <td style={{ color: 'var(--text-color)' }}>{h.occasion || 'Week Off'}</td>
                          <td>
                            <span
                              style={{
                                display: 'inline-block',
                                padding: '4px 10px',
                                borderRadius: '999px',
                                fontSize: '12px',
                                fontWeight: 500,
                                background: isSystem ? 'rgba(68,132,255,0.14)' : 'rgba(255,231,107,0.14)',
                                color: isSystem ? '#4484FF' : '#FFE76B',
                              }}
                            >
                              {h.decision || 'System'}
                            </span>
                          </td>
                          <td>{h.reason || '--'}</td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* ROW 3B: Leave History Table (paid_leaves) */}
        <section style={{ marginTop: '8px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
            <h2 style={{ color: 'var(--text-color)', fontSize: '20px', fontWeight: 600, margin: 0 }}>
              Leave History — {selectedYear}
            </h2>
          </div>

          <div className="hl-table-box">
            <div className="hl-table-wrap">
              <table className="hl-table">
                <thead>
                  <tr>
                    <th>Month</th>
                    <th>Carry Forward</th>
                    <th>Allowed</th>
                    <th>Used</th>
                    <th>Pending</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={6} style={{ textAlign: 'center', padding: '32px', color: '#888' }}>
                        Loading...
                      </td>
                    </tr>
                  ) : yearLeaves.length === 0 ? (
                    <tr>
                      <td colSpan={6} style={{ textAlign: 'center', padding: '32px', color: '#888' }}>
                        No Records
                      </td>
                    </tr>
                  ) : (
                    yearLeaves.map((l) => {
                      const pool = Number(l.leave_allowed || 0) + Number(l.carry_forward || 0);
                      const used = Math.max(0, pool - Number(l.leaves_pending || 0));
                      const hasBal = Number(l.leaves_pending || 0) > 0;
                      return (
                        <tr key={l.id}>
                          <td style={{ color: 'var(--text-color)', fontWeight: 500 }}>{l.month}</td>
                          <td style={{ color: '#FFE76B' }}>{l.carry_forward || 0}</td>
                          <td style={{ color: '#4484FF' }}>{l.leave_allowed || 0}</td>
                          <td style={{ color: '#FD6579' }}>{used}</td>
                          <td style={{ color: '#34BB88', fontWeight: 600 }}>{l.leaves_pending || 0}</td>
                          <td style={{ color: hasBal ? '#34BB88' : '#FD6579', fontWeight: 500 }}>
                            {hasBal ? 'Available' : 'Exhausted'}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      </div>

      <Footer />
      <div className="bottom-left-pattern" />
    </main>
  );
}
