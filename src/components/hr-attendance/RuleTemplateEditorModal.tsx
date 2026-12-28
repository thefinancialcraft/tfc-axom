'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { Plus, Trash2, Loader2, Sparkles } from 'lucide-react';
import { HRModal, CustomSelect, formatINR } from './types';
import { computeTemplateCalculation } from './SalaryCalculationChart';

export interface RuleTemplateRow {
  id: string;
  name: string;
  description: string | null;
}

interface RuleItemRow {
  id: string;
  rule_name: string;
  metric_type: string;
  threshold_count: number;
  period: string;
  penalty_type: string;
  penalty_value: number;
  calculation_mode: string;
  priority: number;
  is_active: boolean;
}

type ModalTab = 'rules' | 'rates' | 'test';

const STATUS_LABELS: Record<string, string> = {
  present: 'Present',
  late: 'Late',
  half_day: 'Half Day',
  quarter: 'Quarter',
  absent: 'Absent',
  early_exit: 'Early Exit',
};

const MODE_LABELS: Record<string, string> = {
  waterfall: 'Waterfall',
  recurring: 'Recurring',
  slab: 'Slab',
};

export default function RuleTemplateEditorModal({
  template,
  onClose,
  onSaved,
}: {
  template: RuleTemplateRow | null;
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [items, setItems] = useState<RuleItemRow[]>([]);
  const [tab, setTab] = useState<ModalTab>('rules');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Conversion builder
  const [cCount, setCCount] = useState('5');
  const [cMetric, setCMetric] = useState('late');
  const [cVal, setCVal] = useState('1');
  const [cTarget, setCTarget] = useState('absent');
  const [cMode, setCMode] = useState('waterfall');

  // Direct Day Pay % rates (1-click save all 5)
  const [rates, setRates] = useState({
    present: '100',
    late: '100',
    half_day: '50',
    quarter: '25',
    absent: '0',
  });

  // Live Test Simulator
  const [tSalary, setTSalary] = useState('65000');
  const [tDays, setTDays] = useState('30');
  const [tOnTime, setTOnTime] = useState('4');
  const [tLate, setTLate] = useState('14');
  const [tHalfDay, setTHalfDay] = useState('8');
  const [tQuarter, setTQuarter] = useState('0');
  const [tAbsent, setTAbsent] = useState('0');
  const [tWeekOff, setTWeekOff] = useState('5');
  const [tPaidLeave, setTPaidLeave] = useState('1');

  const fetchItems = async (tplId: string) => {
    setLoading(true);
    const { data } = await supabase
      .from('rule_template_items')
      .select('*')
      .eq('rule_template_id', tplId)
      .order('priority', { ascending: true });
    const rows = (data as RuleItemRow[]) || [];
    setItems(rows);

    const nextRates = { present: '100', late: '100', half_day: '50', quarter: '25', absent: '0' };
    for (const r of rows) {
      if (r.penalty_type === 'day_percent' && r.metric_type in nextRates) {
        nextRates[r.metric_type as keyof typeof nextRates] = String(r.penalty_value);
      }
    }
    setRates(nextRates);
    setLoading(false);
  };

  useEffect(() => {
    if (!template) return;
    setName(template.name || '');
    setDesc(template.description || '');
    setTab('rules');
    fetchItems(template.id);
  }, [template]);

  const conversionItems = useMemo(
    () => items.filter((i) => i.penalty_type !== 'day_percent' && i.penalty_type !== 'day_count'),
    [items]
  );

  const simResult = useMemo(
    () =>
      computeTemplateCalculation({
        rules: items,
        baseSalary: Number(tSalary) || 0,
        totalDaysInMonth: Math.max(1, Number(tDays) || 30),
        counts: {
          onTime: Number(tOnTime) || 0,
          late: Number(tLate) || 0,
          halfDay: Number(tHalfDay) || 0,
          quarter: Number(tQuarter) || 0,
          absent: Number(tAbsent) || 0,
          weekOff: Number(tWeekOff) || 0,
        },
        paidLeaveUsed: Number(tPaidLeave) || 0,
        extraPay: 0,
      }),
    [items, tSalary, tDays, tOnTime, tLate, tHalfDay, tQuarter, tAbsent, tWeekOff, tPaidLeave]
  );

  const saveHeader = async () => {
    if (!template || !name.trim() || saving) return;
    setSaving(true);
    try {
      await supabase
        .from('rule_templates')
        .update({ name: name.trim(), description: desc || null, updated_at: new Date().toISOString() })
        .eq('id', template.id);
      onSaved('Rule Template Saved');
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const applyStandardPreset = async () => {
    if (!template || saving) return;
    setSaving(true);
    try {
      const presetRows = [
        { rule_name: '5 Late → 1 Absent', metric_type: 'late', threshold_count: 5, penalty_type: 'absent', penalty_value: 1, calculation_mode: 'waterfall', priority: 1 },
        { rule_name: '3 Late → 1 Half Day', metric_type: 'late', threshold_count: 3, penalty_type: 'half_day', penalty_value: 1, calculation_mode: 'waterfall', priority: 2 },
        { rule_name: '2 Half Day → 1 Absent', metric_type: 'half_day', threshold_count: 2, penalty_type: 'absent', penalty_value: 1, calculation_mode: 'recurring', priority: 3 },
        { rule_name: 'Present → 100% Day', metric_type: 'present', threshold_count: 1, penalty_type: 'day_percent', penalty_value: 100, calculation_mode: 'recurring', priority: 4 },
        { rule_name: 'Late → 100% Day', metric_type: 'late', threshold_count: 1, penalty_type: 'day_percent', penalty_value: 100, calculation_mode: 'recurring', priority: 5 },
        { rule_name: 'Half Day → 50% Day', metric_type: 'half_day', threshold_count: 1, penalty_type: 'day_percent', penalty_value: 50, calculation_mode: 'recurring', priority: 6 },
        { rule_name: 'Quarter → 25% Day', metric_type: 'quarter', threshold_count: 1, penalty_type: 'day_percent', penalty_value: 25, calculation_mode: 'recurring', priority: 7 },
        { rule_name: 'Absent → 0% Day', metric_type: 'absent', threshold_count: 1, penalty_type: 'day_percent', penalty_value: 0, calculation_mode: 'recurring', priority: 8 },
      ].map((r) => ({
        ...r,
        rule_template_id: template.id,
        period: 'monthly',
        is_active: true,
      }));
      await supabase.from('rule_template_items').insert(presetRows);
      await fetchItems(template.id);
      onSaved('Standard Preset Added');
    } finally {
      setSaving(false);
    }
  };

  const addConversionRule = async () => {
    if (!template || saving) return;
    setSaving(true);
    try {
      const cnt = Math.max(1, Number(cCount) || 1);
      const val = Number(cVal) || 1;
      const targetLabel = cTarget === 'half_day' ? 'Half Day' : cTarget === 'absent' ? 'Absent' : 'Paid Leave';
      await supabase.from('rule_template_items').insert({
        rule_template_id: template.id,
        rule_name: `${cnt} ${STATUS_LABELS[cMetric] || cMetric} → ${val} ${targetLabel}`,
        metric_type: cMetric,
        threshold_count: cnt,
        period: 'monthly',
        penalty_type: cTarget,
        penalty_value: val,
        calculation_mode: cMode,
        priority: items.length + 1,
        is_active: true,
      });
      await fetchItems(template.id);
      onSaved('Rule Added');
    } finally {
      setSaving(false);
    }
  };

  const saveDayRates = async () => {
    if (!template || saving) return;
    setSaving(true);
    try {
      await supabase
        .from('rule_template_items')
        .delete()
        .eq('rule_template_id', template.id)
        .in('penalty_type', ['day_percent', 'day_count']);

      const rows = (['present', 'late', 'half_day', 'quarter', 'absent'] as const).map((k, idx) => ({
        rule_template_id: template.id,
        rule_name: `${STATUS_LABELS[k]} → ${Number(rates[k] || 0)}% Day`,
        metric_type: k,
        threshold_count: 1,
        period: 'monthly',
        penalty_type: 'day_percent',
        penalty_value: Number(rates[k] || 0),
        calculation_mode: 'recurring',
        priority: 20 + idx,
        is_active: true,
      }));
      await supabase.from('rule_template_items').insert(rows);
      await fetchItems(template.id);
      onSaved('Day Rates Saved');
    } finally {
      setSaving(false);
    }
  };

  const toggleItem = async (item: RuleItemRow) => {
    setBusyId(item.id);
    try {
      await supabase.from('rule_template_items').update({ is_active: !item.is_active }).eq('id', item.id);
      if (template) await fetchItems(template.id);
    } finally {
      setBusyId(null);
    }
  };

  const deleteItem = async (id: string) => {
    setBusyId(id);
    try {
      await supabase.from('rule_template_items').delete().eq('id', id);
      if (template) await fetchItems(template.id);
      onSaved('Rule Removed');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <HRModal
      open={Boolean(template)}
      maxWidth={tab === 'test' ? '900px' : '560px'}
      title={template?.name || 'Rule Template'}
      onClose={onClose}
    >
      {/* Name & Description */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
        <input className="hr-input" style={{ width: '100%' }} value={name} onChange={(e) => setName(e.target.value)} placeholder="Template Name" />
        <input className="hr-input" style={{ width: '100%' }} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Description" />
      </div>

      {/* Minimal Tab Strip */}
      <div style={{ display: 'flex', gap: '18px', borderBottom: '1px solid #2E2E2E' }}>
        {(
          [
            { id: 'rules', label: `Rules (${conversionItems.length})` },
            { id: 'rates', label: 'Day Pay %' },
            { id: 'test', label: 'Test' },
          ] as const
        ).map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              style={{
                background: 'transparent',
                border: 'none',
                borderBottom: active ? '2px solid #FFFFFF' : '2px solid transparent',
                padding: '6px 2px 10px',
                color: active ? '#FFFFFF' : '#737373',
                fontSize: '13px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: CONVERSION RULES */}
      {tab === 'rules' && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: '64px 1fr 64px 1fr', gap: '8px', alignItems: 'center' }}>
            <input
              type="text"
              inputMode="numeric"
              className="hr-input"
              style={{ width: '100%', height: '40px', textAlign: 'center', borderRadius: '12px' }}
              value={cCount}
              onChange={(e) => setCCount(e.target.value.replace(/[^0-9]/g, ''))}
            />
            <CustomSelect
              value={cMetric}
              options={[
                { value: 'late', label: 'Lates' },
                { value: 'half_day', label: 'Half Days' },
                { value: 'quarter', label: 'Quarters' },
              ]}
              onChange={setCMetric}
            />
            <input
              type="text"
              inputMode="decimal"
              className="hr-input"
              style={{ width: '100%', height: '40px', textAlign: 'center', borderRadius: '12px' }}
              value={cVal}
              onChange={(e) => setCVal(e.target.value.replace(/[^0-9.]/g, ''))}
            />
            <CustomSelect
              value={cTarget}
              options={[
                { value: 'absent', label: 'Absent' },
                { value: 'half_day', label: 'Half Day' },
                { value: 'leave_deduction', label: 'Paid Leave' },
              ]}
              onChange={setCTarget}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '8px', alignItems: 'center' }}>
            <CustomSelect
              value={cMode}
              options={[
                { value: 'waterfall', label: 'Waterfall (Remainder)' },
                { value: 'recurring', label: 'Recurring (Every N)' },
                { value: 'slab', label: 'Slab (Milestone)' },
              ]}
              onChange={setCMode}
            />
            <button
              type="button"
              disabled={saving}
              onClick={addConversionRule}
              style={{ height: '38px', padding: '0 14px', borderRadius: '10px', border: 'none', background: '#FFFFFF', color: '#000', display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '13px', fontWeight: 600, cursor: saving ? 'not-allowed' : 'pointer' }}
            >
              {saving ? <Loader2 size={14} style={{ animation: 'spin 0.8s linear infinite' }} /> : <Plus size={14} />}
              Add
            </button>
          </div>

          {/* Flat Rules List */}
          <div style={{ maxHeight: '190px', overflowY: 'auto' }}>
            {loading ? (
              <div style={{ fontSize: '12px', color: '#737373', padding: '16px 0', textAlign: 'center' }}>Loading...</div>
            ) : conversionItems.length === 0 ? (
              <div style={{ padding: '16px 0', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '12px', color: '#737373' }}>No conversion rules</span>
                <button
                  type="button"
                  disabled={saving}
                  onClick={applyStandardPreset}
                  style={{ background: 'rgba(255,255,255,0.08)', color: '#FFFFFF', border: 'none', borderRadius: '8px', padding: '6px 12px', fontSize: '12px', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}
                >
                  {saving ? <Loader2 size={13} style={{ animation: 'spin 0.8s linear infinite' }} /> : <Sparkles size={13} />}
                  Load Standard Preset
                </button>
              </div>
            ) : (
              conversionItems.map((item) => (
                <div
                  key={item.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '9px 2px',
                    borderBottom: '1px solid #2A2A2A',
                    opacity: item.is_active ? 1 : 0.45,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ fontSize: '13px', fontWeight: 500, color: '#FFFFFF' }}>{item.rule_name}</span>
                    <span style={{ fontSize: '11px', color: '#737373' }}>{MODE_LABELS[item.calculation_mode] || item.calculation_mode}</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <button
                      type="button"
                      onClick={() => toggleItem(item)}
                      style={{
                        width: '34px',
                        height: '18px',
                        borderRadius: '999px',
                        border: 'none',
                        background: item.is_active ? '#4ADE80' : '#3A3A3A',
                        position: 'relative',
                        cursor: 'pointer',
                      }}
                    >
                      <span
                        style={{
                          position: 'absolute',
                          top: '2px',
                          left: item.is_active ? '18px' : '2px',
                          width: '14px',
                          height: '14px',
                          borderRadius: '50%',
                          background: '#FFFFFF',
                          transition: 'left 0.2s ease',
                        }}
                      />
                    </button>
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => deleteItem(item.id)}
                      style={{ background: 'transparent', border: 'none', color: '#737373', cursor: 'pointer', display: 'inline-flex', padding: 0 }}
                    >
                      {busyId === item.id ? <Loader2 size={14} style={{ animation: 'spin 0.8s linear infinite' }} /> : <Trash2 size={14} />}
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </>
      )}

      {/* TAB 2: DIRECT DAY PAY % RATES */}
      {tab === 'rates' && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '8px' }}>
            {(
              [
                { key: 'present', label: 'Present' },
                { key: 'late', label: 'Late' },
                { key: 'half_day', label: 'Half Day' },
                { key: 'quarter', label: 'Quarter' },
                { key: 'absent', label: 'Absent' },
              ] as const
            ).map((r) => (
              <label key={r.key} style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <span style={{ fontSize: '11px', color: '#888' }}>{r.label} %</span>
                <input
                  type="text"
                  inputMode="numeric"
                  className="hr-input"
                  style={{ width: '100%', textAlign: 'center', borderRadius: '10px' }}
                  value={rates[r.key]}
                  onChange={(e) => setRates((prev) => ({ ...prev, [r.key]: e.target.value.replace(/[^0-9]/g, '') }))}
                />
              </label>
            ))}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button
              type="button"
              disabled={saving}
              onClick={saveDayRates}
              style={{ height: '36px', padding: '0 16px', borderRadius: '10px', border: 'none', background: '#FFFFFF', color: '#000', fontSize: '12.5px', fontWeight: 600, cursor: saving ? 'not-allowed' : 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            >
              {saving && <Loader2 size={13} style={{ animation: 'spin 0.8s linear infinite' }} />}
              Update Rates
            </button>
          </div>
        </>
      )}

      {/* TAB 3: LIVE TEST SIMULATOR */}
      {tab === 'test' && (
        <div style={{ display: 'grid', gridTemplateColumns: '240px 1fr', gap: '16px', alignItems: 'start' }}>
          {/* Left: Inputs */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
            {[
              { label: 'Salary', val: tSalary, set: setTSalary, full: true },
              { label: 'Days', val: tDays, set: setTDays },
              { label: 'On Time', val: tOnTime, set: setTOnTime },
              { label: 'Lates', val: tLate, set: setTLate },
              { label: 'Half Day', val: tHalfDay, set: setTHalfDay },
              { label: 'Quarter', val: tQuarter, set: setTQuarter },
              { label: 'Absent', val: tAbsent, set: setTAbsent },
              { label: 'Week Off', val: tWeekOff, set: setTWeekOff },
              { label: 'Paid Leave', val: tPaidLeave, set: setTPaidLeave },
            ].map((f) => (
              <label key={f.label} style={{ display: 'flex', flexDirection: 'column', gap: '3px', gridColumn: f.full ? '1 / -1' : undefined }}>
                <span style={{ fontSize: '11px', color: '#888' }}>{f.label}</span>
                <input
                  type="text"
                  inputMode="decimal"
                  className="hr-input"
                  style={{ width: '100%', height: '34px', fontSize: '12.5px', borderRadius: '10px' }}
                  value={f.val}
                  onChange={(e) => f.set(e.target.value.replace(/[^0-9.]/g, ''))}
                />
              </label>
            ))}
          </div>

          {/* Right: Tabular Conversion Chart */}
          <div style={{ overflowX: 'auto', borderRadius: '12px', border: '1px solid #2E2E2E', background: '#1A1A1A' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid #2A2A2A', color: '#737373', textAlign: 'left', fontSize: '10px', textTransform: 'uppercase' }}>
                  <th style={{ padding: '8px 10px', fontWeight: 600 }}>Stage</th>
                  <th style={{ padding: '8px 10px', fontWeight: 600 }}>Breakdown</th>
                  <th style={{ padding: '8px 10px', fontWeight: 600, textAlign: 'right' }}>Result</th>
                </tr>
              </thead>
              <tbody>
                {simResult.steps.map((s, idx) => (
                  <tr key={s.label} style={{ borderBottom: '1px solid #242424' }}>
                    <td style={{ padding: '8px 10px', color: '#E5E5E5', fontWeight: 500, whiteSpace: 'nowrap' }}>
                      {idx + 1}. {s.label}
                    </td>
                    <td style={{ padding: '8px 10px' }}>
                      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '5px' }}>
                        {s.tokens.map((tok, ti) => (
                          <React.Fragment key={`${s.label}-${ti}`}>
                            {ti > 0 && <span style={{ color: '#525252', fontSize: '10px' }}>{ti === 1 && (s.label === 'Lates' || s.label === 'Half Days') ? '→' : '+'}</span>}
                            <span style={{ background: '#262626', color: '#D4D4D4', padding: '2px 7px', borderRadius: '6px', fontSize: '11px', whiteSpace: 'nowrap' }}>
                              {tok}
                            </span>
                          </React.Fragment>
                        ))}
                      </div>
                    </td>
                    <td
                      style={{
                        padding: '8px 10px',
                        color: s.tone === 'danger' ? '#F87171' : s.tone === 'success' ? '#4ADE80' : '#FFFFFF',
                        fontWeight: 600,
                        textAlign: 'right',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {s.result}
                    </td>
                  </tr>
                ))}
                <tr style={{ borderBottom: '1px solid #2A2A2A' }}>
                  <td style={{ padding: '8px 10px', color: '#E5E5E5', fontWeight: 500, whiteSpace: 'nowrap' }}>Present</td>
                  <td style={{ padding: '8px 10px' }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                      {simResult.presentBreakdown.map((p) => (
                        <span key={p.label} style={{ background: '#262626', color: '#A3A3A3', padding: '2px 7px', borderRadius: '6px', fontSize: '11px', whiteSpace: 'nowrap' }}>
                          {p.label}: <span style={{ color: '#D4D4D4', fontWeight: 400 }}>{p.val}</span>
                        </span>
                      ))}
                    </div>
                  </td>
                  <td style={{ padding: '8px 10px', color: '#4ADE80', fontWeight: 600, textAlign: 'right', whiteSpace: 'nowrap' }}>
                    {simResult.payableDays}/{tDays}d
                  </td>
                </tr>
              </tbody>
              <tfoot>
                <tr style={{ background: '#212121' }}>
                  <td style={{ padding: '10px', color: '#A3A3A3', fontWeight: 600, whiteSpace: 'nowrap' }}>
                    Cut: <span style={{ color: '#F87171' }}>−{formatINR(simResult.attendanceDeduction)}</span>
                  </td>
                  <td style={{ padding: '10px', color: '#737373' }}>
                    {simResult.payableDays}d × {formatINR(simResult.perDay)}
                  </td>
                  <td style={{ padding: '10px', color: '#4ADE80', fontSize: '16px', fontWeight: 700, textAlign: 'right', whiteSpace: 'nowrap' }}>
                    {formatINR(simResult.netSalary)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {/* Footer */}
      <div style={{ display: 'flex', justifyContent: 'center', gap: '10px', paddingTop: '4px' }}>
        <button type="button" onClick={onClose} style={{ background: 'rgba(255,255,255,0.08)', color: '#FFFFFF', border: 'none', padding: '10px 18px', borderRadius: '12px', fontSize: '13px', fontWeight: 600, cursor: 'pointer' }}>
          Cancel
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={saveHeader}
          style={{ background: '#FFFFFF', color: '#000', border: 'none', padding: '10px 22px', borderRadius: '12px', fontSize: '13px', fontWeight: 600, cursor: saving ? 'not-allowed' : 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
        >
          {saving && <Loader2 size={14} style={{ animation: 'spin 0.8s linear infinite' }} />}
          Save
        </button>
      </div>
    </HRModal>
  );
}
