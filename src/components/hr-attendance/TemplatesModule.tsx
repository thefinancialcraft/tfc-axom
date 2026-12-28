'use client';

import React, { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { Plus, Pencil } from 'lucide-react';
import { EmployeeProfile, HRModal, CustomSelect, CustomTimePicker, CustomDatePicker, SubTabBar, ScopeSelector, TargetScope, resolveScopeTargets, MONTH_NAMES } from './types';
import HolidayTemplateEditorModal from './HolidayTemplateEditorModal';
import RuleTemplateEditorModal from './RuleTemplateEditorModal';

interface TimingTemplate {
  id: string;
  name: string;
  office_timing?: string | null;
  ontime_timing: string;
  late_timing: string;
  halfday_timing: string;
  quarter_timing: string | null;
  exit_timing: string;
  late_applied: boolean;
  halfday_applied: boolean;
  quarter_applied: boolean;
}

interface RuleTemplate {
  id: string;
  name: string;
  description: string | null;
}

interface HolidayTemplate {
  id: string;
  name: string;
  month: string;
  year: number;
  branch: string | null;
}

interface Assignment {
  id: string;
  user_id: string;
  timing_template_id: string | null;
  rule_template_id: string | null;
  effective_from: string;
}

export default function TemplatesModule({
  employees,
  onSaved,
}: {
  employees: EmployeeProfile[];
  onSaved: (msg: string) => void;
}) {
  const [subTab, setSubTab] = useState<string>('timing');
  const [timings, setTimings] = useState<TimingTemplate[]>([]);
  const [rules, setRules] = useState<RuleTemplate[]>([]);
  const [holidayTemplates, setHolidayTemplates] = useState<HolidayTemplate[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [loading, setLoading] = useState(true);

  // Modals
  const [timingModal, setTimingModal] = useState(false);
  const [editTimingId, setEditTimingId] = useState<string | null>(null);
  const [tName, setTName] = useState('');
  const [tOfficeTiming, setTOfficeTiming] = useState('');
  const [tOnTime, setTOnTime] = useState('09:30');
  const [tLate, setTLate] = useState('09:45');
  const [tHalf, setTHalf] = useState('11:00');
  const [tQuarter, setTQuarter] = useState('10:30');
  const [tExit, setTExit] = useState('18:30');
  const [tLateApplied, setTLateApplied] = useState(true);
  const [tHalfApplied, setTHalfApplied] = useState(true);
  const [tQuarterApplied, setTQuarterApplied] = useState(false);

  const [ruleModal, setRuleModal] = useState(false);
  const [editRuleTemplate, setEditRuleTemplate] = useState<RuleTemplate | null>(null);
  const [rName, setRName] = useState('');
  const [rDesc, setRDesc] = useState('');

  const [holModal, setHolModal] = useState(false);
  const [editHolTemplate, setEditHolTemplate] = useState<HolidayTemplate | null>(null);
  const [hName, setHName] = useState('');
  const [hMonth, setHMonth] = useState(MONTH_NAMES[new Date().getMonth()]);
  const [hYear, setHYear] = useState(String(new Date().getFullYear()));
  const [hBranch, setHBranch] = useState('');

  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [aScope, setAScope] = useState<TargetScope>('everyone');
  const [aBranch, setABranch] = useState('Branch A');
  const [aUserId, setAUserId] = useState('');
  const [aTimingId, setATimingId] = useState('');
  const [aRuleId, setARuleId] = useState('');
  const [aEffective, setAEffective] = useState(new Date().toISOString().slice(0, 10));

  const fetchTemplates = async () => {
    setLoading(true);
    const [tRes, rRes, hRes, aRes] = await Promise.all([
      supabase.from('timing_templates').select('*').order('created_at', { ascending: false }),
      supabase.from('rule_templates').select('*').order('created_at', { ascending: false }),
      supabase.from('holiday_templates').select('*').order('created_at', { ascending: false }),
      supabase.from('user_template_assignments').select('*'),
    ]);
    setTimings((tRes.data as TimingTemplate[]) || []);
    setRules((rRes.data as RuleTemplate[]) || []);
    setHolidayTemplates((hRes.data as HolidayTemplate[]) || []);
    setAssignments((aRes.data as Assignment[]) || []);
    setLoading(false);
  };

  useEffect(() => {
    fetchTemplates();
  }, []);

  const openTimingModal = (tpl?: TimingTemplate) => {
    if (tpl) {
      setEditTimingId(tpl.id);
      setTName(tpl.name);
      setTOfficeTiming(tpl.office_timing || '');
      setTOnTime(tpl.ontime_timing.slice(0, 5));
      setTLate(tpl.late_timing.slice(0, 5));
      setTHalf(tpl.halfday_timing.slice(0, 5));
      setTQuarter((tpl.quarter_timing || '10:30:00').slice(0, 5));
      setTExit(tpl.exit_timing.slice(0, 5));
      setTLateApplied(Boolean(tpl.late_applied));
      setTHalfApplied(Boolean(tpl.halfday_applied));
      setTQuarterApplied(Boolean(tpl.quarter_applied));
    } else {
      setEditTimingId(null);
      setTName('');
      setTOfficeTiming('');
      setTOnTime('09:30');
      setTLate('09:45');
      setTHalf('11:00');
      setTQuarter('10:30');
      setTExit('18:30');
      setTLateApplied(true);
      setTHalfApplied(true);
      setTQuarterApplied(false);
    }
    setTimingModal(true);
  };

  const saveTiming = async () => {
    if (!tName.trim()) return;
    const payload = {
      name: tName.trim(),
      office_timing: tOfficeTiming.trim() || null,
      ontime_timing: `${tOnTime}:00`,
      late_timing: `${tLate}:00`,
      halfday_timing: `${tHalf}:00`,
      quarter_timing: `${tQuarter}:00`,
      exit_timing: `${tExit}:00`,
      late_applied: tLateApplied,
      halfday_applied: tHalfApplied,
      quarter_applied: tQuarterApplied,
    };
    if (editTimingId) {
      await supabase.from('timing_templates').update(payload).eq('id', editTimingId);
      onSaved('Timing Updated');
    } else {
      await supabase.from('timing_templates').insert(payload);
      onSaved('Timing Created');
    }
    setTimingModal(false);
    fetchTemplates();
  };

  const createRule = async () => {
    if (!rName.trim()) return;
    await supabase.from('rule_templates').insert({ name: rName.trim(), description: rDesc || null });
    setRName('');
    setRDesc('');
    setRuleModal(false);
    onSaved('Rule Created');
    fetchTemplates();
  };

  const createHolidayTemplate = async () => {
    if (!hName.trim()) return;
    await supabase.from('holiday_templates').insert({
      name: hName.trim(),
      month: hMonth,
      year: Number(hYear) || new Date().getFullYear(),
      branch: hBranch || null,
    });
    setHName('');
    setHBranch('');
    setHolModal(false);
    onSaved('Holiday Template Created');
    fetchTemplates();
  };

  const openAssign = (emp?: EmployeeProfile) => {
    if (emp) {
      const existing = assignments.find((a) => a.user_id === emp.user_id);
      setAScope('user');
      setAUserId(emp.user_id);
      setATimingId(existing?.timing_template_id || '');
      setARuleId(existing?.rule_template_id || '');
      setAEffective(existing?.effective_from || new Date().toISOString().slice(0, 10));
    } else {
      setAScope('everyone');
      setAUserId('');
      setAEffective(new Date().toISOString().slice(0, 10));
    }
    setAssignModalOpen(true);
  };

  const saveAssign = async () => {
    const targets = resolveScopeTargets(employees, aScope, aBranch, aUserId);
    if (targets.length === 0) return;

    for (const emp of targets) {
      const existing = assignments.find((a) => a.user_id === emp.user_id);
      if (existing) {
        await supabase
          .from('user_template_assignments')
          .update({
            timing_template_id: aTimingId || existing.timing_template_id,
            rule_template_id: aRuleId || existing.rule_template_id,
            effective_from: aEffective,
          })
          .eq('id', existing.id);
      } else {
        await supabase.from('user_template_assignments').insert({
          user_id: emp.user_id,
          timing_template_id: aTimingId || null,
          rule_template_id: aRuleId || null,
          effective_from: aEffective,
        });
      }
    }
    setAssignModalOpen(false);
    onSaved(`Assigned (${targets.length})`);
    fetchTemplates();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <SubTabBar
        tabs={[
          { id: 'timing', label: 'Timing Templates' },
          { id: 'rules', label: 'Rule Templates' },
          { id: 'holidays', label: 'Holiday Templates' },
          { id: 'assignments', label: 'Assignments' },
        ]}
        active={subTab}
        onChange={setSubTab}
        action={
          subTab === 'timing' ? (
            <button
              type="button"
              onClick={() => openTimingModal()}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: '#FFFFFF', color: '#000', border: 'none', padding: '8px 14px', borderRadius: '12px', fontSize: '13px', fontWeight: 600, cursor: 'pointer' }}
            >
              <Plus size={14} /> New Timing
            </button>
          ) : subTab === 'rules' ? (
            <button
              type="button"
              onClick={() => setRuleModal(true)}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: '#FFFFFF', color: '#000', border: 'none', padding: '8px 14px', borderRadius: '12px', fontSize: '13px', fontWeight: 600, cursor: 'pointer' }}
            >
              <Plus size={14} /> New Rule
            </button>
          ) : subTab === 'holidays' ? (
            <button
              type="button"
              onClick={() => setHolModal(true)}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: '#FFFFFF', color: '#000', border: 'none', padding: '8px 14px', borderRadius: '12px', fontSize: '13px', fontWeight: 600, cursor: 'pointer' }}
            >
              <Plus size={14} /> New Holiday
            </button>
          ) : (
            <button
              type="button"
              onClick={() => openAssign()}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: '#FFFFFF', color: '#000', border: 'none', padding: '8px 14px', borderRadius: '12px', fontSize: '13px', fontWeight: 600, cursor: 'pointer' }}
            >
              <Plus size={14} /> Bulk Assign
            </button>
          )
        }
      />

      {subTab === 'timing' && (
        <div className="hr-table-box">
          <div className="hr-table-scroll">
            <table className="hr-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>On Time</th>
                  <th>Late</th>
                  <th>Half Day</th>
                  <th>Quarter</th>
                  <th>Exit</th>
                  <th>Applied Flags</th>
                  <th style={{ textAlign: 'right' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={8} style={{ textAlign: 'center', padding: '32px' }}>Loading...</td></tr>
                ) : timings.length === 0 ? (
                  <tr><td colSpan={8} style={{ textAlign: 'center', padding: '32px' }}>No Templates</td></tr>
                ) : (
                  timings.map((t) => (
                    <tr key={t.id}>
                      <td style={{ color: '#FFFFFF', fontWeight: 500 }}>{t.name}</td>
                      <td>{t.ontime_timing.slice(0, 5)}</td>
                      <td>{t.late_timing.slice(0, 5)}</td>
                      <td>{t.halfday_timing.slice(0, 5)}</td>
                      <td>{t.quarter_timing ? t.quarter_timing.slice(0, 5) : '--'}</td>
                      <td>{t.exit_timing.slice(0, 5)}</td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px' }}>
                          <span style={{ padding: '2px 8px', borderRadius: '999px', background: t.late_applied ? 'rgba(74,222,128,0.14)' : 'rgba(255,255,255,0.05)', color: t.late_applied ? '#4ADE80' : '#666' }}>
                            Late
                          </span>
                          <span style={{ padding: '2px 8px', borderRadius: '999px', background: t.halfday_applied ? 'rgba(74,222,128,0.14)' : 'rgba(255,255,255,0.05)', color: t.halfday_applied ? '#4ADE80' : '#666' }}>
                            Half
                          </span>
                          <span style={{ padding: '2px 8px', borderRadius: '999px', background: t.quarter_applied ? 'rgba(74,222,128,0.14)' : 'rgba(255,255,255,0.05)', color: t.quarter_applied ? '#4ADE80' : '#666' }}>
                            Quarter
                          </span>
                        </div>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <button
                          type="button"
                          onClick={() => openTimingModal(t)}
                          style={{ background: 'rgba(255,255,255,0.06)', border: 'none', color: '#FFFFFF', padding: '6px 10px', borderRadius: '8px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '12px' }}
                        >
                          <Pencil size={12} /> Edit
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'rules' && (
        <div className="hr-table-box">
          <div className="hr-table-scroll">
            <table className="hr-table">
              <thead>
                <tr>
                  <th>Template</th>
                  <th>Description</th>
                  <th style={{ textAlign: 'right' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={3} style={{ textAlign: 'center', padding: '32px' }}>Loading...</td></tr>
                ) : rules.length === 0 ? (
                  <tr><td colSpan={3} style={{ textAlign: 'center', padding: '32px' }}>No Templates</td></tr>
                ) : (
                  rules.map((r) => (
                    <tr key={r.id}>
                      <td style={{ color: '#FFFFFF', fontWeight: 500 }}>{r.name}</td>
                      <td>{r.description || '--'}</td>
                      <td style={{ textAlign: 'right' }}>
                        <button
                          type="button"
                          onClick={() => setEditRuleTemplate(r)}
                          style={{ background: 'rgba(255,255,255,0.06)', border: 'none', color: '#FFFFFF', padding: '6px 10px', borderRadius: '8px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '12px' }}
                        >
                          <Pencil size={12} /> Edit
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'holidays' && (
        <div className="hr-table-box">
          <div className="hr-table-scroll">
            <table className="hr-table">
              <thead>
                <tr>
                  <th>Template</th>
                  <th>Month</th>
                  <th>Branch</th>
                  <th style={{ textAlign: 'right' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={4} style={{ textAlign: 'center', padding: '32px' }}>Loading...</td></tr>
                ) : holidayTemplates.length === 0 ? (
                  <tr><td colSpan={4} style={{ textAlign: 'center', padding: '32px' }}>No Holiday Templates</td></tr>
                ) : (
                  holidayTemplates.map((h) => (
                    <tr key={h.id}>
                      <td style={{ color: '#FFFFFF', fontWeight: 500 }}>{h.name}</td>
                      <td>{h.month} {h.year}</td>
                      <td>{h.branch || 'All Branches'}</td>
                      <td style={{ textAlign: 'right' }}>
                        <button
                          type="button"
                          onClick={() => setEditHolTemplate(h)}
                          style={{ background: 'rgba(255,255,255,0.06)', border: 'none', color: '#FFFFFF', padding: '6px 10px', borderRadius: '8px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '12px' }}
                        >
                          <Pencil size={12} /> Edit
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'assignments' && (
        <div className="hr-table-box">
          <div className="hr-table-scroll">
            <table className="hr-table">
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>Branch</th>
                  <th>Timing</th>
                  <th>Rules</th>
                  <th>Effective</th>
                  <th style={{ textAlign: 'right' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {employees.map((emp) => {
                  const a = assignments.find((x) => x.user_id === emp.user_id);
                  const tNameStr = timings.find((t) => t.id === a?.timing_template_id)?.name || '--';
                  const rNameStr = rules.find((r) => r.id === a?.rule_template_id)?.name || '--';
                  return (
                    <tr key={emp.user_id}>
                      <td style={{ color: '#FFFFFF', fontWeight: 500 }}>{emp.user_name || '--'}</td>
                      <td>{emp.branch || '--'}</td>
                      <td>{tNameStr}</td>
                      <td>{rNameStr}</td>
                      <td>{a?.effective_from || '--'}</td>
                      <td style={{ textAlign: 'right' }}>
                        <button
                          type="button"
                          onClick={() => openAssign(emp)}
                          style={{ background: 'rgba(255,255,255,0.06)', border: 'none', color: '#FFFFFF', padding: '6px 10px', borderRadius: '8px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '12px' }}
                        >
                          <Pencil size={12} /> Assign
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* New / Edit Timing Modal */}
      <HRModal open={timingModal} title={editTimingId ? 'Edit Timing Template' : 'New Timing Template'} onClose={() => setTimingModal(false)}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
            <input className="hr-input" style={{ width: '100%' }} placeholder="Template Name" value={tName} onChange={(e) => setTName(e.target.value)} />
            <input className="hr-input" style={{ width: '100%' }} placeholder="Office Timing (e.g. 09:30 AM - 06:30 PM)" value={tOfficeTiming} onChange={(e) => setTOfficeTiming(e.target.value)} />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '11px', color: '#888', marginBottom: '4px' }}>On Time</label>
              <CustomTimePicker value={tOnTime} onChange={setTOnTime} />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '11px', color: '#888', marginBottom: '4px' }}>Late</label>
              <CustomTimePicker value={tLate} onChange={setTLate} />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '11px', color: '#888', marginBottom: '4px' }}>Half Day</label>
              <CustomTimePicker value={tHalf} onChange={setTHalf} />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '11px', color: '#888', marginBottom: '4px' }}>Quarter</label>
              <CustomTimePicker value={tQuarter} onChange={setTQuarter} />
            </div>
            <div style={{ gridColumn: '1 / -1' }}>
              <label style={{ display: 'block', fontSize: '11px', color: '#888', marginBottom: '4px' }}>Exit</label>
              <CustomTimePicker value={tExit} onChange={setTExit} />
            </div>
          </div>

          {/* Applied Toggles: Late / Halfday / Quarter */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <span style={{ fontSize: '11px', color: '#888', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Rules Applied</span>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px' }}>
              {[
                { label: 'Late Applied', active: tLateApplied, toggle: () => setTLateApplied((v) => !v) },
                { label: 'Halfday Applied', active: tHalfApplied, toggle: () => setTHalfApplied((v) => !v) },
                { label: 'Quarter Applied', active: tQuarterApplied, toggle: () => setTQuarterApplied((v) => !v) },
              ].map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  onClick={opt.toggle}
                  style={{
                    padding: '8px 6px',
                    borderRadius: '10px',
                    border: opt.active ? 'none' : '1px solid rgba(255,255,255,0.1)',
                    background: opt.active ? '#FFFFFF' : '#1E1E1E',
                    color: opt.active ? '#000000' : '#888',
                    fontSize: '11px',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <button type="button" onClick={saveTiming} style={{ background: '#FFFFFF', color: '#000', border: 'none', padding: '11px', borderRadius: '12px', fontSize: '14px', fontWeight: 600, cursor: 'pointer' }}>
            {editTimingId ? 'Save Changes' : 'Create Timing'}
          </button>
        </div>
      </HRModal>

      {/* Rule Template Editor Modal */}
      <RuleTemplateEditorModal
        template={editRuleTemplate}
        onClose={() => setEditRuleTemplate(null)}
        onSaved={(msg) => {
          onSaved(msg);
          fetchTemplates();
        }}
      />

      {/* 3-Column Holiday Template Editor Modal */}
      <HolidayTemplateEditorModal
        template={editHolTemplate}
        onClose={() => setEditHolTemplate(null)}
        onSaved={(msg) => {
          onSaved(msg);
          fetchTemplates();
        }}
      />

      {/* New Holiday Template Modal */}
      <HRModal open={holModal} title="New Holiday Template" onClose={() => setHolModal(false)}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <input className="hr-input" placeholder="Template Name" value={hName} onChange={(e) => setHName(e.target.value)} />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 100px', gap: '10px' }}>
            <CustomSelect
              value={hMonth}
              options={MONTH_NAMES.map((m) => ({ value: m, label: m }))}
              onChange={setHMonth}
            />
            <input type="number" className="hr-input" value={hYear} onChange={(e) => setHYear(e.target.value)} />
          </div>
          <CustomSelect
            value={hBranch}
            options={[
              { value: '', label: 'All Branches' },
              { value: 'Branch A', label: 'Branch A' },
              { value: 'Branch B', label: 'Branch B' },
            ]}
            onChange={setHBranch}
          />
          <button type="button" onClick={createHolidayTemplate} style={{ background: '#FFFFFF', color: '#000', border: 'none', padding: '11px', borderRadius: '12px', fontSize: '14px', fontWeight: 600, cursor: 'pointer' }}>
            Create Holiday Template
          </button>
        </div>
      </HRModal>

      {/* New Rule Modal */}
      <HRModal open={ruleModal} title="New Rule Template" onClose={() => setRuleModal(false)}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <input className="hr-input" placeholder="Rule Template Name" value={rName} onChange={(e) => setRName(e.target.value)} />
          <input className="hr-input" placeholder="Description" value={rDesc} onChange={(e) => setRDesc(e.target.value)} />
          <button type="button" onClick={createRule} style={{ background: '#FFFFFF', color: '#000', border: 'none', padding: '11px', borderRadius: '12px', fontSize: '14px', fontWeight: 600, cursor: 'pointer' }}>
            Create Rule
          </button>
        </div>
      </HRModal>

      {/* Assign Modal (Everyone / Branch / User) */}
      <HRModal open={assignModalOpen} title="Assign Templates" onClose={() => setAssignModalOpen(false)}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <ScopeSelector
            employees={employees}
            scope={aScope}
            onScopeChange={setAScope}
            branch={aBranch}
            onBranchChange={setABranch}
            userId={aUserId}
            onUserChange={setAUserId}
          />
          <div>
            <label style={{ display: 'block', fontSize: '12px', color: '#888', marginBottom: '6px' }}>Timing Template</label>
            <CustomSelect
              value={aTimingId}
              options={[{ value: '', label: 'Keep Existing / None' }, ...timings.map((t) => ({ value: t.id, label: t.name }))]}
              onChange={setATimingId}
            />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '12px', color: '#888', marginBottom: '6px' }}>Rule Template</label>
            <CustomSelect
              value={aRuleId}
              options={[{ value: '', label: 'Keep Existing / None' }, ...rules.map((r) => ({ value: r.id, label: r.name }))]}
              onChange={setARuleId}
            />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '12px', color: '#888', marginBottom: '6px' }}>Effective From</label>
            <CustomDatePicker value={aEffective} onChange={setAEffective} />
          </div>
          <button type="button" onClick={saveAssign} style={{ background: '#FFFFFF', color: '#000', border: 'none', padding: '11px', borderRadius: '12px', fontSize: '14px', fontWeight: 600, cursor: 'pointer' }}>
            Apply Assignment
          </button>
        </div>
      </HRModal>
    </div>
  );
}
