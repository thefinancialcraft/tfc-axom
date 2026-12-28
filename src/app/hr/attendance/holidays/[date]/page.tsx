'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import { supabase } from '@/lib/supabase';
import { ArrowLeft, Search, Trash2, Loader2, Building2, Plus } from 'lucide-react';
import { EmployeeProfile, HRModal, CustomSelect, ScopeSelector, TargetScope, resolveScopeTargets, SHORT_MONTHS } from '@/components/hr-attendance/types';

interface HolidayUserRow {
  id: string;
  user_id: string;
  user_name: string | null;
  employee_id: string | null;
  branch: string | null;
  occasion: string | null;
  decision: string | null;
  reason: string | null;
}

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function formatDateInfo(iso: string) {
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return { dateLabel: iso, dayLabel: '--' };
  return {
    dateLabel: `${String(d.getDate()).padStart(2, '0')} ${SHORT_MONTHS[d.getMonth()]} ${d.getFullYear()}`,
    dayLabel: DAY_NAMES[d.getDay()],
  };
}

export default function HolidayDateDetailPage() {
  const params = useParams();
  const router = useRouter();
  const dateStr = String(params?.date || '');

  const [rows, setRows] = useState<HolidayUserRow[]>([]);
  const [allEmployees, setAllEmployees] = useState<EmployeeProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [branchFilter, setBranchFilter] = useState('All');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [busyAll, setBusyAll] = useState(false);

  // Add Employee modal
  const [addModal, setAddModal] = useState(false);
  const [aScope, setAScope] = useState<TargetScope>('user');
  const [aBranch, setABranch] = useState('Branch A');
  const [aUser, setAUser] = useState('');
  const [aOccasion, setAOccasion] = useState('Holiday');
  const [aReason, setAReason] = useState('');
  const [busyAdd, setBusyAdd] = useState(false);

  // Remove specific branch modal
  const [removeBranchModal, setRemoveBranchModal] = useState(false);
  const [targetBranch, setTargetBranch] = useState('Branch A');
  const [busyBranch, setBusyBranch] = useState(false);

  const fetchDayHolidays = async () => {
    if (!dateStr) return;
    setLoading(true);
    try {
      const [hRes, pRes] = await Promise.all([
        supabase
          .from('holiday_allowed')
          .select('id, user_id, user_name, occasion, decision, reason')
          .eq('set_on_date', dateStr),
        supabase
          .from('user_profiles')
          .select('user_id, user_name, employee_id, branch, role, is_caller, atn_mode, in_hand_salary')
          .order('user_name', { ascending: true }),
      ]);

      const empList = (pRes.data as EmployeeProfile[]) || [];
      setAllEmployees(empList);
      const profMap = new Map(empList.map((p) => [p.user_id, p]));

      const merged: HolidayUserRow[] = (
        (hRes.data as Array<{ id: string; user_id: string; user_name: string | null; occasion: string | null; decision: string | null; reason: string | null }>) || []
      ).map((h) => {
        const p = profMap.get(h.user_id);
        return {
          id: h.id,
          user_id: h.user_id,
          user_name: p?.user_name || h.user_name || '--',
          employee_id: p?.employee_id || '--',
          branch: p?.branch || '--',
          occasion: h.occasion || 'Week Off',
          decision: h.decision || 'System',
          reason: h.reason || null,
        };
      });

      setRows(merged);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDayHolidays();
  }, [dateStr]);

  const branches = useMemo(() => {
    const set = new Set<string>();
    for (const r of rows) {
      if (r.branch && r.branch !== '--') set.add(r.branch);
    }
    return Array.from(set).sort();
  }, [rows]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (branchFilter !== 'All' && r.branch !== branchFilter) return false;
      if (q) {
        const matchName = (r.user_name || '').toLowerCase().includes(q);
        const matchId = (r.employee_id || '').toLowerCase().includes(q);
        if (!matchName && !matchId) return false;
      }
      return true;
    });
  }, [rows, search, branchFilter]);

  const addEmployeesToHoliday = async () => {
    if (busyAdd) return;
    const targets = resolveScopeTargets(allEmployees, aScope, aBranch, aUser);
    const existingIds = new Set(rows.map((r) => r.user_id));
    const toInsert = targets.filter((e) => !existingIds.has(e.user_id));
    if (toInsert.length === 0) {
      setAddModal(false);
      return;
    }
    setBusyAdd(true);
    try {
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
        aScope === 'everyone'
          ? 'Everyone'
          : aScope === 'branch'
            ? aBranch
            : `${toInsert.length} ${toInsert.length === 1 ? 'Employee' : 'Employees'}`;

      await supabase.from('holiday_allowed').insert(
        toInsert.map((emp) => ({
          user_id: emp.user_id,
          user_name: emp.user_name || null,
          set_on_date: dateStr,
          occasion: aOccasion.trim() || mainOccasion,
          decision: decisionLabel,
          applied_to: appliedLabel,
          reason: aReason.trim() || null,
        }))
      );
      setAUser('');
      setAReason('');
      setAddModal(false);
      await fetchDayHolidays();
    } finally {
      setBusyAdd(false);
    }
  };

  const removeSingle = async (id: string) => {
    if (busyId) return;
    setBusyId(id);
    try {
      await supabase.from('holiday_allowed').delete().eq('id', id);
      await fetchDayHolidays();
    } finally {
      setBusyId(null);
    }
  };

  const removeSpecificBranch = async () => {
    if (busyBranch) return;
    const ids = rows.filter((r) => r.branch === targetBranch).map((r) => r.id);
    if (ids.length === 0) {
      setRemoveBranchModal(false);
      return;
    }
    setBusyBranch(true);
    try {
      await supabase.from('holiday_allowed').delete().in('id', ids);
      setRemoveBranchModal(false);
      await fetchDayHolidays();
    } finally {
      setBusyBranch(false);
    }
  };

  const markAllWorking = async () => {
    if (busyAll || rows.length === 0) return;
    setBusyAll(true);
    try {
      await supabase.from('holiday_allowed').delete().eq('set_on_date', dateStr);
      await fetchDayHolidays();
    } finally {
      setBusyAll(false);
    }
  };

  const { dateLabel, dayLabel } = formatDateInfo(dateStr);
  const mainOccasion = rows[0]?.occasion || 'Holiday';

  return (
    <main className="page-fade-in" style={{ minHeight: '100vh', color: '#FFFFFF', display: 'flex', flexDirection: 'column' }}>
      <Header category="H.R & Management • Attendance" title="Holidays" />
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '18px', padding: '16px 0 40px 0' }}>
        {/* Header Bar */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <button
              type="button"
              onClick={() => router.push('/hr/attendance/holidays')}
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '50%',
                background: '#262626',
                border: '1px solid #363636',
                color: '#FFFFFF',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              <ArrowLeft size={16} />
            </button>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <h1 style={{ margin: 0, fontSize: '20px', fontWeight: 600, color: '#FFFFFF' }}>
                  {dateLabel}
                </h1>
                <span style={{ fontSize: '12px', fontWeight: 600, color: dayLabel === 'Sunday' ? '#C084FC' : '#D4D4D4', background: '#262626', border: '1px solid #363636', padding: '3px 10px', borderRadius: '999px' }}>
                  {dayLabel}
                </span>
                <span style={{ fontSize: '12px', fontWeight: 500, color: '#A3A3A3', background: '#262626', border: '1px solid #363636', padding: '3px 10px', borderRadius: '999px' }}>
                  {mainOccasion}
                </span>
              </div>
            </div>
          </div>
          <span style={{ fontSize: '13px', color: '#888' }}>
            {rows.length} {rows.length === 1 ? 'Employee' : 'Employees'}
          </span>
        </div>

        {/* Toolbar: Left Search + Branch | Right Remove Branch + Mark Working */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <Search size={14} color="#888" style={{ position: 'absolute', left: '12px', pointerEvents: 'none' }} />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search Employee or ID..."
                style={{
                  background: '#262626',
                  border: '1px solid #363636',
                  color: '#FFFFFF',
                  borderRadius: '12px',
                  padding: '8px 14px 8px 34px',
                  fontSize: '13px',
                  width: '230px',
                  outline: 'none',
                }}
              />
            </div>

            <div style={{ width: '160px' }}>
              <CustomSelect
                value={branchFilter}
                options={[
                  { value: 'All', label: 'All Branches' },
                  ...branches.map((b) => ({ value: b, label: b })),
                ]}
                onChange={setBranchFilter}
              />
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => {
                setAOccasion(mainOccasion);
                setAddModal(true);
              }}
              style={{
                background: '#262626',
                border: '1px solid #363636',
                color: '#FFFFFF',
                padding: '8px 14px',
                borderRadius: '12px',
                fontSize: '13px',
                fontWeight: 600,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                cursor: 'pointer',
              }}
            >
              <Plus size={14} /> Add Employee
            </button>

            <button
              type="button"
              onClick={() => {
                if (branches[0]) setTargetBranch(branches[0]);
                setRemoveBranchModal(true);
              }}
              style={{
                background: '#262626',
                border: '1px solid #363636',
                color: '#FFFFFF',
                padding: '8px 14px',
                borderRadius: '12px',
                fontSize: '13px',
                fontWeight: 600,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                cursor: 'pointer',
              }}
            >
              <Building2 size={14} /> Remove Branch
            </button>

            <button
              type="button"
              disabled={busyAll || rows.length === 0}
              onClick={markAllWorking}
              style={{
                background: '#FFFFFF',
                color: '#000000',
                border: 'none',
                padding: '8px 14px',
                borderRadius: '12px',
                fontSize: '13px',
                fontWeight: 600,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                cursor: busyAll || rows.length === 0 ? 'not-allowed' : 'pointer',
                opacity: busyAll || rows.length === 0 ? 0.6 : 1,
              }}
            >
              {busyAll ? <Loader2 size={14} style={{ animation: 'spin 0.8s linear infinite' }} /> : <Trash2 size={14} />}
              {busyAll ? 'Updating...' : 'Mark Working'}
            </button>
          </div>
        </div>

        {/* Table */}
        <div style={{ background: '#262626', border: '1px solid #363636', borderRadius: '18px', overflow: 'hidden' }}>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid #333333', color: '#888888', textAlign: 'left', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                  <th style={{ padding: '14px 18px', fontWeight: 600 }}>Employee Name</th>
                  <th style={{ padding: '14px 18px', fontWeight: 600 }}>Employee ID</th>
                  <th style={{ padding: '14px 18px', fontWeight: 600 }}>Branch</th>
                  <th style={{ padding: '14px 18px', fontWeight: 600 }}>Decision By</th>
                  <th style={{ padding: '14px 18px', fontWeight: 600, textAlign: 'right' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={5} style={{ textAlign: 'center', padding: '36px', color: '#888' }}>Loading...</td></tr>
                ) : filteredRows.length === 0 ? (
                  <tr><td colSpan={5} style={{ textAlign: 'center', padding: '36px', color: '#888' }}>No Employees on Off</td></tr>
                ) : (
                  filteredRows.map((r) => (
                    <tr key={r.id} style={{ borderBottom: '1px solid #2E2E2E' }}>
                      <td style={{ padding: '14px 18px', color: '#FFFFFF', fontWeight: 500 }}>{r.user_name}</td>
                      <td style={{ padding: '14px 18px', color: '#A3A3A3' }}>{r.employee_id}</td>
                      <td style={{ padding: '14px 18px', color: '#D4D4D4' }}>{r.branch}</td>
                      <td style={{ padding: '14px 18px', color: '#A3A3A3' }}>{r.decision}</td>
                      <td style={{ padding: '14px 18px', textAlign: 'right' }}>
                        <button
                          type="button"
                          disabled={busyId === r.id}
                          onClick={() => removeSingle(r.id)}
                          style={{
                            background: 'rgba(255,255,255,0.06)',
                            border: 'none',
                            color: '#A3A3A3',
                            padding: '6px 10px',
                            borderRadius: '8px',
                            fontSize: '12px',
                            fontWeight: 500,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                            cursor: busyId === r.id ? 'not-allowed' : 'pointer',
                          }}
                        >
                          {busyId === r.id ? (
                            <Loader2 size={12} style={{ animation: 'spin 0.8s linear infinite' }} />
                          ) : (
                            <Trash2 size={12} />
                          )}
                          {busyId === r.id ? 'Removing...' : 'Remove'}
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
      <Footer />

      {/* Add Employee Modal */}
      <HRModal open={addModal} maxWidth="440px" title="Add Employee to Off" onClose={() => setAddModal(false)}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <ScopeSelector
            employees={allEmployees}
            scope={aScope}
            onScopeChange={setAScope}
            branch={aBranch}
            onBranchChange={setABranch}
            userId={aUser}
            onUserChange={setAUser}
          />
          <input
            placeholder="Occasion"
            value={aOccasion}
            onChange={(e) => setAOccasion(e.target.value)}
            style={{ width: '100%', height: '38px', padding: '0 12px', background: '#1E1E1E', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '10px', color: '#FFFFFF', fontSize: '13px', outline: 'none' }}
          />
          <input
            placeholder="Reason (optional)"
            value={aReason}
            onChange={(e) => setAReason(e.target.value)}
            style={{ width: '100%', height: '38px', padding: '0 12px', background: '#1E1E1E', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '10px', color: '#FFFFFF', fontSize: '13px', outline: 'none' }}
          />
          <div style={{ display: 'flex', justifyContent: 'center', gap: '10px', paddingTop: '4px' }}>
            <button
              type="button"
              onClick={() => setAddModal(false)}
              style={{ background: 'rgba(255,255,255,0.08)', color: '#FFFFFF', border: 'none', padding: '9px 16px', borderRadius: '10px', fontSize: '13px', fontWeight: 600, cursor: 'pointer' }}
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busyAdd}
              onClick={addEmployeesToHoliday}
              style={{ background: '#FFFFFF', color: '#000000', border: 'none', padding: '9px 18px', borderRadius: '10px', fontSize: '13px', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: busyAdd ? 'not-allowed' : 'pointer' }}
            >
              {busyAdd && <Loader2 size={13} style={{ animation: 'spin 0.8s linear infinite' }} />}
              Save
            </button>
          </div>
        </div>
      </HRModal>

      {/* Remove Specific Branch Modal */}
      <HRModal open={removeBranchModal} maxWidth="380px" title="Remove Specific Branch" onClose={() => setRemoveBranchModal(false)}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <CustomSelect
            value={targetBranch}
            options={
              branches.length > 0
                ? branches.map((b) => ({ value: b, label: b }))
                : [
                    { value: 'Branch A', label: 'Branch A' },
                    { value: 'Branch B', label: 'Branch B' },
                  ]
            }
            onChange={setTargetBranch}
          />
          <div style={{ display: 'flex', justifyContent: 'center', gap: '10px' }}>
            <button
              type="button"
              onClick={() => setRemoveBranchModal(false)}
              style={{ background: 'rgba(255,255,255,0.08)', color: '#FFFFFF', border: 'none', padding: '9px 16px', borderRadius: '10px', fontSize: '13px', fontWeight: 600, cursor: 'pointer' }}
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busyBranch}
              onClick={removeSpecificBranch}
              style={{ background: '#F87171', color: '#000000', border: 'none', padding: '9px 18px', borderRadius: '10px', fontSize: '13px', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: busyBranch ? 'not-allowed' : 'pointer' }}
            >
              {busyBranch && <Loader2 size={13} style={{ animation: 'spin 0.8s linear infinite' }} />}
              Remove Branch
            </button>
          </div>
        </div>
      </HRModal>
    </main>
  );
}
