'use client';

import React, { useEffect, useState, useMemo } from 'react';
import { supabase } from '@/lib/supabase';
import { Plus, Pencil } from 'lucide-react';
import { EmployeeProfile, HRModal, ScopeSelector, TargetScope, resolveScopeTargets, MONTH_NAMES, SHORT_MONTHS } from './types';

interface PaidLeaveRow {
  id: string;
  user_id: string;
  user_name: string | null;
  month: string;
  year: number;
  leave_allowed: number;
  carry_forward: number;
  leaves_pending: number;
  justification_pct: number;
}

export default function LeavesModule({
  employees,
  selectedYear,
  selectedMonthIdx,
  onSaved,
  filterControls,
  monthPickerControl,
}: {
  employees: EmployeeProfile[];
  selectedYear: number;
  selectedMonthIdx: number;
  onSaved: (msg: string) => void;
  filterControls?: React.ReactNode;
  monthPickerControl?: React.ReactNode;
}) {
  const [leaves, setLeaves] = useState<PaidLeaveRow[]>([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [lScope, setLScope] = useState<TargetScope>('everyone');
  const [lBranch, setLBranch] = useState('Branch A');
  const [lUserId, setLUserId] = useState('');
  const [fAllowed, setFAllowed] = useState('2');
  const [fCarry, setFCarry] = useState('0');
  const [fPending, setFPending] = useState('2');
  const [fJust, setFJust] = useState('100');

  const fetchLeaves = async () => {
    setLoading(true);
    const pad = (n: number) => String(n).padStart(2, '0');
    const variants = [
      MONTH_NAMES[selectedMonthIdx],
      SHORT_MONTHS[selectedMonthIdx],
      String(selectedMonthIdx + 1),
      pad(selectedMonthIdx + 1),
    ];

    const { data } = await supabase
      .from('paid_leaves')
      .select('*')
      .eq('year', selectedYear)
      .in('month', variants);

    setLeaves((data as PaidLeaveRow[]) || []);
    setLoading(false);
  };

  useEffect(() => {
    fetchLeaves();
  }, [selectedYear, selectedMonthIdx]);

  const callerIds = useMemo(
    () => new Set(employees.filter((e) => e.is_caller).map((e) => e.user_id)),
    [employees]
  );

  const visibleIds = useMemo(
    () => new Set(employees.map((e) => e.user_id)),
    [employees]
  );

  const displayedLeaves = useMemo(
    () => leaves.filter((l) => visibleIds.has(l.user_id)),
    [leaves, visibleIds]
  );

  const openEdit = (row?: PaidLeaveRow) => {
    if (row) {
      setLScope('user');
      setLUserId(row.user_id);
      setFAllowed(String(row.leave_allowed));
      setFCarry(String(row.carry_forward));
      setFPending(String(row.leaves_pending));
      setFJust(String(row.justification_pct));
    } else {
      setLScope('everyone');
      setLUserId('');
    }
    setModalOpen(true);
  };

  const saveEdit = async () => {
    const targets = resolveScopeTargets(employees, lScope, lBranch, lUserId);
    if (targets.length === 0) return;

    for (const emp of targets) {
      const existing = leaves.find((l) => l.user_id === emp.user_id);
      if (existing) {
        await supabase
          .from('paid_leaves')
          .update({
            leave_allowed: Number(fAllowed),
            carry_forward: Number(fCarry),
            leaves_pending: Number(fPending),
            justification_pct: Number(fJust),
          })
          .eq('id', existing.id);
      } else {
        await supabase.from('paid_leaves').insert({
          user_id: emp.user_id,
          user_name: emp.user_name || null,
          month: MONTH_NAMES[selectedMonthIdx],
          year: selectedYear,
          leave_allowed: Number(fAllowed),
          carry_forward: Number(fCarry),
          leaves_pending: Number(fPending),
          justification_pct: Number(fJust),
        });
      }
    }
    setModalOpen(false);
    onSaved(`Leaves Updated (${targets.length})`);
    fetchLeaves();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {/* Toolbar above table: Left Search + Branch + Bulk Update | Right Month Filter */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          {filterControls}
          <button
            type="button"
            onClick={() => openEdit()}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: '#FFFFFF', color: '#000', border: 'none', padding: '8px 14px', borderRadius: '12px', fontSize: '13px', fontWeight: 600, cursor: 'pointer' }}
          >
            <Plus size={14} /> Bulk Update
          </button>
        </div>
        {monthPickerControl}
      </div>

      <div className="hr-table-box">
        <div className="hr-table-scroll">
          <table className="hr-table">
            <thead>
              <tr>
                <th>Employee</th>
                <th>Allowed</th>
                <th>Carry Forward</th>
                <th>Pending</th>
                <th>Justification</th>
                <th>Status</th>
                <th style={{ textAlign: 'right' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7} style={{ textAlign: 'center', padding: '32px' }}>Loading...</td></tr>
              ) : displayedLeaves.length === 0 ? (
                <tr><td colSpan={7} style={{ textAlign: 'center', padding: '32px' }}>No Records</td></tr>
              ) : (
                displayedLeaves.map((l) => {
                  const isCaller = callerIds.has(l.user_id);
                  const eligible = !isCaller || l.justification_pct >= 100;
                  return (
                    <tr key={l.id}>
                      <td style={{ color: '#FFFFFF', fontWeight: 500 }}>{l.user_name || '--'}</td>
                      <td>{l.leave_allowed}</td>
                      <td>{l.carry_forward}</td>
                      <td style={{ color: '#FFFFFF', fontWeight: 600 }}>{l.leaves_pending}</td>
                      <td>{l.justification_pct}%</td>
                      <td style={{ color: eligible ? '#4ADE80' : '#EF4444', fontWeight: 500 }}>
                        {eligible ? 'Eligible' : 'Locked'}
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <button
                          type="button"
                          onClick={() => openEdit(l)}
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

      <HRModal open={modalOpen} title="Update Leaves" onClose={() => setModalOpen(false)}>
        <ScopeSelector
          employees={employees}
          scope={lScope}
          onScopeChange={setLScope}
          branch={lBranch}
          onBranchChange={setLBranch}
          userId={lUserId}
          onUserChange={setLUserId}
        />
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
          <div>
            <label style={{ fontSize: '11px', color: '#888' }}>Allowed</label>
            <input type="number" className="hr-input" style={{ width: '100%' }} value={fAllowed} onChange={(e) => setFAllowed(e.target.value)} />
          </div>
          <div>
            <label style={{ fontSize: '11px', color: '#888' }}>Carry Forward</label>
            <input type="number" className="hr-input" style={{ width: '100%' }} value={fCarry} onChange={(e) => setFCarry(e.target.value)} />
          </div>
          <div>
            <label style={{ fontSize: '11px', color: '#888' }}>Pending</label>
            <input type="number" className="hr-input" style={{ width: '100%' }} value={fPending} onChange={(e) => setFPending(e.target.value)} />
          </div>
          <div>
            <label style={{ fontSize: '11px', color: '#888' }}>Justification %</label>
            <input type="number" min={0} max={100} className="hr-input" style={{ width: '100%' }} value={fJust} onChange={(e) => setFJust(e.target.value)} />
          </div>
        </div>
        <button type="button" onClick={saveEdit} style={{ background: '#FFFFFF', color: '#000', border: 'none', padding: '11px', borderRadius: '12px', fontSize: '14px', fontWeight: 600, cursor: 'pointer' }}>
          Apply Changes
        </button>
      </HRModal>
    </div>
  );
}
