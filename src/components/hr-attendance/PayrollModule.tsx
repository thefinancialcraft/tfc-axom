'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import MeteorShower from '@/components/MeteorShower';
import { Plus, Pencil, Search, ChevronDown, Check } from 'lucide-react';
import { EmployeeProfile, HRModal, CustomSelect, CustomDatePicker, SubTabBar, ScopeSelector, TargetScope, resolveScopeTargets, MONTH_NAMES, SHORT_MONTHS, formatINR } from './types';

interface PayoutRow {
  id: string;
  user_name: string | null;
  month: string;
  year: number;
  base_salary: number;
  working_days: number;
  total_days: number;
  extra_pay: number;
  deductions: number;
  net_payout: number;
  payment_status: string;
}

interface AdjustmentRow {
  id: string;
  user_id?: string;
  user_name: string | null;
  adjustment_type: string;
  amount: number;
  reason: string;
  added_by: string | null;
}

interface RevisionRow {
  id: string;
  user_id?: string;
  user_name: string | null;
  salary: number;
  set_on_date: string;
  change_type: string;
  reason: string | null;
}

interface OrgRow {
  id: string;
  org_name: string;
  address: string | null;
  email: string | null;
  gstin: string | null;
  footer_note: string | null;
}

export default function PayrollModule({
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
  const [subTab, setSubTab] = useState<string>('payouts');
  const [payouts, setPayouts] = useState<PayoutRow[]>([]);
  const [adjustments, setAdjustments] = useState<AdjustmentRow[]>([]);
  const [revisions, setRevisions] = useState<RevisionRow[]>([]);
  const [org, setOrg] = useState<OrgRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [detailExtraUser, setDetailExtraUser] = useState<{ name: string; items: AdjustmentRow[] } | null>(null);
  const [detailRevUser, setDetailRevUser] = useState<{ name: string; items: RevisionRow[] } | null>(null);

  // Modals
  const [extraModal, setExtraModal] = useState(false);
  const [eScope, setEScope] = useState<TargetScope>('everyone');
  const [eBranch, setEBranch] = useState('Branch A');
  const [eUser, setEUser] = useState('');
  const [eType, setEType] = useState('Bonus');
  const [eAmt, setEAmt] = useState('');
  const [eReason, setEReason] = useState('');

  const [revModal, setRevModal] = useState(false);
  const [rUser, setRUser] = useState('');
  const [rUserMenuOpen, setRUserMenuOpen] = useState(false);
  const [rUserSearch, setRUserSearch] = useState('');
  const [rType, setRType] = useState('Appraisal');
  const [rSal, setRSal] = useState('');
  const [rDate, setRDate] = useState(new Date().toISOString().slice(0, 10));
  const [rReason, setRReason] = useState('');

  const [orgModal, setOrgModal] = useState(false);
  const [oName, setOName] = useState('');
  const [oAddr, setOAddr] = useState('');
  const [oEmail, setOEmail] = useState('');
  const [oGst, setOGst] = useState('');
  const [oFoot, setOFoot] = useState('');

  const fetchPayroll = async () => {
    setLoading(true);
    const pad = (n: number) => String(n).padStart(2, '0');
    const variants = [
      MONTH_NAMES[selectedMonthIdx],
      SHORT_MONTHS[selectedMonthIdx],
      String(selectedMonthIdx + 1),
      pad(selectedMonthIdx + 1),
    ];

    const [pRes, aRes, rRes, oRes] = await Promise.all([
      supabase.from('monthly_payouts').select('*').eq('year', selectedYear).in('month', variants),
      supabase.from('salary_adjustments').select('*').eq('year', selectedYear).in('month', variants).order('created_at', { ascending: false }),
      supabase.from('salaries').select('*').order('set_on_date', { ascending: false }).limit(30),
      supabase.from('organization_settings').select('*').eq('is_active', true).limit(1).maybeSingle(),
    ]);

    setPayouts((pRes.data as PayoutRow[]) || []);
    setAdjustments((aRes.data as AdjustmentRow[]) || []);
    setRevisions((rRes.data as RevisionRow[]) || []);
    const oData = (oRes.data as OrgRow) || null;
    setOrg(oData);
    if (oData) {
      setOName(oData.org_name || '');
      setOAddr(oData.address || '');
      setOEmail(oData.email || '');
      setOGst(oData.gstin || '');
      setOFoot(oData.footer_note || '');
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchPayroll();
  }, [selectedYear, selectedMonthIdx]);

  const markPaid = async (id: string) => {
    await supabase
      .from('monthly_payouts')
      .update({ payment_status: 'Paid', paid_on: new Date().toISOString().slice(0, 10) })
      .eq('id', id);
    onSaved('Marked Paid');
    fetchPayroll();
  };

  const addExtra = async () => {
    const targets = resolveScopeTargets(employees, eScope, eBranch, eUser);
    if (targets.length === 0 || !eAmt || !eReason) return;
    const rows = targets.map((emp) => ({
      user_id: emp.user_id,
      user_name: emp.user_name || null,
      month: MONTH_NAMES[selectedMonthIdx],
      year: selectedYear,
      amount: Number(eAmt),
      adjustment_type: eType,
      reason: eReason,
      added_by: 'HR',
    }));
    await supabase.from('salary_adjustments').insert(rows);
    setEAmt('');
    setEReason('');
    setExtraModal(false);
    onSaved(`Extra Pay Added (${targets.length})`);
    fetchPayroll();
  };

  const addRevision = async () => {
    if (!rUser || !rSal) return;
    const emp = employees.find((e) => e.user_id === rUser);
    await supabase.from('salaries').insert({
      user_id: rUser,
      user_name: emp?.user_name || null,
      month: MONTH_NAMES[selectedMonthIdx],
      year: selectedYear,
      salary: Number(rSal),
      set_on_date: rDate,
      change_type: rType,
      reason: rReason || null,
    });
    setRSal('');
    setRReason('');
    setRevModal(false);
    onSaved('Revision Saved');
    fetchPayroll();
  };

  const saveOrg = async () => {
    if (!org) return;
    await supabase
      .from('organization_settings')
      .update({ org_name: oName, address: oAddr || null, email: oEmail || null, gstin: oGst || null, footer_note: oFoot || null })
      .eq('id', org.id);
    setOrgModal(false);
    onSaved('Org Updated');
    fetchPayroll();
  };

  const groupedAdjustments = useMemo(() => {
    const map = new Map<string, { key: string; name: string; total: number; items: AdjustmentRow[] }>();
    for (const a of adjustments) {
      const key = a.user_id || a.user_name || a.id;
      const existing = map.get(key);
      if (existing) {
        existing.total += Number(a.amount || 0);
        existing.items.push(a);
      } else {
        map.set(key, {
          key,
          name: a.user_name || '--',
          total: Number(a.amount || 0),
          items: [a],
        });
      }
    }
    return Array.from(map.values());
  }, [adjustments]);

  const groupedRevisions = useMemo(() => {
    const map = new Map<string, { key: string; name: string; items: RevisionRow[] }>();
    for (const r of revisions) {
      const key = r.user_id || r.user_name || r.id;
      const existing = map.get(key);
      if (existing) {
        existing.items.push(r);
      } else {
        map.set(key, {
          key,
          name: r.user_name || '--',
          items: [r],
        });
      }
    }
    return Array.from(map.values());
  }, [revisions]);

  const kpiCards = useMemo(() => {
    const overallSalary = payouts.reduce((acc, p) => acc + Number(p.base_salary || 0), 0);
    const payableSalary = payouts.reduce((acc, p) => acc + Number(p.net_payout || 0), 0);
    const totalDeduction = payouts.reduce((acc, p) => acc + Number(p.deductions || 0), 0);
    const totalExtra = payouts.reduce((acc, p) => acc + Number(p.extra_pay || 0), 0);

    return [
      { label: 'Overall Salary', value: formatINR(overallSalary), sub: `${payouts.length} Staff`, color: '#A3A3A3', image: '/chkin.png', marginLeft: '-40px', flipImage: false, scale: 1, marginTop: '0' },
      { label: 'Payable Salary', value: formatINR(payableSalary), sub: 'NET PAYOUT', color: '#4ADE80', image: '/chkout.png', marginLeft: '-40px', flipImage: true, scale: 1.05, marginTop: '0' },
      { label: 'Deduction', value: formatINR(totalDeduction), sub: 'TOTAL CUT', color: '#F87171', image: '/brktime.png', marginLeft: '-45px', flipImage: false, scale: 1, marginTop: '4px' },
      { label: 'Extra Pay', value: formatINR(totalExtra), sub: 'BONUS & ADJ', color: '#60A5FA', image: '/fnlst.png', marginLeft: '-45px', flipImage: false, scale: 1, marginTop: '0' },
    ];
  }, [payouts]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {/* 4 Fox KPI Cards */}
      <section className="hr-kpi-grid">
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
            <div style={{ flexShrink: 0, marginLeft: card.marginLeft, zIndex: 2, position: 'relative' }}>
              <img
                src={card.image}
                alt={card.label}
                style={{
                  width: 'auto',
                  height: '132px',
                  objectFit: 'contain',
                  transform: `${card.flipImage ? 'scaleX(-1)' : ''} ${card.scale !== 1 ? `scale(${card.scale})` : ''}`.trim() || 'none',
                  filter: 'grayscale(100%)',
                  marginTop: card.marginTop,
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
                <span style={{ color: 'var(--text-color)', fontSize: '21px', fontWeight: 600, lineHeight: 1.1 }}>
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

      <SubTabBar
        tabs={[
          { id: 'payouts', label: 'Monthly Payouts' },
          { id: 'extra', label: 'Extra Pay' },
          { id: 'revisions', label: 'Revisions' },
        ]}
        active={subTab}
        onChange={setSubTab}
        action={
          subTab === 'extra' ? (
            <button type="button" onClick={() => setExtraModal(true)} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: '#FFFFFF', color: '#000', border: 'none', padding: '8px 14px', borderRadius: '12px', fontSize: '13px', fontWeight: 600, cursor: 'pointer' }}>
              <Plus size={14} /> Add Extra Pay
            </button>
          ) : subTab === 'revisions' ? (
            <button type="button" onClick={() => setRevModal(true)} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: '#FFFFFF', color: '#000', border: 'none', padding: '8px 14px', borderRadius: '12px', fontSize: '13px', fontWeight: 600, cursor: 'pointer' }}>
              <Plus size={14} /> Add Revision
            </button>
          ) : null
        }
      />

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          {filterControls}
        </div>
        {monthPickerControl}
      </div>

      {subTab === 'payouts' && (
        <div className="hr-table-box">
          <div className="hr-table-scroll">
            <table className="hr-table">
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>Days</th>
                  <th>Base</th>
                  <th>Extra</th>
                  <th>Cut</th>
                  <th>Net</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={8} style={{ textAlign: 'center', padding: '32px' }}>Loading...</td></tr>
                ) : payouts.length === 0 ? (
                  <tr><td colSpan={8} style={{ textAlign: 'center', padding: '32px' }}>No Payouts</td></tr>
                ) : (
                  payouts.map((p) => (
                    <tr key={p.id}>
                      <td style={{ color: '#FFFFFF', fontWeight: 500 }}>{p.user_name || '--'}</td>
                      <td>{p.working_days}/{p.total_days}</td>
                      <td>{formatINR(Number(p.base_salary))}</td>
                      <td>+{formatINR(Number(p.extra_pay))}</td>
                      <td>-{formatINR(Number(p.deductions))}</td>
                      <td style={{ color: '#FFFFFF', fontWeight: 600 }}>{formatINR(Number(p.net_payout))}</td>
                      <td style={{ color: p.payment_status === 'Paid' ? '#4ADE80' : '#A3A3A3' }}>{p.payment_status}</td>
                      <td style={{ textAlign: 'right' }}>
                        {p.payment_status !== 'Paid' ? (
                          <button type="button" onClick={() => markPaid(p.id)} style={{ background: '#FFFFFF', color: '#000', border: 'none', padding: '5px 12px', borderRadius: '999px', fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}>
                            Mark Paid
                          </button>
                        ) : (
                          <span style={{ color: '#4ADE80', fontSize: '12px' }}>Done</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'extra' && (
        <div className="hr-table-box">
          <div className="hr-table-scroll">
            <table className="hr-table">
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>Entries</th>
                  <th>Total Amount</th>
                  <th>Latest Reason</th>
                  <th>Added By</th>
                </tr>
              </thead>
              <tbody>
                {groupedAdjustments.length === 0 ? (
                  <tr><td colSpan={5} style={{ textAlign: 'center', padding: '32px' }}>No Extra Pay</td></tr>
                ) : (
                  groupedAdjustments.map((g) => (
                    <tr
                      key={g.key}
                      onClick={() => setDetailExtraUser({ name: g.name, items: g.items })}
                      style={{ cursor: 'pointer', transition: 'background 0.15s ease' }}
                      onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.03)'; }}
                      onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
                    >
                      <td style={{ color: '#FFFFFF', fontWeight: 500 }}>{g.name}</td>
                      <td>{g.items.length}</td>
                      <td style={{ color: '#4ADE80', fontWeight: 600 }}>+{formatINR(g.total)}</td>
                      <td>{g.items[0]?.reason || '--'}</td>
                      <td>{g.items[0]?.added_by || 'HR'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'revisions' && (
        <div className="hr-table-box">
          <div className="hr-table-scroll">
            <table className="hr-table">
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>Revisions</th>
                  <th>Latest Salary</th>
                  <th>Latest Type</th>
                  <th>Set On</th>
                </tr>
              </thead>
              <tbody>
                {groupedRevisions.length === 0 ? (
                  <tr><td colSpan={5} style={{ textAlign: 'center', padding: '32px' }}>No Revisions</td></tr>
                ) : (
                  groupedRevisions.map((g) => {
                    const latest = g.items[0];
                    return (
                      <tr
                        key={g.key}
                        onClick={() => setDetailRevUser({ name: g.name, items: g.items })}
                        style={{ cursor: 'pointer', transition: 'background 0.15s ease' }}
                        onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.03)'; }}
                        onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
                      >
                        <td style={{ color: '#FFFFFF', fontWeight: 500 }}>{g.name}</td>
                        <td>{g.items.length}</td>
                        <td style={{ color: '#FFFFFF', fontWeight: 600 }}>{formatINR(Number(latest?.salary || 0))}</td>
                        <td style={{ color: latest?.change_type === 'Appraisal' ? '#4ADE80' : latest?.change_type === 'Decrement' ? '#EF4444' : '#FFFFFF' }}>
                          {latest?.change_type || '--'}
                        </td>
                        <td>{latest?.set_on_date || '--'}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Extra Pay User Details Modal */}
      <HRModal
        open={Boolean(detailExtraUser)}
        maxWidth="640px"
        title={`Extra Pay — ${detailExtraUser?.name || ''}`}
        onClose={() => setDetailExtraUser(null)}
      >
        <div style={{ overflowX: 'auto', borderRadius: '12px', border: '1px solid #2E2E2E', background: '#1A1A1A' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid #2A2A2A', color: '#737373', textAlign: 'left', fontSize: '11px', textTransform: 'uppercase' }}>
                <th style={{ padding: '10px 12px' }}>Type</th>
                <th style={{ padding: '10px 12px' }}>Amount</th>
                <th style={{ padding: '10px 12px' }}>Reason</th>
                <th style={{ padding: '10px 12px' }}>Added By</th>
              </tr>
            </thead>
            <tbody>
              {(detailExtraUser?.items || []).map((a) => (
                <tr key={a.id} style={{ borderBottom: '1px solid #242424' }}>
                  <td style={{ padding: '10px 12px', color: '#FFFFFF', fontWeight: 500 }}>{a.adjustment_type}</td>
                  <td style={{ padding: '10px 12px', color: '#4ADE80', fontWeight: 600 }}>+{formatINR(Number(a.amount))}</td>
                  <td style={{ padding: '10px 12px', color: '#A3A3A3' }}>{a.reason}</td>
                  <td style={{ padding: '10px 12px', color: '#888' }}>{a.added_by || 'HR'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </HRModal>

      {/* Revisions User Details Modal */}
      <HRModal
        open={Boolean(detailRevUser)}
        maxWidth="640px"
        title={`Revisions — ${detailRevUser?.name || ''}`}
        onClose={() => setDetailRevUser(null)}
      >
        <div style={{ overflowX: 'auto', borderRadius: '12px', border: '1px solid #2E2E2E', background: '#1A1A1A' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid #2A2A2A', color: '#737373', textAlign: 'left', fontSize: '11px', textTransform: 'uppercase' }}>
                <th style={{ padding: '10px 12px' }}>Set On</th>
                <th style={{ padding: '10px 12px' }}>Type</th>
                <th style={{ padding: '10px 12px' }}>Salary</th>
                <th style={{ padding: '10px 12px' }}>Reason</th>
              </tr>
            </thead>
            <tbody>
              {(detailRevUser?.items || []).map((r) => (
                <tr key={r.id} style={{ borderBottom: '1px solid #242424' }}>
                  <td style={{ padding: '10px 12px', color: '#A3A3A3' }}>{r.set_on_date}</td>
                  <td style={{ padding: '10px 12px', color: r.change_type === 'Appraisal' ? '#4ADE80' : r.change_type === 'Decrement' ? '#F87171' : '#FFFFFF', fontWeight: 500 }}>
                    {r.change_type}
                  </td>
                  <td style={{ padding: '10px 12px', color: '#FFFFFF', fontWeight: 600 }}>{formatINR(Number(r.salary))}</td>
                  <td style={{ padding: '10px 12px', color: '#888' }}>{r.reason || '--'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </HRModal>

      {subTab === 'org' && (
        <div style={{ backgroundColor: '#262626', borderRadius: '20px', padding: '22px', border: '1px solid rgba(255,255,255,0.05)', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px' }}>
          <div><div style={{ fontSize: '11px', color: '#888' }}>Organization</div><div style={{ fontSize: '15px', fontWeight: 600, color: '#FFFFFF', marginTop: '3px' }}>{org?.org_name || '--'}</div></div>
          <div><div style={{ fontSize: '11px', color: '#888' }}>Email</div><div style={{ fontSize: '15px', fontWeight: 600, color: '#FFFFFF', marginTop: '3px' }}>{org?.email || '--'}</div></div>
          <div><div style={{ fontSize: '11px', color: '#888' }}>GSTIN</div><div style={{ fontSize: '15px', fontWeight: 600, color: '#FFFFFF', marginTop: '3px' }}>{org?.gstin || '--'}</div></div>
          <div><div style={{ fontSize: '11px', color: '#888' }}>Address</div><div style={{ fontSize: '14px', fontWeight: 500, color: '#A3A3A3', marginTop: '3px' }}>{org?.address || '--'}</div></div>
        </div>
      )}

      {/* Extra Pay Modal (Everyone / Branch / User) */}
      <HRModal open={extraModal} maxWidth="420px" closeOnBackdrop={false} title="Add Extra Pay" onClose={() => setExtraModal(false)}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <ScopeSelector
            employees={employees}
            scope={eScope}
            onScopeChange={setEScope}
            branch={eBranch}
            onBranchChange={setEBranch}
            userId={eUser}
            onUserChange={setEUser}
          />
          <CustomSelect
            value={eType}
            options={[
              { value: 'Bonus', label: 'Bonus' },
              { value: 'Incentive', label: 'Incentive' },
              { value: 'Overtime', label: 'Overtime' },
              { value: 'Reimbursement', label: 'Reimbursement' },
            ]}
            onChange={setEType}
          />
          <input
            type="text"
            inputMode="decimal"
            className="hr-input"
            placeholder="Amount ₹"
            value={eAmt}
            onChange={(e) => setEAmt(e.target.value.replace(/[^0-9.]/g, ''))}
          />
          <input className="hr-input" placeholder="Reason" value={eReason} onChange={(e) => setEReason(e.target.value)} />
          <div style={{ display: 'flex', justifyContent: 'center', gap: '10px', paddingTop: '4px' }}>
            <button type="button" onClick={() => setExtraModal(false)} style={{ background: 'rgba(255,255,255,0.08)', color: '#FFFFFF', border: 'none', padding: '10px 18px', borderRadius: '12px', fontSize: '13px', fontWeight: 600, cursor: 'pointer' }}>
              Cancel
            </button>
            <button type="button" onClick={addExtra} style={{ background: '#FFFFFF', color: '#000', border: 'none', padding: '10px 20px', borderRadius: '12px', fontSize: '13px', fontWeight: 600, cursor: 'pointer' }}>
              Apply Extra Pay
            </button>
          </div>
        </div>
      </HRModal>

      {/* Revision Modal */}
      <HRModal open={revModal} maxWidth="420px" closeOnBackdrop={false} title="Add Salary Revision" onClose={() => setRevModal(false)}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {/* Custom Searchable Employee Dropdown */}
          <div style={{ position: 'relative', width: '100%' }}>
            <button
              type="button"
              onClick={() => setRUserMenuOpen((o) => !o)}
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '8px',
                background: '#1E1E1E',
                border: '1px solid rgba(255,255,255,0.1)',
                color: rUser ? '#FFFFFF' : '#888888',
                borderRadius: '12px',
                padding: '10px 14px',
                fontSize: '13.5px',
                fontWeight: 500,
                cursor: 'pointer',
              }}
            >
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {rUser
                  ? (() => {
                      const emp = employees.find((e) => e.user_id === rUser);
                      return emp ? `${emp.user_name || '--'}${emp.employee_id ? ` (${emp.employee_id})` : ''}` : 'Select Employee';
                    })()
                  : 'Select Employee'}
              </span>
              <ChevronDown size={15} color="#888" style={{ transform: rUserMenuOpen ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.2s ease' }} />
            </button>

            {rUserMenuOpen && (
              <>
                <div onClick={() => setRUserMenuOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 99998 }} />
                <div
                  style={{
                    position: 'absolute',
                    top: 'calc(100% + 6px)',
                    left: 0,
                    right: 0,
                    background: '#1E1E1E',
                    border: '1px solid rgba(255,255,255,0.12)',
                    borderRadius: '14px',
                    padding: '8px',
                    boxShadow: '0 12px 32px rgba(0,0,0,0.55)',
                    zIndex: 99999,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '6px',
                  }}
                >
                  <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                    <Search size={13} color="#888" style={{ position: 'absolute', left: '10px', pointerEvents: 'none' }} />
                    <input
                      value={rUserSearch}
                      onChange={(e) => setRUserSearch(e.target.value)}
                      placeholder="Search Name or ID..."
                      style={{
                        width: '100%',
                        background: 'rgba(255,255,255,0.05)',
                        border: '1px solid rgba(255,255,255,0.08)',
                        color: '#FFFFFF',
                        borderRadius: '10px',
                        padding: '7px 10px 7px 30px',
                        fontSize: '12px',
                        outline: 'none',
                      }}
                    />
                  </div>
                  <div style={{ maxHeight: '180px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '2px' }}>
                    {employees
                      .filter((e) => {
                        const q = rUserSearch.trim().toLowerCase();
                        if (!q) return true;
                        return (e.user_name || '').toLowerCase().includes(q) || (e.employee_id || '').toLowerCase().includes(q);
                      })
                      .map((e) => {
                        const isSel = rUser === e.user_id;
                        return (
                          <button
                            key={e.user_id}
                            type="button"
                            onClick={() => {
                              setRUser(e.user_id);
                              setRUserMenuOpen(false);
                            }}
                            style={{
                              width: '100%',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: '8px',
                              padding: '8px 10px',
                              borderRadius: '9px',
                              border: 'none',
                              background: isSel ? 'rgba(255,255,255,0.08)' : 'transparent',
                              color: isSel ? '#FFFFFF' : '#A3A3A3',
                              fontSize: '12.5px',
                              fontWeight: isSel ? 600 : 400,
                              cursor: 'pointer',
                              textAlign: 'left',
                            }}
                          >
                            <span>
                              {e.user_name || '--'}{' '}
                              {e.employee_id && <span style={{ color: '#666', fontSize: '11px' }}>({e.employee_id})</span>}
                            </span>
                            {isSel && <Check size={13} color="#4ADE80" />}
                          </button>
                        );
                      })}
                  </div>
                </div>
              </>
            )}
          </div>

          <CustomSelect
            value={rType}
            options={[
              { value: 'Appraisal', label: 'Appraisal' },
              { value: 'Decrement', label: 'Decrement' },
              { value: 'Initial', label: 'Initial' },
            ]}
            onChange={setRType}
          />

          <input
            type="text"
            inputMode="decimal"
            className="hr-input"
            placeholder="New Salary ₹"
            value={rSal}
            onChange={(e) => setRSal(e.target.value.replace(/[^0-9.]/g, ''))}
          />

          <CustomDatePicker value={rDate} onChange={setRDate} />

          <input className="hr-input" placeholder="Reason" value={rReason} onChange={(e) => setRReason(e.target.value)} />

          <div style={{ display: 'flex', justifyContent: 'center', gap: '10px', paddingTop: '4px' }}>
            <button type="button" onClick={() => setRevModal(false)} style={{ background: 'rgba(255,255,255,0.08)', color: '#FFFFFF', border: 'none', padding: '10px 18px', borderRadius: '12px', fontSize: '13px', fontWeight: 600, cursor: 'pointer' }}>
              Cancel
            </button>
            <button type="button" onClick={addRevision} style={{ background: '#FFFFFF', color: '#000', border: 'none', padding: '10px 20px', borderRadius: '12px', fontSize: '13px', fontWeight: 600, cursor: 'pointer' }}>
              Save Revision
            </button>
          </div>
        </div>
      </HRModal>

      {/* Org Modal */}
      <HRModal open={orgModal} title="Edit Organization" onClose={() => setOrgModal(false)}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <input className="hr-input" placeholder="Org Name" value={oName} onChange={(e) => setOName(e.target.value)} />
          <input className="hr-input" placeholder="Email" value={oEmail} onChange={(e) => setOEmail(e.target.value)} />
          <input className="hr-input" placeholder="GSTIN" value={oGst} onChange={(e) => setOGst(e.target.value)} />
          <input className="hr-input" placeholder="Address" value={oAddr} onChange={(e) => setOAddr(e.target.value)} />
          <input className="hr-input" placeholder="Payslip Footer" value={oFoot} onChange={(e) => setOFoot(e.target.value)} />
          <button type="button" onClick={saveOrg} style={{ background: '#FFFFFF', color: '#000', border: 'none', padding: '11px', borderRadius: '12px', fontSize: '14px', fontWeight: 600, cursor: 'pointer' }}>
            Save Org
          </button>
        </div>
      </HRModal>
    </div>
  );
}
