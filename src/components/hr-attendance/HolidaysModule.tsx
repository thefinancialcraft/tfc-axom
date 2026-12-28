'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { Plus, Trash2, Calendar as CalendarIcon, RotateCcw, ChevronLeft, ChevronRight, Loader2 } from 'lucide-react';
import { EmployeeProfile, HRModal, CustomDatePicker, ScopeSelector, TargetScope, resolveScopeTargets, MONTH_NAMES, SHORT_MONTHS } from './types';

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function formatHolidayDate(iso: string) {
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return { dateLabel: iso, dayLabel: '--' };
  return {
    dateLabel: `${String(d.getDate()).padStart(2, '0')} ${SHORT_MONTHS[d.getMonth()]} ${d.getFullYear()}`,
    dayLabel: DAY_NAMES[d.getDay()],
  };
}

interface HolidayRow {
  id: string;
  user_id: string;
  user_name: string | null;
  set_on_date: string;
  occasion: string | null;
  decision: string | null;
  applied_to?: string | null;
  reason: string | null;
}

export default function HolidaysModule({
  employees,
  selectedYear,
  selectedMonthIdx,
  onSaved,
  monthPickerControl,
}: {
  employees: EmployeeProfile[];
  selectedYear: number;
  selectedMonthIdx: number;
  onSaved: (msg: string) => void;
  monthPickerControl?: React.ReactNode;
}) {
  const router = useRouter();
  const [holidays, setHolidays] = useState<HolidayRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [filterDate, setFilterDate] = useState<string>('');
  const [datePickerOpen, setDatePickerOpen] = useState(false);

  const [manualModal, setManualModal] = useState(false);
  const [mScope, setMScope] = useState<TargetScope>('everyone');
  const [mBranch, setMBranch] = useState('Branch A');
  const [mUser, setMUser] = useState('');
  const [mDate, setMDate] = useState(new Date().toISOString().slice(0, 10));
  const [calYear, setCalYear] = useState(selectedYear);
  const [calMonthIdx, setCalMonthIdx] = useState(selectedMonthIdx);
  const [mOccasion, setMOccasion] = useState('Holiday');
  const [mReason, setMReason] = useState('');

  useEffect(() => {
    setCalYear(selectedYear);
    setCalMonthIdx(selectedMonthIdx);
  }, [selectedYear, selectedMonthIdx]);

  const existingOffMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const h of holidays) {
      if (!map.has(h.set_on_date)) map.set(h.set_on_date, h.occasion || 'Week Off');
    }
    return map;
  }, [holidays]);

  const fetchHolidays = async () => {
    setLoading(true);
    const pad = (n: number) => String(n).padStart(2, '0');
    const lastDay = new Date(selectedYear, selectedMonthIdx + 1, 0).getDate();
    const start = `${selectedYear}-${pad(selectedMonthIdx + 1)}-01`;
    const end = `${selectedYear}-${pad(selectedMonthIdx + 1)}-${pad(lastDay)}`;

    const { data } = await supabase
      .from('holiday_allowed')
      .select('id, user_id, user_name, set_on_date, occasion, decision, applied_to, reason')
      .gte('set_on_date', start)
      .lte('set_on_date', end)
      .order('set_on_date', { ascending: true });

    setHolidays((data as HolidayRow[]) || []);
    setLoading(false);
  };

  useEffect(() => {
    fetchHolidays();
  }, [selectedYear, selectedMonthIdx]);

  const addManualOff = async () => {
    const targets = resolveScopeTargets(employees, mScope, mBranch, mUser);
    if (targets.length === 0 || !mDate) return;

    let decisionLabel = 'Manual';
    const { data: authData } = await supabase.auth.getUser();
    if (authData?.user) {
      const { data: actor } = await supabase
        .from('user_profiles')
        .select('user_name, employee_id')
        .eq('user_id', authData.user.id)
        .maybeSingle();
      if (actor?.user_name) {
        decisionLabel = actor.employee_id ? `${actor.user_name} (${actor.employee_id})` : actor.user_name;
      }
    }

    const appliedLabel =
      mScope === 'everyone'
        ? 'Everyone'
        : mScope === 'branch'
          ? mBranch
          : `${targets.length} ${targets.length === 1 ? 'Employee' : 'Employees'}`;

    const rowsToInsert = targets.map((emp) => ({
      user_id: emp.user_id,
      user_name: emp.user_name || null,
      set_on_date: mDate,
      occasion: mOccasion || 'Week Off',
      decision: decisionLabel,
      applied_to: appliedLabel,
      reason: mReason || null,
    }));
    await supabase.from('holiday_allowed').insert(rowsToInsert);
    setMReason('');
    setManualModal(false);
    onSaved(`Holiday Added (${targets.length})`);
    fetchHolidays();
  };

  const groupedHolidays = useMemo(() => {
    const empMap = new Map(employees.map((e) => [e.user_id, e]));
    const branchCounts = new Map<string, number>();
    for (const e of employees) {
      if (e.branch) branchCounts.set(e.branch, (branchCounts.get(e.branch) || 0) + 1);
    }

    const map = new Map<
      string,
      {
        key: string;
        ids: string[];
        userIds: Set<string>;
        set_on_date: string;
        occasion: string;
        decision: string;
        savedAppliedTo: string;
        reason: string;
      }
    >();
    for (const h of holidays) {
      const occ = h.occasion || 'Week Off';
      const dec = h.decision || 'System';
      const key = `${h.set_on_date}|${occ}|${dec}`;
      const existing = map.get(key);
      if (existing) {
        existing.ids.push(h.id);
        existing.userIds.add(h.user_id);
        if (!existing.savedAppliedTo && h.applied_to) existing.savedAppliedTo = h.applied_to;
        if (!existing.reason && h.reason) existing.reason = h.reason;
      } else {
        map.set(key, {
          key,
          ids: [h.id],
          userIds: new Set([h.user_id]),
          set_on_date: h.set_on_date,
          occasion: occ,
          decision: dec,
          savedAppliedTo: h.applied_to || '',
          reason: h.reason || '',
        });
      }
    }

    return Array.from(map.values())
      .map((g) => {
        let appliedTo = g.savedAppliedTo || `${g.userIds.size} ${g.userIds.size === 1 ? 'Employee' : 'Employees'}`;
        if (!g.savedAppliedTo) {
          if (employees.length > 0 && g.userIds.size >= employees.length) {
            appliedTo = 'Everyone';
          } else if (g.userIds.size > 0) {
            const branches = new Set(
              Array.from(g.userIds)
                .map((uid) => empMap.get(uid)?.branch || '')
                .filter(Boolean)
            );
            if (branches.size === 1) {
              const bName = Array.from(branches)[0];
              if (branchCounts.get(bName) === g.userIds.size) {
                appliedTo = bName;
              }
            }
          }
        }
        return { ...g, appliedTo };
      })
      .filter((item) => (!filterDate ? true : item.set_on_date === filterDate))
      .sort((a, b) => a.set_on_date.localeCompare(b.set_on_date));
  }, [holidays, employees, filterDate]);

  const removeHolidayGroup = async (key: string, ids: string[]) => {
    if (busyKey) return;
    setBusyKey(key);
    try {
      await supabase.from('holiday_allowed').delete().in('id', ids);
      onSaved('Marked Working');
      await fetchHolidays();
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
        {monthPickerControl}

        {filterDate && (
          <button
            type="button"
            onClick={() => setFilterDate('')}
            title="Reset Date Filter"
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '50%',
              background: 'transparent',
              border: '1px solid rgba(255,255,255,0.4)',
              color: '#FFFFFF',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <RotateCcw size={14} />
          </button>
        )}

        <button
          type="button"
          onClick={() => setDatePickerOpen(true)}
          title={filterDate ? `Filtered: ${filterDate}` : 'Pick Date'}
          style={{
            width: '32px',
            height: '32px',
            borderRadius: '50%',
            background: filterDate ? '#FFFFFF' : 'transparent',
            border: '1px solid rgba(255,255,255,0.4)',
            color: filterDate ? '#000000' : '#FFFFFF',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
          }}
        >
          <CalendarIcon size={14} />
        </button>

        <button
          type="button"
          onClick={() => setManualModal(true)}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: '#FFFFFF', color: '#000', border: 'none', padding: '8px 14px', borderRadius: '12px', fontSize: '13px', fontWeight: 600, cursor: 'pointer' }}
        >
          <Plus size={14} /> Manual Off
        </button>
      </div>

      <div className="hr-table-box">
        <div className="hr-table-scroll">
          <table className="hr-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Day</th>
                <th>Occasion</th>
                <th>Applied To</th>
                <th>Decision</th>
                <th>Reason</th>
                <th style={{ textAlign: 'right' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7} style={{ textAlign: 'center', padding: '32px' }}>Loading...</td></tr>
              ) : groupedHolidays.length === 0 ? (
                <tr><td colSpan={7} style={{ textAlign: 'center', padding: '32px' }}>No Holidays</td></tr>
              ) : (
                groupedHolidays.map((h) => {
                  const { dateLabel, dayLabel } = formatHolidayDate(h.set_on_date);
                  const targetUrl = `/hr/attendance/holidays/${encodeURIComponent(h.set_on_date)}`;
                  return (
                    <tr
                      key={h.key}
                      onClick={() => router.push(targetUrl)}
                      style={{ cursor: 'pointer', transition: 'background 0.15s ease' }}
                      onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.03)'; }}
                      onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
                    >
                      <td style={{ color: '#FFFFFF', fontWeight: 500 }}>
                        <Link
                          href={targetUrl}
                          onClick={(e) => e.stopPropagation()}
                          style={{ color: '#FFFFFF', textDecoration: 'none', display: 'block' }}
                        >
                          {dateLabel}
                        </Link>
                      </td>
                      <td style={{ color: dayLabel === 'Sunday' ? '#A855F7' : '#D4D4D4', fontWeight: 500 }}>{dayLabel}</td>
                      <td style={{ color: '#FFFFFF' }}>{h.occasion}</td>
                      <td style={{ color: '#D4D4D4', fontWeight: 500 }}>{h.appliedTo}</td>
                      <td>{h.decision}</td>
                      <td>{h.reason || '--'}</td>
                      <td style={{ textAlign: 'right' }} onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          disabled={busyKey === h.key}
                          onClick={() => removeHolidayGroup(h.key, h.ids)}
                          title="Mark Working"
                          style={{ background: 'rgba(255,255,255,0.06)', border: 'none', color: '#A3A3A3', padding: '6px 10px', borderRadius: '8px', cursor: busyKey === h.key ? 'not-allowed' : 'pointer', opacity: busyKey === h.key ? 0.7 : 1, display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '12px' }}
                        >
                          {busyKey === h.key ? (
                            <Loader2 size={12} style={{ animation: 'spin 0.8s linear infinite' }} />
                          ) : (
                            <Trash2 size={12} />
                          )}
                          {busyKey === h.key ? 'Updating...' : 'Working'}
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

      <HRModal open={manualModal} maxWidth="760px" title="Add Manual Off" onClose={() => setManualModal(false)}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px', alignItems: 'start' }}>
          {/* Left: Interactive Calendar with Existing Off Indicators */}
          <div style={{ background: '#1A1A1A', border: '1px solid #2E2E2E', borderRadius: '16px', padding: '14px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <button
                type="button"
                onClick={() => {
                  if (calMonthIdx === 0) {
                    setCalMonthIdx(11);
                    setCalYear((y) => y - 1);
                  } else {
                    setCalMonthIdx((m) => m - 1);
                  }
                }}
                style={{ width: '28px', height: '28px', borderRadius: '50%', background: 'transparent', border: '1px solid rgba(255,255,255,0.2)', color: '#FFFFFF', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
              >
                <ChevronLeft size={14} />
              </button>
              <span style={{ fontSize: '13.5px', fontWeight: 600, color: '#FFFFFF' }}>
                {MONTH_NAMES[calMonthIdx]} {calYear}
              </span>
              <button
                type="button"
                onClick={() => {
                  if (calMonthIdx === 11) {
                    setCalMonthIdx(0);
                    setCalYear((y) => y + 1);
                  } else {
                    setCalMonthIdx((m) => m + 1);
                  }
                }}
                style={{ width: '28px', height: '28px', borderRadius: '50%', background: 'transparent', border: '1px solid rgba(255,255,255,0.2)', color: '#FFFFFF', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
              >
                <ChevronRight size={14} />
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '4px', marginBottom: '6px', textAlign: 'center' }}>
              {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d) => (
                <span key={d} style={{ fontSize: '10.5px', color: '#737373', fontWeight: 600 }}>{d}</span>
              ))}
            </div>

            {(() => {
              const firstDay = new Date(calYear, calMonthIdx, 1).getDay();
              const daysInMonth = new Date(calYear, calMonthIdx + 1, 0).getDate();
              const pad = (n: number) => String(n).padStart(2, '0');
              const cells: Array<number | null> = [
                ...Array(firstDay).fill(null),
                ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
              ];
              return (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '4px', justifyItems: 'center' }}>
                  {cells.map((day, idx) => {
                    if (!day) return <div key={`empty-${idx}`} style={{ width: '34px', height: '34px' }} />;
                    const iso = `${calYear}-${pad(calMonthIdx + 1)}-${pad(day)}`;
                    const isSelected = mDate === iso;
                    const existingOcc = existingOffMap.get(iso);
                    return (
                      <button
                        key={iso}
                        type="button"
                        title={existingOcc ? `Off: ${existingOcc}` : iso}
                        onClick={() => setMDate(iso)}
                        style={{
                          width: '34px',
                          height: '34px',
                          borderRadius: '50%',
                          border: existingOcc && !isSelected ? '1.5px solid #A855F7' : 'none',
                          background: isSelected ? '#FFFFFF' : existingOcc ? 'rgba(168, 85, 247, 0.18)' : 'transparent',
                          color: isSelected ? '#000000' : existingOcc ? '#E9D5FF' : '#D4D4D4',
                          fontSize: '12px',
                          fontWeight: isSelected || existingOcc ? 600 : 400,
                          cursor: 'pointer',
                          position: 'relative',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        {day}
                        {existingOcc && !isSelected && (
                          <span style={{ position: 'absolute', bottom: '3px', width: '4px', height: '4px', borderRadius: '50%', background: '#A855F7' }} />
                        )}
                      </button>
                    );
                  })}
                </div>
              );
            })()}

            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginTop: '12px', paddingTop: '10px', borderTop: '1px solid #2A2A2A', fontSize: '11px', color: '#888' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#A855F7' }} /> Already Off
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#FFFFFF' }} /> Selected
              </span>
            </div>
          </div>

          {/* Right: Target Scope + Occasion / Reason + Save */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', borderRadius: '10px', background: '#1A1A1A', border: '1px solid #2E2E2E' }}>
              <span style={{ fontSize: '12.5px', fontWeight: 600, color: '#FFFFFF' }}>
                {formatHolidayDate(mDate).dateLabel} · {formatHolidayDate(mDate).dayLabel}
              </span>
              {existingOffMap.has(mDate) && (
                <span style={{ fontSize: '10.5px', fontWeight: 600, color: '#C084FC', background: 'rgba(168,85,247,0.16)', padding: '2px 8px', borderRadius: '999px' }}>
                  {existingOffMap.get(mDate)}
                </span>
              )}
            </div>

            <ScopeSelector
              employees={employees}
              scope={mScope}
              onScopeChange={setMScope}
              branch={mBranch}
              onBranchChange={setMBranch}
              userId={mUser}
              onUserChange={setMUser}
            />

            <input
              className="hr-input"
              style={{ width: '100%' }}
              placeholder="Occasion (e.g. Diwali, Comp Off)"
              value={mOccasion}
              onChange={(e) => setMOccasion(e.target.value)}
            />

            <input
              className="hr-input"
              style={{ width: '100%' }}
              placeholder="Reason (optional)"
              value={mReason}
              onChange={(e) => setMReason(e.target.value)}
            />

            <div style={{ display: 'flex', justifyContent: 'center', gap: '10px', paddingTop: '4px' }}>
              <button type="button" onClick={() => setManualModal(false)} style={{ background: 'rgba(255,255,255,0.08)', color: '#FFFFFF', border: 'none', padding: '10px 18px', borderRadius: '12px', fontSize: '13px', fontWeight: 600, cursor: 'pointer' }}>
                Cancel
              </button>
              <button type="button" onClick={addManualOff} style={{ background: '#FFFFFF', color: '#000', border: 'none', padding: '10px 22px', borderRadius: '12px', fontSize: '13px', fontWeight: 600, cursor: 'pointer' }}>
                Save Off
              </button>
            </div>
          </div>
        </div>
      </HRModal>

      <HRModal open={datePickerOpen} maxWidth="380px" title="Filter by Date" onClose={() => setDatePickerOpen(false)}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <CustomDatePicker
            value={filterDate || `${selectedYear}-${String(selectedMonthIdx + 1).padStart(2, '0')}-01`}
            onChange={(val) => {
              setFilterDate(val);
              setDatePickerOpen(false);
            }}
          />
          <div style={{ display: 'flex', justifyContent: 'center', gap: '10px' }}>
            {filterDate && (
              <button
                type="button"
                onClick={() => {
                  setFilterDate('');
                  setDatePickerOpen(false);
                }}
                style={{ background: 'rgba(255,255,255,0.08)', color: '#FFFFFF', border: 'none', padding: '8px 16px', borderRadius: '10px', fontSize: '12.5px', fontWeight: 600, cursor: 'pointer' }}
              >
                Clear Filter
              </button>
            )}
            <button
              type="button"
              onClick={() => setDatePickerOpen(false)}
              style={{ background: '#FFFFFF', color: '#000', border: 'none', padding: '8px 16px', borderRadius: '10px', fontSize: '12.5px', fontWeight: 600, cursor: 'pointer' }}
            >
              Close
            </button>
          </div>
        </div>
      </HRModal>
    </div>
  );
}
