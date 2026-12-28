'use client';

import React, { useEffect, useState } from 'react';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import MeteorShower from '@/components/MeteorShower';
import { supabase } from '@/lib/supabase';

interface TimingData {
  name: string;
  ontime_timing: string | null;
  late_timing: string | null;
  halfday_timing: string | null;
  quarter_timing: string | null;
  exit_timing: string | null;
  effective_from: string | null;
}

interface RuleItem {
  id: string;
  rule_name: string;
  metric_type: string;
  threshold_count: number;
  period: string;
  penalty_type: string;
  penalty_value: number;
  calculation_mode: string;
  priority: number;
}

interface UserConfig {
  branch: string | null;
  atn_mode: string | null;
  location_req: boolean;
  is_caller: boolean;
}

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function formatTime12(timeStr: string | null): string {
  if (!timeStr) return '--:--';
  const parts = timeStr.split(':');
  if (parts.length < 2) return timeStr;
  let h = Number(parts[0]);
  const m = parts[1];
  if (Number.isNaN(h)) return timeStr;
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${String(h).padStart(2, '0')}:${m} ${ampm}`;
}

function formatDate(dateStr: string | null): string {
  if (!dateStr) return '--';
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return `${String(d.getDate()).padStart(2, '0')} ${SHORT_MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

function formatLabel(val: string | null): string {
  if (!val) return '--';
  return val
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export default function RulesAndTimingPage() {
  const [loading, setLoading] = useState(true);
  const [timing, setTiming] = useState<TimingData | null>(null);
  const [ruleTemplateName, setRuleTemplateName] = useState<string>('Not Assigned');
  const [rules, setRules] = useState<RuleItem[]>([]);
  const [userConfig, setUserConfig] = useState<UserConfig>({
    branch: null,
    atn_mode: null,
    location_req: false,
    is_caller: false,
  });

  useEffect(() => {
    let active = true;

    async function fetchRulesAndTiming() {
      setLoading(true);
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();

        if (!user) {
          if (active) setLoading(false);
          return;
        }

        const [profRes, assignRes, directTimingRes] = await Promise.all([
          supabase
            .from('user_profiles')
            .select('branch, atn_mode, location_req, is_caller')
            .eq('user_id', user.id)
            .maybeSingle(),
          supabase
            .from('user_template_assignments')
            .select('timing_template_id, rule_template_id, effective_from')
            .eq('user_id', user.id)
            .order('effective_from', { ascending: false })
            .limit(1)
            .maybeSingle(),
          supabase
            .from('office_timings')
            .select('seton_date, ontime_timing, late_timing, halfday_timing, quarter_timing, exit_timing')
            .eq('user_id', user.id)
            .order('seton_date', { ascending: false })
            .limit(1)
            .maybeSingle(),
        ]);

        if (!active) return;

        if (profRes.data) {
          setUserConfig({
            branch: profRes.data.branch || null,
            atn_mode: profRes.data.atn_mode || null,
            location_req: Boolean(profRes.data.location_req),
            is_caller: Boolean(profRes.data.is_caller),
          });
        }

        const assignment = assignRes.data;

        // Fetch assigned timing template (or fallback to office_timings)
        if (assignment?.timing_template_id) {
          const { data: tData } = await supabase
            .from('timing_templates')
            .select('name, ontime_timing, late_timing, halfday_timing, quarter_timing, exit_timing')
            .eq('id', assignment.timing_template_id)
            .maybeSingle();

          if (active && tData) {
            setTiming({
              name: tData.name,
              ontime_timing: tData.ontime_timing,
              late_timing: tData.late_timing,
              halfday_timing: tData.halfday_timing,
              quarter_timing: tData.quarter_timing,
              exit_timing: tData.exit_timing,
              effective_from: assignment.effective_from || null,
            });
          }
        } else if (directTimingRes.data) {
          const d = directTimingRes.data;
          setTiming({
            name: 'Custom Timing',
            ontime_timing: d.ontime_timing,
            late_timing: d.late_timing,
            halfday_timing: d.halfday_timing,
            quarter_timing: d.quarter_timing,
            exit_timing: d.exit_timing,
            effective_from: d.seton_date || null,
          });
        }

        // Fetch assigned rule template + items
        if (assignment?.rule_template_id) {
          const [rtRes, itemsRes] = await Promise.all([
            supabase
              .from('rule_templates')
              .select('name')
              .eq('id', assignment.rule_template_id)
              .maybeSingle(),
            supabase
              .from('rule_template_items')
              .select('id, rule_name, metric_type, threshold_count, period, penalty_type, penalty_value, calculation_mode, priority')
              .eq('rule_template_id', assignment.rule_template_id)
              .eq('is_active', true)
              .order('priority', { ascending: true }),
          ]);

          if (active) {
            if (rtRes.data?.name) setRuleTemplateName(rtRes.data.name);
            setRules((itemsRes.data as RuleItem[]) || []);
          }
        }
      } catch (err) {
        console.error('Rules & Timing fetch error:', err);
      } finally {
        if (active) setLoading(false);
      }
    }

    fetchRulesAndTiming();
    return () => {
      active = false;
    };
  }, []);

  const kpiCards = [
    { label: 'On Time', sub: 'CHECK-IN', value: formatTime12(timing?.ontime_timing || null), color: '#34BB88', image: '/chkin.png', marginLeft: '-40px' },
    { label: 'Late', sub: 'CUTOFF', value: formatTime12(timing?.late_timing || null), color: '#FFE76B', image: '/chkout.png', marginLeft: '-40px' },
    { label: 'Half Day', sub: 'CUTOFF', value: formatTime12(timing?.halfday_timing || null), color: '#4484FF', image: '/brktime.png', flipImage: true, marginLeft: '-50px' },
    { label: 'Exit', sub: 'CHECK-OUT', value: formatTime12(timing?.exit_timing || null), color: '#FD6579', image: '/fnlst.png', scale: 1.25, marginTop: '24px', marginLeft: '-35px' },
  ];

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
        .rt-wrap {
          width: 100%;
          padding: 0 24px;
          display: flex;
          flex-direction: column;
          gap: 20px;
        }
        .rt-kpi-grid {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 16px;
        }
        .rt-info-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 16px;
        }
        .rt-table-box {
          background-color: #262626;
          border-radius: 16px;
          overflow: hidden;
          border: 1px solid rgba(255, 255, 255, 0.05);
        }
        .rt-table-scroll {
          width: 100%;
          overflow-x: auto;
        }
        .rt-table {
          width: 100%;
          border-collapse: collapse;
          min-width: 640px;
          text-align: left;
        }
        .rt-table thead tr {
          background-color: rgba(255, 255, 255, 0.02);
          border-bottom: 1px solid rgba(255, 255, 255, 0.05);
        }
        .rt-table th {
          padding: 15px 16px;
          color: #888;
          font-size: 13px;
          font-weight: 500;
          white-space: nowrap;
        }
        .rt-table td {
          padding: 15px 16px;
          font-size: 14px;
          color: #A3A3A3;
          border-bottom: 1px solid rgba(255, 255, 255, 0.05);
          white-space: nowrap;
        }
        .rt-table tbody tr:last-child td {
          border-bottom: none;
        }
        @media (max-width: 960px) {
          .rt-kpi-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
          .rt-info-grid {
            grid-template-columns: 1fr;
          }
        }
      `}</style>

      <Header category="Attendance" title="Rules & Timing" />

      <div className="rt-wrap">
        {/* ROW 1: 4 Fox KPI Cards (Shift Timings) */}
        <section className="rt-kpi-grid">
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
                  <span style={{ color: 'var(--text-color)', fontSize: '20px', fontWeight: 600, lineHeight: 1.1 }}>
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

        {/* ROW 2: 2 Clean Dashboard Cards (Office Timing Details + Rule Template) */}
        <section className="rt-info-grid">
          {/* Card 1: Office Timing Config */}
          <div
            style={{
              backgroundColor: '#262626',
              border: '1px solid rgba(255, 255, 255, 0.05)',
              borderRadius: '20px',
              padding: '18px 20px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: '16px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 style={{ fontSize: '16px', fontWeight: 600, margin: 0, color: '#FFFFFF' }}>Office Timing</h2>
              <span style={{ fontSize: '12px', color: '#A3A3A3' }}>
                {loading ? '—' : timing?.name || 'Not Assigned'}
              </span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '12px' }}>
              <div>
                <div style={{ fontSize: '11px', color: '#888' }}>Quarter Day</div>
                <div style={{ fontSize: '15px', fontWeight: 600, color: '#FFFFFF', marginTop: '2px' }}>
                  {loading ? '—' : formatTime12(timing?.quarter_timing || null)}
                </div>
              </div>
              <div>
                <div style={{ fontSize: '11px', color: '#888' }}>Branch</div>
                <div style={{ fontSize: '15px', fontWeight: 600, color: '#FFFFFF', marginTop: '2px' }}>
                  {loading ? '—' : userConfig.branch || '--'}
                </div>
              </div>
              <div>
                <div style={{ fontSize: '11px', color: '#888' }}>Effective From</div>
                <div style={{ fontSize: '13px', fontWeight: 600, color: '#FFFFFF', marginTop: '4px' }}>
                  {loading ? '—' : formatDate(timing?.effective_from || null)}
                </div>
              </div>
            </div>
          </div>

          {/* Card 2: Attendance Policy & Rule Template */}
          <div
            style={{
              backgroundColor: '#262626',
              border: '1px solid rgba(255, 255, 255, 0.05)',
              borderRadius: '20px',
              padding: '18px 20px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: '16px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 style={{ fontSize: '16px', fontWeight: 600, margin: 0, color: '#FFFFFF' }}>Rule Template</h2>
              <span style={{ fontSize: '12px', color: '#4ADE80', fontWeight: 600 }}>
                {loading ? '—' : ruleTemplateName}
              </span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '12px' }}>
              <div>
                <div style={{ fontSize: '11px', color: '#888' }}>Punch Mode</div>
                <div style={{ fontSize: '15px', fontWeight: 600, color: '#FFFFFF', marginTop: '2px' }}>
                  {loading ? '—' : formatLabel(userConfig.atn_mode)}
                </div>
              </div>
              <div>
                <div style={{ fontSize: '11px', color: '#888' }}>Location</div>
                <div style={{ fontSize: '15px', fontWeight: 600, color: '#FFFFFF', marginTop: '2px' }}>
                  {loading ? '—' : userConfig.location_req ? 'Required' : 'Optional'}
                </div>
              </div>
              <div>
                <div style={{ fontSize: '11px', color: '#888' }}>Profile Type</div>
                <div style={{ fontSize: '15px', fontWeight: 600, color: '#FFFFFF', marginTop: '2px' }}>
                  {loading ? '—' : userConfig.is_caller ? 'Caller' : 'Non-Caller'}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ROW 3: Attendance Rules Table */}
        <section style={{ marginTop: '6px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
            <h2 style={{ color: 'var(--text-color)', fontSize: '20px', fontWeight: 600, margin: 0 }}>
              Attendance Rules
            </h2>
            <span style={{ fontSize: '12px', fontWeight: 500, color: '#A3A3A3', background: 'rgba(255,255,255,0.06)', padding: '4px 12px', borderRadius: '999px' }}>
              {loading ? '—' : `${rules.length} Active`}
            </span>
          </div>

          <div className="rt-table-box">
            <div className="rt-table-scroll">
              <table className="rt-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Rule</th>
                    <th>Trigger</th>
                    <th>Period</th>
                    <th>Penalty</th>
                    <th>Mode</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={6} style={{ textAlign: 'center', padding: '32px', color: '#888' }}>
                        Loading...
                      </td>
                    </tr>
                  ) : rules.length === 0 ? (
                    <tr>
                      <td colSpan={6} style={{ textAlign: 'center', padding: '32px', color: '#888' }}>
                        No Rules Assigned
                      </td>
                    </tr>
                  ) : (
                    rules.map((r, idx) => (
                      <tr key={r.id}>
                        <td style={{ color: '#888', fontWeight: 600 }}>#{idx + 1}</td>
                        <td style={{ color: '#FFFFFF', fontWeight: 500 }}>{r.rule_name}</td>
                        <td style={{ color: '#FFFFFF' }}>
                          {r.threshold_count} {formatLabel(r.metric_type)}
                        </td>
                        <td>{formatLabel(r.period)}</td>
                        <td style={{ color: '#4ADE80', fontWeight: 500 }}>
                          {formatLabel(r.penalty_type)} ({r.penalty_value})
                        </td>
                        <td>{formatLabel(r.calculation_mode)}</td>
                      </tr>
                    ))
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
