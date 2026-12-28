'use client';

import React, { useEffect, useState, useMemo } from 'react';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import MeteorShower from '@/components/MeteorShower';
import { supabase } from '@/lib/supabase';
import {
  CheckCircle2,
  Clock,
  CircleDot,
  XCircle,
  Camera,
  Fingerprint,
  Layers,
  ChevronLeft,
  ChevronRight,
  Calendar,
  Sparkles,
  Wallet,
  Briefcase,
  ArrowRightLeft,
} from 'lucide-react';

interface AttendanceActivity {
  id: string;
  date: string;
  atn_token: string | null;
  user_id: string;
  user_name: string | null;
  image_link: string | null;
  checkin_time: string | null;
  checkin_status: string | null;
  check_out_time: string | null;
  check_out_status: string | null;
  punch_mode: string | null;
  final_status: string | null;
  decision: string | null;
  reason: string | null;
}

interface MonthlySummary {
  id: string;
  user_id: string;
  month: string;
  year: number;
  total_presents: number;
  total_lates: number;
  total_half_days: number;
  total_absents: number;
  penalty_deduction_days: number;
  applied_rules: Array<{ rule?: string; days?: number }>;
  final_payable_days: number;
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const SHORT_MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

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

function formatDate(dateStr: string): string {
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return `${String(d.getDate()).padStart(2, '0')} ${SHORT_MONTHS[d.getMonth()]}`;
}

function getStatusColor(status: string | null): string {
  const s = (status || '').toLowerCase();
  if (s.includes('on time') || s.includes('ontime') || s === 'present') return '#34BB88';
  if (s.includes('late')) return '#FFE76B';
  if (s.includes('half') || s.includes('quarter')) return '#4484FF';
  if (s.includes('absent')) return '#FD6579';
  return 'rgba(255,255,255,0.65)';
}

function getPunchModeIcon(mode: string | null) {
  const m = (mode || '').toLowerCase();
  if (m.includes('selfie') || m.includes('selfi')) {
    return (
      <span title="Selfie" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: '#4484FF' }}>
        <Camera size={16} />
      </span>
    );
  }
  if (m.includes('bio') || m.includes('finger')) {
    return (
      <span title="Biometric" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: '#34BB88' }}>
        <Fingerprint size={16} />
      </span>
    );
  }
  if (m.includes('hybrid')) {
    return (
      <span title="Hybrid" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: '#FFE76B' }}>
        <Layers size={16} />
      </span>
    );
  }
  return <span style={{ color: 'rgba(255,255,255,0.4)' }}>—</span>;
}

export default function AttendanceRecordsPage() {
  const now = new Date();
  const [selectedYear, setSelectedYear] = useState(now.getFullYear());
  const [selectedMonthIdx, setSelectedMonthIdx] = useState(now.getMonth()); // 0-11
  const [loading, setLoading] = useState(true);

  const [activities, setActivities] = useState<AttendanceActivity[]>([]);
  const [summary, setSummary] = useState<MonthlySummary | null>(null);
  const [salaryAmount, setSalaryAmount] = useState<number | null>(null);
  const [baseSalary, setBaseSalary] = useState<number | null>(null);
  const [holidaysCount, setHolidaysCount] = useState<number>(0);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const totalDaysInMonth = useMemo(
    () => new Date(selectedYear, selectedMonthIdx + 1, 0).getDate(),
    [selectedYear, selectedMonthIdx]
  );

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

        const monthStart = `${selectedYear}-${String(selectedMonthIdx + 1).padStart(2, '0')}-01`;
        const monthEnd = `${selectedYear}-${String(selectedMonthIdx + 1).padStart(2, '0')}-${String(
          totalDaysInMonth
        ).padStart(2, '0')}`;
        const monthName = MONTH_NAMES[selectedMonthIdx];
        const monthNumStr = String(selectedMonthIdx + 1).padStart(2, '0');

        const [actRes, sumRes, salRes, holRes, profRes] = await Promise.all([
          supabase
            .from('attendance_activities')
            .select('*')
            .eq('user_id', user.id)
            .gte('date', monthStart)
            .lte('date', monthEnd)
            .order('date', { ascending: false }),
          supabase
            .from('monthly_attendance_summary')
            .select('*')
            .eq('user_id', user.id)
            .eq('year', selectedYear)
            .in('month', [monthName, SHORT_MONTHS[selectedMonthIdx], monthNumStr, String(selectedMonthIdx + 1)])
            .maybeSingle(),
          supabase
            .from('salaries')
            .select('salary')
            .eq('user_id', user.id)
            .eq('year', selectedYear)
            .in('month', [monthName, SHORT_MONTHS[selectedMonthIdx], monthNumStr, String(selectedMonthIdx + 1)])
            .maybeSingle(),
          supabase
            .from('holiday_allowed')
            .select('id', { count: 'exact', head: true })
            .eq('user_id', user.id)
            .gte('set_on_date', monthStart)
            .lte('set_on_date', monthEnd),
          supabase
            .from('user_profiles')
            .select('in_hand_salary')
            .eq('user_id', user.id)
            .maybeSingle(),
        ]);

        if (!active) return;

        setActivities((actRes.data as AttendanceActivity[]) || []);
        setSummary((sumRes.data as MonthlySummary) || null);
        setSalaryAmount(salRes.data?.salary != null ? Number(salRes.data.salary) : null);
        setHolidaysCount(holRes.count || 0);
        setBaseSalary(profRes.data?.in_hand_salary != null ? Number(profRes.data.in_hand_salary) : null);
      } catch (err) {
        console.error('Attendance fetch error:', err);
      } finally {
        if (active) setLoading(false);
      }
    }

    fetchData();
    return () => {
      active = false;
    };
  }, [selectedYear, selectedMonthIdx, totalDaysInMonth]);

  // Raw KPI counts from attendance_activities (fallback to summary if empty)
  const kpiCounts = useMemo(() => {
    let onTime = 0;
    let late = 0;
    let halfDay = 0;
    let absent = 0;

    for (const row of activities) {
      const s = (row.checkin_status || row.final_status || '').toLowerCase();
      if (s.includes('on time') || s.includes('ontime') || s === 'present') onTime++;
      else if (s.includes('late')) late++;
      else if (s.includes('half') || s.includes('quarter')) halfDay++;
      else if (s.includes('absent')) absent++;
    }

    if (activities.length === 0 && summary) {
      return {
        onTime: Math.round(summary.total_presents || 0),
        late: summary.total_lates || 0,
        halfDay: summary.total_half_days || 0,
        absent: summary.total_absents || 0,
      };
    }

    return { onTime, late, halfDay, absent };
  }, [activities, summary]);

  // Conversion & Final counts from monthly_attendance_summary (or computed fallback)
  const conversion = useMemo(() => {
    const finalPresent = summary ? Number(summary.total_presents || 0) : kpiCounts.onTime + kpiCounts.late;
    const finalHalfDay = summary ? Number(summary.total_half_days || 0) : kpiCounts.halfDay;
    const finalAbsent = summary ? Number(summary.total_absents || 0) : kpiCounts.absent;
    const workingDays = summary
      ? Number(summary.final_payable_days || 0)
      : Math.max(0, finalPresent + finalHalfDay * 0.5);

    const effectiveWorkingTarget = Math.max(1, totalDaysInMonth - holidaysCount);
    const workingPct = Math.min(100, Math.round((workingDays / effectiveWorkingTarget) * 100));

    let finalPayout = salaryAmount;
    if (finalPayout == null && baseSalary != null) {
      finalPayout = Math.round((baseSalary / totalDaysInMonth) * workingDays);
    }

    return {
      finalPresent,
      finalHalfDay,
      finalAbsent,
      workingDays,
      workingPct,
      finalPayout: finalPayout ?? 0,
    };
  }, [summary, kpiCounts, totalDaysInMonth, holidaysCount, salaryAmount, baseSalary]);

  // Weekly / 5-bucket trend points for Graph Card
  const trendData = useMemo(() => {
    const buckets = [
      { label: 'W1', score: 0, count: 0 },
      { label: 'W2', score: 0, count: 0 },
      { label: 'W3', score: 0, count: 0 },
      { label: 'W4', score: 0, count: 0 },
      { label: 'W5', score: 0, count: 0 },
    ];

    for (const row of activities) {
      const day = Number(row.date.split('-')[2]) || 1;
      const idx = Math.min(4, Math.floor((day - 1) / 7));
      const s = (row.final_status || row.checkin_status || '').toLowerCase();
      let pts = 0;
      if (s.includes('on time') || s.includes('ontime') || s === 'present') pts = 100;
      else if (s.includes('late')) pts = 75;
      else if (s.includes('half') || s.includes('quarter')) pts = 50;
      else if (s.includes('absent')) pts = 0;
      buckets[idx].score += pts;
      buckets[idx].count += 1;
    }

    return buckets.map((b) => ({
      label: b.label,
      value: b.count > 0 ? Math.round(b.score / b.count) : 0,
    }));
  }, [activities]);

  // Modern Smooth Cubic Bezier Spline Path for Trend Graph
  const graphWidth = 520;
  const graphHeight = 230;
  const padLeft = 40;
  const padRight = 22;
  const padTop = 28;
  const padBottom = 22;
  const plotW = graphWidth - padLeft - padRight;
  const plotH = graphHeight - padTop - padBottom;

  const points = trendData.map((d, i) => {
    const x = padLeft + (i * plotW) / (trendData.length - 1);
    const y = padTop + plotH - (d.value / 100) * plotH;
    return { x, y, ...d };
  });

  const buildSmoothPath = (pts: typeof points) => {
    if (pts.length === 0) return '';
    let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const cpX = ((p0.x + p1.x) / 2).toFixed(1);
      d += ` C ${cpX} ${p0.y.toFixed(1)}, ${cpX} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
    }
    return d;
  };

  const linePath = buildSmoothPath(points);
  const baseY = (padTop + plotH).toFixed(1);
  const areaPath = `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${baseY} L ${points[0].x.toFixed(1)} ${baseY} Z`;

  const avgTrendScore = useMemo(() => {
    const active = trendData.filter((d) => d.value > 0);
    if (active.length === 0) return 0;
    return Math.round(active.reduce((acc, d) => acc + d.value, 0) / active.length);
  }, [trendData]);

  // 4-Ring Concentric Circular Bar Chart
  const ringDenominator = Math.max(1, totalDaysInMonth - holidaysCount);
  const rings = [
    { label: 'On Time', value: kpiCounts.onTime, color: '#34BB88', radius: 74 },
    { label: 'Late', value: kpiCounts.late, color: '#FFE76B', radius: 60 },
    { label: 'Half Day', value: kpiCounts.halfDay, color: '#4484FF', radius: 46 },
    { label: 'Absent', value: kpiCounts.absent, color: '#FD6579', radius: 32 },
  ];

  const kpiCards = [
    { label: 'On Time', value: kpiCounts.onTime, color: '#34BB88', image: '/chkin.png', marginLeft: '-40px' },
    { label: 'Late', value: kpiCounts.late, color: '#FFE76B', image: '/chkout.png', marginLeft: '-40px' },
    { label: 'Half Day', value: kpiCounts.halfDay, color: '#4484FF', image: '/brktime.png', flipImage: true, marginLeft: '-50px' },
    { label: 'Absent', value: kpiCounts.absent, color: '#FD6579', image: '/fnlst.png', scale: 1.25, marginTop: '24px', marginLeft: '-35px' },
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
        .ar-container {
          width: 100%;
          padding: 0 24px;
          display: flex;
          flex-direction: column;
          gap: 20px;
        }
        .ar-card {
          background-color: #262626;
          border: 1px solid rgba(255, 255, 255, 0.05);
          border-radius: 20px;
          padding: 16px 18px;
        }
        .ar-card-elevated {
          background-color: #363636;
          border: 1px solid rgba(255, 255, 255, 0.06);
          border-radius: 20px;
          padding: 16px 18px;
        }
        .ar-kpi-grid {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 16px;
        }
        .ar-stats-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 16px;
        }
        .ar-summary-grid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 16px;
        }
        .ar-table-box {
          background-color: #262626;
          border-radius: 16px;
          overflow: hidden;
          border: 1px solid rgba(255, 255, 255, 0.05);
        }
        .ar-table-wrap {
          width: 100%;
          overflow-x: auto;
        }
        .ar-table {
          width: 100%;
          border-collapse: collapse;
          min-width: 720px;
          text-align: left;
        }
        .ar-table thead tr {
          background-color: rgba(255, 255, 255, 0.02);
          border-bottom: 1px solid rgba(255, 255, 255, 0.05);
        }
        .ar-table th {
          padding: 16px;
          color: #888;
          font-size: 13px;
          font-weight: 500;
          white-space: nowrap;
        }
        .ar-table td {
          padding: 16px;
          font-size: 14px;
          color: #A3A3A3;
          border-bottom: 1px solid rgba(255, 255, 255, 0.05);
          vertical-align: middle;
          white-space: nowrap;
        }
        .ar-table tbody tr:last-child td {
          border-bottom: none;
        }
        @media (max-width: 960px) {
          .ar-kpi-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
          .ar-stats-grid {
            grid-template-columns: 1fr;
          }
          .ar-summary-grid {
            grid-template-columns: 1fr;
          }
        }
      `}</style>

      <Header category="Attendance" title="Attendance Record" actionButton={monthPicker} />

      <div className="ar-container">
        {/* ROW 1: 4 KPI Cards (Dashboard CarouselCards Style with Fox Images) */}
        <section className="ar-kpi-grid">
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
              {/* Card Background Pattern */}
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  borderRadius: '24px',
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

              {/* Left Fox Image */}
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

              {/* Top Right Title */}
              <div
                style={{
                  position: 'absolute',
                  top: '18px',
                  right: '20px',
                  zIndex: 3,
                }}
              >
                <span
                  style={{
                    color: 'var(--text-color)',
                    fontSize: '13px',
                    fontWeight: 500,
                  }}
                >
                  {card.label}
                </span>
              </div>

              {/* Bottom Frosted Blur Box */}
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
                  padding: '0 20px',
                  borderBottomLeftRadius: '24px',
                  borderBottomRightRadius: '24px',
                }}
              >
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', zIndex: 3 }}>
                  <span style={{ color: 'var(--text-color)', fontSize: '28px', fontWeight: 600, lineHeight: 1.1 }}>
                    {loading ? '—' : card.value}
                  </span>
                  <span
                    style={{
                      color: card.color,
                      fontSize: '10px',
                      fontWeight: 500,
                      letterSpacing: '0.6px',
                      textTransform: 'uppercase',
                    }}
                  >
                    {card.label}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </section>

        {/* ROW 2: 2 Statistics Cards */}
        <section className="ar-stats-grid">
          {/* Stats Card 1: Modern Smooth Trend Graph */}
          <div className="ar-card-elevated" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 style={{ fontSize: '16px', fontWeight: 600, margin: 0 }}>Trend</h2>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span
                  style={{
                    fontSize: '11px',
                    fontWeight: 600,
                    color: '#34BB88',
                    background: 'rgba(52, 187, 136, 0.14)',
                    padding: '4px 10px',
                    borderRadius: '999px',
                  }}
                >
                  {loading ? '—' : `${avgTrendScore}% Avg`}
                </span>
                <span style={{ fontSize: '12px', color: 'rgba(255,255,255,0.5)' }}>
                  {SHORT_MONTHS[selectedMonthIdx]} {String(selectedYear).slice(-2)}
                </span>
              </div>
            </div>

            <div style={{ width: '100%', height: '215px', display: 'flex', alignItems: 'center' }}>
              <svg
                viewBox={`0 0 ${graphWidth} ${graphHeight + 16}`}
                style={{ width: '100%', height: '100%', overflow: 'visible' }}
                onMouseLeave={() => setHoveredIdx(null)}
              >
                <defs>
                  <linearGradient id="modernTrendFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#34BB88" stopOpacity="0.42" />
                    <stop offset="65%" stopColor="#34BB88" stopOpacity="0.08" />
                    <stop offset="100%" stopColor="#34BB88" stopOpacity="0.0" />
                  </linearGradient>
                  <linearGradient id="modernTrendStroke" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor="#4484FF" />
                    <stop offset="50%" stopColor="#34BB88" />
                    <stop offset="100%" stopColor="#FFE76B" />
                  </linearGradient>
                  <filter id="trendGlow" x="-20%" y="-20%" width="140%" height="140%">
                    <feGaussianBlur stdDeviation="3" result="blur" />
                    <feMerge>
                      <feMergeNode in="blur" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>
                </defs>

                {/* Horizontal Grid Lines + Y-Axis Labels */}
                {[0, 50, 100].map((v) => {
                  const y = padTop + plotH - (v / 100) * plotH;
                  return (
                    <g key={v}>
                      <line
                        x1={padLeft}
                        y1={y}
                        x2={graphWidth - padRight}
                        y2={y}
                        stroke="rgba(255,255,255,0.07)"
                        strokeDasharray="3 5"
                      />
                      <text
                        x={padLeft - 8}
                        y={y + 4}
                        textAnchor="end"
                        fill="rgba(255,255,255,0.4)"
                        fontSize="10"
                      >
                        {v}%
                      </text>
                    </g>
                  );
                })}

                {/* Smooth Gradient Area */}
                <path d={areaPath} fill="url(#modernTrendFill)" />

                {/* Smooth Single-Color Curve */}
                <path
                  d={linePath}
                  fill="none"
                  stroke="#34BB88"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />

                {/* Interactive Crosshair, Nodes & Floating Tooltip */}
                {points.map((p, idx) => {
                  const isHovered = hoveredIdx === idx;
                  return (
                    <g
                      key={p.label}
                      style={{ cursor: 'pointer' }}
                      onMouseEnter={() => setHoveredIdx(idx)}
                    >
                      {/* Invisible wide hit area */}
                      <rect
                        x={p.x - 28}
                        y={padTop - 10}
                        width={56}
                        height={plotH + 34}
                        fill="transparent"
                      />

                      {isHovered && (
                        <line
                          x1={p.x}
                          y1={p.y}
                          x2={p.x}
                          y2={padTop + plotH}
                          stroke="rgba(52, 187, 136, 0.5)"
                          strokeWidth="1.2"
                          strokeDasharray="3 3"
                        />
                      )}

                      {isHovered && (
                        <circle
                          cx={p.x}
                          cy={p.y}
                          r="10"
                          fill="rgba(52, 187, 136, 0.22)"
                        />
                      )}

                      <circle
                        cx={p.x}
                        cy={p.y}
                        r={isHovered ? 5.5 : 4}
                        fill="#262626"
                        stroke="#34BB88"
                        strokeWidth={isHovered ? 3 : 2.5}
                        style={{ transition: 'all 0.2s ease' }}
                      />

                      {/* Floating Pill Tooltip on Hover */}
                      {isHovered && (
                        <g transform={`translate(${p.x}, ${Math.max(14, p.y - 22)})`}>
                          <rect
                            x="-22"
                            y="-11"
                            width="44"
                            height="20"
                            rx="10"
                            fill="#181818"
                            stroke="rgba(255,255,255,0.16)"
                            strokeWidth="1"
                          />
                          <text
                            x="0"
                            y="3"
                            textAnchor="middle"
                            fill="#FFFFFF"
                            fontSize="10"
                            fontWeight="600"
                          >
                            {p.value}%
                          </text>
                        </g>
                      )}

                      <text
                        x={p.x}
                        y={graphHeight + 8}
                        textAnchor="middle"
                        fill={isHovered ? '#FFFFFF' : 'rgba(255,255,255,0.5)'}
                        fontSize="11"
                        fontWeight={isHovered ? 600 : 400}
                      >
                        {p.label}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>

          {/* Stats Card 2: Exact Dashboard Progress Circle Card */}
          <div
            className="ar-card-elevated"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              position: 'relative',
              overflow: 'hidden',
              minHeight: '245px',
            }}
          >
            <div
              className="top-right-pattern"
              style={{ opacity: 0.15, right: 'auto', left: '-20px', top: '-20px', zIndex: 0 }}
            />
            <MeteorShower />

            {/* Total Days Badge */}
            <div
              style={{
                position: 'absolute',
                top: '14px',
                right: '14px',
                backgroundColor: 'rgba(255, 255, 255, 0.1)',
                color: 'var(--text-color)',
                padding: '4px 12px',
                borderRadius: '16px',
                fontSize: '12px',
                fontWeight: 600,
                zIndex: 10,
              }}
            >
              {totalDaysInMonth} Days
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '28px',
                position: 'relative',
                zIndex: 2,
              }}
            >
              {/* Left: Outer Progress Circle + Inner 4-Segment Circular Bar */}
              <div style={{ position: 'relative', display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
                {(() => {
                  const outerRadius = 80;
                  const outerCirc = 2 * Math.PI * outerRadius;
                  const outerOffset = outerCirc * (1 - conversion.workingPct / 100);

                  const innerRadius = 56;
                  const innerCirc = 2 * Math.PI * innerRadius;
                  const totalSegCount = Math.max(
                    1,
                    kpiCounts.onTime + kpiCounts.late + kpiCounts.halfDay + kpiCounts.absent
                  );
                  const innerSegments = [
                    { id: 1, value: kpiCounts.onTime, color: '#34BB88' },
                    { id: 2, value: kpiCounts.late, color: '#FFE76B' },
                    { id: 3, value: kpiCounts.halfDay, color: '#4484FF' },
                    { id: 4, value: kpiCounts.absent, color: '#FD6579' },
                  ];
                  let currentAngle = 0;

                  return (
                    <>
                      <svg width="192" height="192" style={{ transform: 'rotate(-90deg)' }}>
                        <circle
                          cx="96"
                          cy="96"
                          r={outerRadius}
                          style={{ stroke: '#e0e0e05a', strokeWidth: '13px', fill: 'none' }}
                        />
                        <circle
                          cx="96"
                          cy="96"
                          r={outerRadius}
                          style={{
                            stroke: '#4484FF',
                            strokeWidth: '13px',
                            fill: 'none',
                            strokeDasharray: outerCirc,
                            strokeDashoffset: loading ? outerCirc : outerOffset,
                            strokeLinecap: 'round',
                            transition: 'stroke-dashoffset 0.8s ease',
                          }}
                        />
                      </svg>

                      {/* Inner 4-Segment Ring */}
                      <div
                        style={{
                          position: 'absolute',
                          display: 'flex',
                          justifyContent: 'center',
                          alignItems: 'center',
                        }}
                      >
                        <svg width="140" height="140" style={{ transform: 'rotate(-90deg)' }}>
                          <circle
                            cx="70"
                            cy="70"
                            r={innerRadius}
                            style={{ stroke: '#e0e0e05a', strokeWidth: '13px', fill: 'none' }}
                          />
                          {innerSegments.map((seg) => {
                            const pct = (seg.value / totalSegCount) * 100;
                            const arcLen = (pct / 100) * innerCirc;
                            const offset = innerCirc - arcLen;
                            const rotate = currentAngle;
                            currentAngle += (pct / 100) * 360;
                            if (seg.value <= 0) return null;
                            return (
                              <circle
                                key={seg.id}
                                cx="70"
                                cy="70"
                                r={innerRadius}
                                style={{
                                  stroke: seg.color,
                                  strokeWidth: '13px',
                                  fill: 'none',
                                  strokeDasharray: innerCirc,
                                  strokeDashoffset: offset,
                                  transformOrigin: 'center',
                                  transform: `rotate(${rotate}deg)`,
                                  strokeLinecap: 'round',
                                  transition: 'stroke-dashoffset 0.8s ease, transform 0.8s ease',
                                }}
                              />
                            );
                          })}
                        </svg>
                      </div>

                      {/* Center % */}
                      <div
                        style={{
                          position: 'absolute',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          color: 'var(--text-color)',
                        }}
                      >
                        <span style={{ fontSize: '24px', fontWeight: 'bold' }}>
                          {loading ? '—' : `${conversion.workingPct}%`}
                        </span>
                        <span style={{ fontSize: '11px', color: 'rgba(255,255,255,0.6)', marginTop: '-2px' }}>
                          Working
                        </span>
                      </div>
                    </>
                  );
                })()}
              </div>

              {/* Vertical Divider */}
              <div
                style={{
                  width: '3px',
                  height: '155px',
                  backgroundColor: 'rgba(255, 255, 255, 0.2)',
                  borderRadius: '10px',
                }}
              />

              {/* Right: Working Days & Holidays */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                <div>
                  <p style={{ margin: 0, fontSize: '26px', fontWeight: 700, color: 'var(--text-color)', lineHeight: 1.15 }}>
                    {loading ? '—' : `${String(conversion.workingDays).padStart(2, '0')} Days`}
                  </p>
                  <p style={{ margin: '4px 0 0 0', fontSize: '14px', fontWeight: 500, color: 'rgba(255, 255, 255, 0.65)' }}>Working Days</p>
                </div>
                <div>
                  <p style={{ margin: 0, fontSize: '26px', fontWeight: 700, color: 'var(--text-color)', lineHeight: 1.15 }}>
                    {loading ? '—' : `${String(holidaysCount).padStart(2, '0')} Days`}
                  </p>
                  <p style={{ margin: '4px 0 0 0', fontSize: '14px', fontWeight: 500, color: 'rgba(255, 255, 255, 0.65)' }}>Holidays</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ROW 3: 3 Modern Summary Cards */}
        <section className="ar-summary-grid">
          {/* Card 1: Modern Conversion Card */}
          <div
            style={{
              background: 'linear-gradient(160deg, #2E2E2E 0%, #222222 100%)',
              border: '1px solid rgba(255, 255, 255, 0.08)',
              borderRadius: '20px',
              padding: '18px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: '14px',
              position: 'relative',
              overflow: 'hidden',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ fontSize: '15px', fontWeight: 600, margin: 0, color: '#FFFFFF' }}>Conversion</h3>
              <div
                style={{
                  width: '30px',
                  height: '30px',
                  borderRadius: '10px',
                  background: 'rgba(255,255,255,0.06)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <ArrowRightLeft size={15} color="rgba(255,255,255,0.75)" />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '10px' }}>
              {[
                { label: 'Present', value: conversion.finalPresent, color: '#34BB88' },
                { label: 'Halfday', value: conversion.finalHalfDay, color: '#4484FF' },
                { label: 'Absent', value: conversion.finalAbsent, color: '#FD6579' },
              ].map((item) => (
                <div
                  key={item.label}
                  style={{
                    background: 'rgba(255,255,255,0.035)',
                    border: '1px solid rgba(255,255,255,0.06)',
                    borderRadius: '14px',
                    padding: '10px 8px',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: '6px',
                    position: 'relative',
                    overflow: 'hidden',
                  }}
                >
                  <div
                    style={{
                      position: 'absolute',
                      top: 0,
                      left: '18%',
                      right: '18%',
                      height: '3px',
                      borderRadius: '0 0 4px 4px',
                      background: item.color,
                    }}
                  />
                  <span style={{ fontSize: '22px', fontWeight: 700, color: item.color, lineHeight: 1.1, marginTop: '2px' }}>
                    {loading ? '—' : item.value}
                  </span>
                  <span style={{ fontSize: '11px', fontWeight: 500, color: 'rgba(255,255,255,0.6)' }}>
                    {item.label}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Card 2: Modern Working Days Card */}
          <div
            style={{
              background: 'linear-gradient(145deg, rgba(68, 132, 255, 0.14) 0%, #242424 58%)',
              border: '1px solid rgba(68, 132, 255, 0.22)',
              borderRadius: '20px',
              padding: '18px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: '14px',
              position: 'relative',
              overflow: 'hidden',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ fontSize: '15px', fontWeight: 600, margin: 0, color: '#FFFFFF' }}>Working Days</h3>
              <span
                style={{
                  fontSize: '11px',
                  fontWeight: 600,
                  color: '#4484FF',
                  background: 'rgba(68, 132, 255, 0.15)',
                  padding: '4px 10px',
                  borderRadius: '999px',
                }}
              >
                {loading ? '—' : `${conversion.workingPct}%`}
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px' }}>
              <span style={{ fontSize: '36px', fontWeight: 700, color: '#FFFFFF', lineHeight: 1 }}>
                {loading ? '—' : conversion.workingDays}
              </span>
              <span style={{ fontSize: '14px', fontWeight: 500, color: 'rgba(255,255,255,0.5)' }}>
                / {totalDaysInMonth} Days
              </span>
            </div>

            {/* Progress Track */}
            <div
              style={{
                width: '100%',
                height: '6px',
                borderRadius: '999px',
                background: 'rgba(255,255,255,0.08)',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  width: `${loading ? 0 : conversion.workingPct}%`,
                  height: '100%',
                  borderRadius: '999px',
                  background: 'linear-gradient(90deg, #4484FF 0%, #34BB88 100%)',
                  transition: 'width 0.7s ease',
                }}
              />
            </div>
          </div>

          {/* Card 3: Modern Salary Payout Card */}
          <div
            style={{
              background: 'linear-gradient(145deg, rgba(52, 187, 136, 0.16) 0%, #242424 60%)',
              border: '1px solid rgba(52, 187, 136, 0.25)',
              borderRadius: '20px',
              padding: '18px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: '14px',
              position: 'relative',
              overflow: 'hidden',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ fontSize: '15px', fontWeight: 600, margin: 0, color: '#FFFFFF' }}>Salary Payout</h3>
              <div
                style={{
                  width: '30px',
                  height: '30px',
                  borderRadius: '10px',
                  background: 'rgba(52, 187, 136, 0.16)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Wallet size={15} color="#34BB88" />
              </div>
            </div>

            <div style={{ fontSize: '36px', fontWeight: 700, color: '#34BB88', lineHeight: 1 }}>
              {loading ? '—' : `₹${conversion.finalPayout.toLocaleString('en-IN')}`}
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '12px', color: 'rgba(255,255,255,0.5)' }}>
                {SHORT_MONTHS[selectedMonthIdx]} {selectedYear}
              </span>
              <span
                style={{
                  fontSize: '11px',
                  fontWeight: 600,
                  color: '#34BB88',
                  background: 'rgba(52, 187, 136, 0.12)',
                  padding: '3px 10px',
                  borderRadius: '999px',
                }}
              >
                {salaryAmount != null ? 'Final' : 'Estimated'}
              </span>
            </div>
          </div>
        </section>

        {/* ROW 4: Month Header + Records Table (Dashboard AllRecordsSection Style) */}
        <section style={{ marginTop: '12px' }}>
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
              {MONTH_NAMES[selectedMonthIdx]} {selectedYear}
            </h2>

            {/* Existing Dashboard Month Picker Buttons (Synced with Header) */}
            {monthPicker}
          </div>

          <div className="ar-table-box">
            <div className="ar-table-wrap">
              <table className="ar-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Check In</th>
                    <th>Check Out</th>
                    <th>Status</th>
                    <th>Mode</th>
                    <th>Final Status</th>
                    <th>Decision By</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={7} style={{ textAlign: 'center', padding: '36px', color: '#888' }}>
                        Loading...
                      </td>
                    </tr>
                  ) : activities.length === 0 ? (
                    <tr>
                      <td colSpan={7} style={{ textAlign: 'center', padding: '36px', color: '#888' }}>
                        No Records
                      </td>
                    </tr>
                  ) : (
                    activities.map((row) => {
                      const statusColor = getStatusColor(row.checkin_status);
                      const finalColor = getStatusColor(row.final_status || row.checkin_status);
                      return (
                        <tr key={row.id}>
                          <td style={{ color: 'var(--text-color)', fontWeight: 500 }}>{formatDate(row.date)}</td>
                          <td>{formatTime(row.checkin_time)}</td>
                          <td>{formatTime(row.check_out_time)}</td>
                          <td style={{ color: statusColor, fontWeight: 500 }}>
                            {row.checkin_status || '--'}
                          </td>
                          <td>{getPunchModeIcon(row.punch_mode)}</td>
                          <td style={{ color: finalColor, fontWeight: 500 }}>
                            {row.final_status || row.checkin_status || '--'}
                          </td>
                          <td>{row.decision || '--'}</td>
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
