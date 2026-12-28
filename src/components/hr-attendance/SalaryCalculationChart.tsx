'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Calculator, ChevronLeft, ChevronRight, AlertTriangle } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { HRModal, CustomSelect, formatINR } from './types';

export interface CalcRuleItem {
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

export interface AttendanceCounts {
  onTime: number;
  late: number;
  halfDay: number;
  quarter: number;
  absent: number;
  weekOff: number;
}

export interface SalaryCalculationChartProps {
  templateName: string;
  rules: CalcRuleItem[];
  baseSalary: number;
  totalDaysInMonth: number;
  counts: AttendanceCounts;
  paidLeaveUsed: number;
  extraPay?: number;
}

interface ConversionStep {
  label: string;
  formula: string;
  tokens: string[];
  result: string;
  tone?: 'neutral' | 'danger' | 'success';
}

function fmtDays(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\.?0+$/, '');
}

export function computeTemplateCalculation({
  rules,
  baseSalary,
  totalDaysInMonth,
  counts,
  paidLeaveUsed,
  extraPay = 0,
}: Omit<SalaryCalculationChartProps, 'templateName'>) {
  const safeBaseSalary = Number(baseSalary || 0);
  const safeTotalDays = Number(totalDaysInMonth || 30);
  const safeCounts = {
    onTime: Number(counts?.onTime || 0),
    late: Number(counts?.late || 0),
    halfDay: Number(counts?.halfDay || 0),
    quarter: Number(counts?.quarter || 0),
    absent: Number(counts?.absent || 0),
    weekOff: Number(counts?.weekOff || 0),
  };
  const safePaidLeave = Number(paidLeaveUsed || 0);
  const safeExtraPay = Number(extraPay || 0);

  const activeRules = (rules || []).filter((r) => r.is_active !== false);
  const perDay = safeTotalDays > 0 ? safeBaseSalary / safeTotalDays : 0;

  // 1. Determine Day Pay Fractions from template (defaults: P/L=1, H=0.5, Q=0.25, A=0)
  const dayPayPct: Record<string, number> = {
    present: 100,
    late: 100,
    half_day: 50,
    quarter: 25,
    absent: 0,
  };

  for (const r of activeRules) {
    if (r.penalty_type === 'day_percent' && r.metric_type in dayPayPct) {
      dayPayPct[r.metric_type] = Math.max(0, Math.min(100, Number(r.penalty_value || 0)));
    } else if (r.penalty_type === 'day_count' && r.metric_type in dayPayPct) {
      dayPayPct[r.metric_type] = Math.max(0, Math.min(100, Number(r.penalty_value || 0) * 100));
    }
  }

  // Helper to apply conversion rules for a given metric
  const applyConversions = (
    initialCount: number,
    metric: string,
    allowedTargets: string[]
  ) => {
    const matching = activeRules
      .filter(
        (r) =>
          r.metric_type === metric &&
          allowedTargets.includes(r.penalty_type) &&
          Number(r.threshold_count) > 0
      )
      .sort((a, b) => Number(b.threshold_count) - Number(a.threshold_count));

    const produced: Record<string, number> = { absent: 0, half_day: 0, quarter: 0 };
    const breakdownParts: string[] = [];
    let remaining = initialCount;

    if (matching.length === 0) {
      return { produced, remaining, breakdownParts, hadRules: false };
    }

    const hasWaterfall = matching.some((r) => r.calculation_mode === 'waterfall');

    if (hasWaterfall) {
      for (const r of matching) {
        const thresh = Number(r.threshold_count);
        const val = Number(r.penalty_value || 1);
        if (remaining >= thresh) {
          const times = Math.floor(remaining / thresh);
          const gained = times * val;
          produced[r.penalty_type] = (produced[r.penalty_type] || 0) + gained;
          remaining -= times * thresh;
          const tLabel = r.penalty_type === 'absent' ? 'A' : r.penalty_type === 'half_day' ? 'H' : 'Q';
          const mLabel = metric === 'late' ? 'L' : metric === 'half_day' ? 'H' : 'Q';
          breakdownParts.push(`${times * thresh}${mLabel} → ${fmtDays(gained)}${tLabel} ( ${thresh}${mLabel} = ${val}${tLabel} )`);
        }
      }
    } else {
      for (const r of matching) {
        const thresh = Number(r.threshold_count);
        const val = Number(r.penalty_value || 1);
        const mLabel = metric === 'late' ? 'L' : metric === 'half_day' ? 'H' : 'Q';
        const tLabel = r.penalty_type === 'absent' ? 'A' : r.penalty_type === 'half_day' ? 'H' : 'Q';

        if (r.calculation_mode === 'recurring') {
          const times = Math.floor(remaining / thresh);
          if (times > 0) {
            const gained = times * val;
            produced[r.penalty_type] = (produced[r.penalty_type] || 0) + gained;
            remaining -= times * thresh;
            breakdownParts.push(`${times * thresh}${mLabel} → ${fmtDays(gained)}${tLabel}`);
          }
        } else {
          // slab
          if (remaining >= thresh) {
            produced[r.penalty_type] = (produced[r.penalty_type] || 0) + val;
            remaining -= thresh;
            breakdownParts.push(`${thresh}${mLabel} → ${fmtDays(val)}${tLabel}`);
          }
        }
      }
    }

    return { produced, remaining, breakdownParts, hadRules: true };
  };

  const steps: ConversionStep[] = [];

  // Step 1: Lates Conversion
  const lateConv = applyConversions(safeCounts.late, 'late', ['absent', 'half_day', 'quarter']);
  if (safeCounts.late > 0 || lateConv.hadRules) {
    const parts = [...lateConv.breakdownParts];
    if (lateConv.remaining > 0) {
      parts.push(`${lateConv.remaining}L → ${dayPayPct.late}% Pay`);
    }
    const resParts: string[] = [];
    if (lateConv.produced.absent > 0) resParts.push(`${fmtDays(lateConv.produced.absent)} Absent`);
    if (lateConv.produced.half_day > 0) resParts.push(`${fmtDays(lateConv.produced.half_day)} Half Day`);
    if (lateConv.produced.quarter > 0) resParts.push(`${fmtDays(lateConv.produced.quarter)} Quarter`);
    if (resParts.length === 0) resParts.push(lateConv.hadRules ? 'No Cut' : 'No Late Rule');

    steps.push({
      label: 'Lates',
      formula: `${safeCounts.late} Lates${parts.length ? ` (${parts.join(' + ')})` : ''}`,
      tokens: [`${safeCounts.late} Lates`, ...parts],
      result: resParts.join(', '),
      tone: 'neutral',
    });
  }

  // Step 2: Half Days Conversion
  const totalHalfDays = safeCounts.halfDay + lateConv.produced.half_day;
  const hdConv = applyConversions(totalHalfDays, 'half_day', ['absent']);
  if (totalHalfDays > 0 || hdConv.hadRules) {
    const baseFormula =
      lateConv.produced.half_day > 0
        ? `${safeCounts.halfDay}H + ${fmtDays(lateConv.produced.half_day)}H ( from Lates ) = ${fmtDays(totalHalfDays)}H`
        : `${fmtDays(totalHalfDays)}H`;
    const parts = [...hdConv.breakdownParts];
    if (hdConv.remaining > 0) {
      parts.push(`${fmtDays(hdConv.remaining)}H → ${dayPayPct.half_day}% Pay`);
    }
    const resParts: string[] = [];
    if (hdConv.produced.absent > 0) resParts.push(`${fmtDays(hdConv.produced.absent)} Absent`);
    if (hdConv.remaining > 0) resParts.push(`${fmtDays(hdConv.remaining)} Half Day`);
    if (resParts.length === 0) resParts.push('No Cut');

    steps.push({
      label: 'Half Days',
      formula: `${baseFormula}${parts.length ? ` (${parts.join(' + ')})` : ''}`,
      tokens: [baseFormula, ...parts],
      result: resParts.join(', '),
      tone: 'neutral',
    });
  }

  // Step 3: Quarter Conversion (if any) & Absent/Cut Summary
  const totalQuarters = safeCounts.quarter + lateConv.produced.quarter;
  const qConv = applyConversions(totalQuarters, 'quarter', ['absent', 'half_day']);
  const finalHalfDays = hdConv.remaining + qConv.produced.half_day;
  const finalQuarters = qConv.remaining;

  const rawTotalAbsent = safeCounts.absent + lateConv.produced.absent + hdConv.produced.absent + qConv.produced.absent;
  const absentCutPerDay = (100 - dayPayPct.absent) / 100;
  const halfDayCutPerDay = (100 - dayPayPct.half_day) / 100;
  const quarterCutPerDay = (100 - dayPayPct.quarter) / 100;
  const lateRemCutPerDay = (100 - dayPayPct.late) / 100;

  const cutBeforeLeave = Number(
    (
      rawTotalAbsent * absentCutPerDay +
      finalHalfDays * halfDayCutPerDay +
      finalQuarters * quarterCutPerDay +
      lateConv.remaining * lateRemCutPerDay
    ).toFixed(2)
  );

  const cutParts: string[] = [];
  if (safeCounts.absent > 0) cutParts.push(`Actual: ${fmtDays(safeCounts.absent)}A`);
  if (lateConv.produced.absent > 0) cutParts.push(`From Lates: ${fmtDays(lateConv.produced.absent)}A`);
  if (hdConv.produced.absent > 0) cutParts.push(`From Half Days: ${fmtDays(hdConv.produced.absent)}A`);
  if (qConv.produced.absent > 0) cutParts.push(`From Quarter: ${fmtDays(qConv.produced.absent)}A`);
  if (finalHalfDays > 0) cutParts.push(`Half Day: ${fmtDays(finalHalfDays * halfDayCutPerDay)}d`);
  if (finalQuarters > 0) cutParts.push(`Quarter: ${fmtDays(finalQuarters * quarterCutPerDay)}d`);

  steps.push({
    label: 'Absent & Cut',
    formula: cutParts.length ? cutParts.join(' + ') : 'No Cut Days',
    tokens: cutParts.length ? cutParts : ['0 Cut'],
    result: `${fmtDays(cutBeforeLeave)}d Cut`,
    tone: cutBeforeLeave > 0 ? 'danger' : 'neutral',
  });

  // Step 4: Paid Leave Adjustment
  const leaveAdjusted = Number(Math.min(cutBeforeLeave, Math.max(0, safePaidLeave)).toFixed(2));
  const finalCutDays = Number(Math.max(0, cutBeforeLeave - leaveAdjusted).toFixed(2));

  steps.push({
    label: 'Paid Leave',
    formula: `${fmtDays(cutBeforeLeave)}d Cut − ${fmtDays(leaveAdjusted)} Leave`,
    tokens: [`${fmtDays(cutBeforeLeave)}d Cut`, `− ${fmtDays(leaveAdjusted)} Leave`],
    result: `${fmtDays(finalCutDays)}d Final Cut`,
    tone: finalCutDays > 0 ? 'danger' : 'success',
  });

  // Step 5: Present / Payable Breakdown
  const convertedOnTime = lateConv.remaining;
  const halfDayPayCredit = Number((finalHalfDays * (dayPayPct.half_day / 100)).toFixed(2));
  const quarterPayCredit = Number((finalQuarters * (dayPayPct.quarter / 100)).toFixed(2));
  const payableDays = Number(Math.max(0, safeTotalDays - finalCutDays).toFixed(2));

  const lateCutFromLates = Number(
    (
      lateConv.produced.absent * absentCutPerDay +
      lateConv.produced.half_day * halfDayCutPerDay +
      lateConv.produced.quarter * quarterCutPerDay +
      lateConv.remaining * lateRemCutPerDay
    ).toFixed(2)
  );
  const netPresentFromLates = Number(Math.max(0, safeCounts.late - lateCutFromLates).toFixed(2));
  const lateCutTags: string[] = [];
  if (lateConv.produced.absent > 0) lateCutTags.push(`${fmtDays(lateConv.produced.absent)}A`);
  if (lateConv.produced.half_day > 0) lateCutTags.push(`${fmtDays(lateConv.produced.half_day)}H`);
  if (lateConv.produced.quarter > 0) lateCutTags.push(`${fmtDays(lateConv.produced.quarter)}Q`);

  const hdNetCut = Number((safeCounts.halfDay * halfDayCutPerDay).toFixed(2));
  const netPresentFromHalfDays = Number(Math.max(0, safeCounts.halfDay - hdNetCut).toFixed(2));

  const qNetPresent = Number((safeCounts.quarter * (dayPayPct.quarter / 100)).toFixed(2));

  const presentBreakdown = [
    { label: 'On Time', val: fmtDays(safeCounts.onTime) },
    {
      label: 'From Lates',
      val:
        safeCounts.late > 0
          ? `${fmtDays(netPresentFromLates)}  ( ${safeCounts.late}L${lateCutTags.length ? ` − ${lateCutTags.join(' − ')}` : ''} )`
          : '0',
    },
    {
      label: 'From Half Days',
      val:
        safeCounts.halfDay > 0 || lateConv.produced.half_day > 0
          ? `${fmtDays(netPresentFromHalfDays)}  ( ${safeCounts.halfDay}H${lateConv.produced.half_day > 0 ? ` + ${fmtDays(lateConv.produced.half_day)}H from Lates` : ''} − ${fmtDays(hdNetCut)} cut )`
          : '0',
    },
    {
      label: 'From Quarter',
      val: safeCounts.quarter > 0 ? `${fmtDays(qNetPresent)}  ( ${safeCounts.quarter}Q )` : '0',
    },
    { label: 'Week Off', val: fmtDays(safeCounts.weekOff) },
    { label: 'Paid Leave', val: fmtDays(leaveAdjusted) },
  ];

  steps.push({
    label: 'Payable Days',
    formula: `${safeTotalDays}d Month − ${fmtDays(finalCutDays)}d Cut`,
    tokens: [`${safeTotalDays}d Month`, `− ${fmtDays(finalCutDays)}d Cut`],
    result: `${fmtDays(payableDays)} / ${safeTotalDays}d`,
    tone: 'success',
  });

  // Step 6: Any Fixed / Per-Day Salary Rules
  let ruleSalaryDeduction = 0;
  let ruleSalaryAddition = 0;
  const metricCounts: Record<string, number> = {
    present: safeCounts.onTime,
    late: safeCounts.late,
    half_day: safeCounts.halfDay,
    quarter: safeCounts.quarter,
    absent: safeCounts.absent,
  };

  for (const r of activeRules) {
    const cnt = metricCounts[r.metric_type] || 0;
    if (cnt <= 0) continue;
    const val = Number(r.penalty_value || 0);
    if (r.penalty_type === 'deduct_fixed') ruleSalaryDeduction += cnt * val;
    else if (r.penalty_type === 'deduct_per_day_pct') ruleSalaryDeduction += cnt * perDay * (val / 100);
    else if (r.penalty_type === 'pay_fixed') ruleSalaryAddition += cnt * val;
    else if (r.penalty_type === 'pay_per_day_pct') ruleSalaryAddition += cnt * perDay * (val / 100);
  }

  if (ruleSalaryDeduction > 0 || ruleSalaryAddition > 0) {
    const parts: string[] = [];
    if (ruleSalaryDeduction > 0) parts.push(`− ${formatINR(ruleSalaryDeduction)}`);
    if (ruleSalaryAddition > 0) parts.push(`+ ${formatINR(ruleSalaryAddition)}`);
    steps.push({
      label: 'Salary Rule Adj.',
      formula: 'Fixed / Per-Day % Template Rules',
      tokens: parts,
      result: parts.join(' / '),
      tone: 'neutral',
    });
  }

  const attendanceDeduction = Math.round(finalCutDays * perDay + ruleSalaryDeduction);
  const netSalary = Math.max(
    0,
    Math.round(payableDays * perDay + ruleSalaryAddition - ruleSalaryDeduction + safeExtraPay)
  );

  return {
    perDay,
    steps,
    presentBreakdown,
    dayPayPct,
    rawTotalAbsent,
    finalHalfDays,
    finalQuarters,
    cutBeforeLeave,
    leaveAdjusted,
    finalCutDays,
    payableDays,
    attendanceDeduction,
    netSalary,
  };
}

export default function SalaryCalculationChart({
  templateName,
  rules,
  baseSalary,
  totalDaysInMonth,
  counts,
  paidLeaveUsed,
  extraPay = 0,
}: SalaryCalculationChartProps) {
  const calc = useMemo(
    () =>
      computeTemplateCalculation({
        rules,
        baseSalary,
        totalDaysInMonth,
        counts,
        paidLeaveUsed,
        extraPay,
      }),
    [rules, baseSalary, totalDaysInMonth, counts, paidLeaveUsed, extraPay]
  );

  // Separate Salary Calculator Modal State
  const [calcOpen, setCalcOpen] = useState(false);
  const [ruleTemplates, setRuleTemplates] = useState<Array<{ id: string; name: string }>>([]);
  const [timingTemplates, setTimingTemplates] = useState<Array<{ id: string; name: string; late_applied?: boolean; halfday_applied?: boolean; quarter_applied?: boolean }>>([]);
  const [holidayTemplates, setHolidayTemplates] = useState<Array<{ id: string; name: string }>>([]);

  const [selRuleId, setSelRuleId] = useState('');
  const [selTimingId, setSelTimingId] = useState('');
  const [selHolidayId, setSelHolidayId] = useState('');
  const [modalRules, setModalRules] = useState<CalcRuleItem[]>(rules);

  const [mSalary, setMSalary] = useState(String(baseSalary || 0));
  const [mDays, setMDays] = useState(String(totalDaysInMonth || 30));
  const [mOnTime, setMOnTime] = useState(String(counts?.onTime || 0));
  const [mLate, setMLate] = useState(String(counts?.late || 0));
  const [mHalfDay, setMHalfDay] = useState(String(counts?.halfDay || 0));
  const [mQuarter, setMQuarter] = useState(String(counts?.quarter || 0));
  const [mAbsent, setMAbsent] = useState(String(counts?.absent || 0));
  const [mWeekOff, setMWeekOff] = useState(String(counts?.weekOff || 0));
  const [mPaidLeave, setMPaidLeave] = useState(String(paidLeaveUsed || 0));

  const openCalculator = async () => {
    setMSalary(String(baseSalary || 0));
    setMDays(String(totalDaysInMonth || 30));
    setMOnTime(String(counts?.onTime || 0));
    setMLate(String(counts?.late || 0));
    setMHalfDay(String(counts?.halfDay || 0));
    setMQuarter(String(counts?.quarter || 0));
    setMAbsent(String(counts?.absent || 0));
    setMWeekOff(String(counts?.weekOff || 0));
    setMPaidLeave(String(paidLeaveUsed || 0));
    setModalRules(rules);
    setCalcOpen(true);

    const [rtRes, ttRes, htRes] = await Promise.all([
      supabase.from('rule_templates').select('id, name').eq('is_active', true).order('name'),
      supabase.from('timing_templates').select('id, name, late_applied, halfday_applied, quarter_applied').eq('is_active', true).order('name'),
      supabase.from('holiday_templates').select('id, name').order('name'),
    ]);
    const rts = (rtRes.data as Array<{ id: string; name: string }>) || [];
    const tts = (ttRes.data as Array<{ id: string; name: string; late_applied?: boolean; halfday_applied?: boolean; quarter_applied?: boolean }>) || [];
    const hts = (htRes.data as Array<{ id: string; name: string }>) || [];
    setRuleTemplates(rts);
    setTimingTemplates(tts);
    setHolidayTemplates(hts);

    const matchedRule = rts.find((r) => r.name === templateName);
    if (matchedRule) setSelRuleId(matchedRule.id);
    else if (rts[0]) setSelRuleId(rts[0].id);

    if (tts[0] && !selTimingId) setSelTimingId(tts[0].id);
    if (hts[0] && !selHolidayId) setSelHolidayId(hts[0].id);
  };

  useEffect(() => {
    if (!calcOpen || !selRuleId) return;
    supabase
      .from('rule_template_items')
      .select('*')
      .eq('rule_template_id', selRuleId)
      .eq('is_active', true)
      .order('priority', { ascending: true })
      .then(({ data }) => {
        setModalRules((data as CalcRuleItem[]) || []);
      });
  }, [calcOpen, selRuleId]);

  const handleHolidayChange = async (holId: string) => {
    setSelHolidayId(holId);
    if (!holId) return;
    const { count } = await supabase
      .from('holiday_template_dates')
      .select('id', { count: 'exact', head: true })
      .eq('holiday_template_id', holId)
      .eq('is_active', true);
    if (count != null) setMWeekOff(String(count));
  };

  const selectedTimingObj = useMemo(
    () => timingTemplates.find((t) => t.id === selTimingId) || null,
    [timingTemplates, selTimingId]
  );

  const enteredDayTotal = useMemo(
    () =>
      (Number(mOnTime) || 0) +
      (Number(mLate) || 0) +
      (Number(mHalfDay) || 0) +
      (Number(mQuarter) || 0) +
      (Number(mAbsent) || 0) +
      (Number(mWeekOff) || 0),
    [mOnTime, mLate, mHalfDay, mQuarter, mAbsent, mWeekOff]
  );
  const monthDaysNum = Number(mDays) || 30;
  const daysOverflow = enteredDayTotal > monthDaysNum;

  const modalCalc = useMemo(
    () =>
      computeTemplateCalculation({
        rules: modalRules,
        baseSalary: Number(mSalary) || 0,
        totalDaysInMonth: Math.max(1, Number(mDays) || 30),
        counts: {
          onTime: Number(mOnTime) || 0,
          late: selectedTimingObj?.late_applied === false ? 0 : Number(mLate) || 0,
          halfDay: selectedTimingObj?.halfday_applied === false ? 0 : Number(mHalfDay) || 0,
          quarter: selectedTimingObj?.quarter_applied === false ? 0 : Number(mQuarter) || 0,
          absent: Number(mAbsent) || 0,
          weekOff: Number(mWeekOff) || 0,
        },
        paidLeaveUsed: Number(mPaidLeave) || 0,
        extraPay: 0,
      }),
    [modalRules, mSalary, mDays, mOnTime, mLate, mHalfDay, mQuarter, mAbsent, mWeekOff, mPaidLeave, selectedTimingObj]
  );

  return (
    <div
      style={{
        background: '#262626',
        border: '1px solid #363636',
        borderRadius: '20px',
        padding: '22px',
        marginBottom: '20px',
      }}
    >
      {/* Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '10px',
          marginBottom: '16px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 600, color: '#FFFFFF' }}>
            Calculation Chart
          </h3>
          <span
            style={{
              fontSize: '11px',
              fontWeight: 500,
              color: '#D4D4D4',
              background: '#1C1C1C',
              border: '1px solid #333333',
              padding: '3px 10px',
              borderRadius: '999px',
            }}
          >
            {templateName || 'Default Rules'}
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{ fontSize: '12px', color: '#A3A3A3' }}>
            Per Day: <strong style={{ color: '#FFFFFF' }}>{formatINR(calc.perDay)}</strong>{' '}
            <span style={{ color: '#737373' }}>({totalDaysInMonth}d)</span>
          </div>
          <button
            type="button"
            onClick={openCalculator}
            style={{
              background: '#1C1C1C',
              border: '1px solid #363636',
              color: '#FFFFFF',
              borderRadius: '10px',
              padding: '6px 12px',
              fontSize: '12px',
              fontWeight: 600,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              cursor: 'pointer',
            }}
          >
            <Calculator size={13} />
            Salary Calculator
          </button>
        </div>
      </div>

      {/* Raw Attendance KPI Cards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))',
          gap: '10px',
          marginBottom: '16px',
        }}
      >
        {[
          { label: 'On Time', val: Number(counts?.onTime || 0), color: '#4ADE80' },
          { label: 'Lates', val: Number(counts?.late || 0), color: '#FACC15' },
          { label: 'Half Day', val: Number(counts?.halfDay || 0), color: '#FB923C' },
          { label: 'Quarter', val: Number(counts?.quarter || 0), color: '#F97316' },
          { label: 'Absent', val: Number(counts?.absent || 0), color: '#F87171' },
          { label: 'Week Off', val: Number(counts?.weekOff || 0), color: '#A855F7' },
          { label: 'Paid Leave', val: Number(paidLeaveUsed || 0), color: '#60A5FA' },
        ].map((item) => (
          <div
            key={item.label}
            style={{
              background: '#1C1C1C',
              border: '1px solid #2E2E2E',
              borderRadius: '14px',
              padding: '12px 14px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: '6px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
              <span style={{ fontSize: '11px', fontWeight: 500, color: '#888888' }}>{item.label}</span>
              <span
                style={{
                  width: '7px',
                  height: '7px',
                  borderRadius: '50%',
                  background: item.color,
                  flexShrink: 0,
                }}
              />
            </div>
            <span style={{ fontSize: '22px', fontWeight: 700, color: '#FFFFFF', lineHeight: 1.1 }}>
              {item.val}
            </span>
          </div>
        ))}
      </div>

      {/* Tabular Conversion Chart */}
      <div style={{ overflowX: 'auto', borderRadius: '12px', border: '1px solid #333333', background: '#1C1C1C' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px' }}>
          <thead>
            <tr style={{ borderBottom: '1px solid #2E2E2E', color: '#737373', textAlign: 'left', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              <th style={{ padding: '10px 14px', fontWeight: 600, width: '210px' }}>Stage</th>
              <th style={{ padding: '10px 14px', fontWeight: 600 }}>Conversion & Breakdown</th>
              <th style={{ padding: '10px 14px', fontWeight: 600, textAlign: 'right', width: '180px' }}>Result</th>
            </tr>
          </thead>
          <tbody>
            {calc.steps.map((step, i) => (
              <tr key={step.label} style={{ borderBottom: '1px solid #262626' }}>
                <td style={{ padding: '11px 14px', color: '#E5E5E5', fontWeight: 500, whiteSpace: 'nowrap' }}>
                  <span style={{ color: '#737373', marginRight: '8px' }}>{i + 1}.</span>
                  {step.label}
                </td>
                <td style={{ padding: '11px 14px' }}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px' }}>
                    {step.tokens.map((tok, ti) => (
                      <React.Fragment key={`${step.label}-${ti}`}>
                        {ti > 0 && <span style={{ color: '#525252', fontSize: '11px' }}>{ti === 1 && (step.label === 'Lates' || step.label === 'Half Days') ? '→' : '+'}</span>}
                        <span
                          style={{
                            background: '#262626',
                            color: '#D4D4D4',
                            padding: '3px 9px',
                            borderRadius: '6px',
                            fontSize: '11.5px',
                            fontWeight: 500,
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {tok}
                        </span>
                      </React.Fragment>
                    ))}
                  </div>
                </td>
                <td
                  style={{
                    padding: '11px 14px',
                    color: step.tone === 'danger' ? '#F87171' : step.tone === 'success' ? '#4ADE80' : '#FFFFFF',
                    fontWeight: 600,
                    textAlign: 'right',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {step.result}
                </td>
              </tr>
            ))}
            <tr style={{ borderBottom: '1px solid #2E2E2E' }}>
              <td style={{ padding: '11px 14px', color: '#E5E5E5', fontWeight: 500, whiteSpace: 'nowrap' }}>
                <span style={{ color: '#737373', marginRight: '8px' }}>+</span>
                Present
              </td>
              <td style={{ padding: '11px 14px' }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                  {calc.presentBreakdown.map((p) => (
                    <span
                      key={p.label}
                      style={{
                        background: '#262626',
                        color: '#A3A3A3',
                        padding: '3px 9px',
                        borderRadius: '6px',
                        fontSize: '11.5px',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {p.label}: <span style={{ color: '#D4D4D4', fontWeight: 400 }}>{p.val}</span>
                    </span>
                  ))}
                </div>
              </td>
              <td style={{ padding: '11px 14px', color: '#4ADE80', fontWeight: 600, textAlign: 'right', whiteSpace: 'nowrap' }}>
                {fmtDays(calc.payableDays)} / {totalDaysInMonth}d
              </td>
            </tr>
          </tbody>
          <tfoot>
            <tr style={{ background: '#222222' }}>
              <td style={{ padding: '13px 14px', color: '#FFFFFF', fontWeight: 600 }}>
                Base: {formatINR(baseSalary)}
              </td>
              <td style={{ padding: '13px 14px', color: '#A3A3A3' }}>
                Deduction:{' '}
                <strong style={{ color: '#F87171' }}>−{formatINR(calc.attendanceDeduction)}</strong>{' '}
                <span style={{ color: '#737373' }}>({fmtDays(calc.finalCutDays)}d × {formatINR(calc.perDay)})</span>
                {extraPay !== 0 && (
                  <span>
                    {' '}· Extra: <strong style={{ color: '#FFFFFF' }}>{extraPay > 0 ? '+' : ''}{formatINR(extraPay)}</strong>
                  </span>
                )}
              </td>
              <td style={{ padding: '13px 14px', color: '#4ADE80', fontSize: '17px', fontWeight: 700, textAlign: 'right', whiteSpace: 'nowrap' }}>
                {formatINR(calc.netSalary)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
      {/* Separate Salary Calculator Modal */}
      <HRModal open={calcOpen} maxWidth="920px" title="Salary Calculator" onClose={() => setCalcOpen(false)}>
        {/* Template Selectors */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '10px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <span style={{ fontSize: '11px', color: '#888' }}>Rule Template</span>
            <CustomSelect
              value={selRuleId}
              options={ruleTemplates.map((r) => ({ value: r.id, label: r.name }))}
              onChange={setSelRuleId}
            />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <span style={{ fontSize: '11px', color: '#888' }}>Timing Template</span>
            <CustomSelect
              value={selTimingId}
              options={timingTemplates.map((t) => ({ value: t.id, label: t.name }))}
              onChange={setSelTimingId}
            />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <span style={{ fontSize: '11px', color: '#888' }}>Holiday Template</span>
            <CustomSelect
              value={selHolidayId}
              options={holidayTemplates.map((h) => ({ value: h.id, label: h.name }))}
              onChange={handleHolidayChange}
            />
          </div>
        </div>

        {/* 2-Column Simulator: Left Inputs | Right Tabular Chart */}
        <div style={{ display: 'grid', gridTemplateColumns: '240px 1fr', gap: '16px', alignItems: 'start' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
            {/* Salary full width */}
            {(() => {
              const adjust = (delta: number) => setMSalary(String(Math.max(0, (Number(mSalary) || 0) + delta)));
              return (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', gridColumn: '1 / -1' }}>
                  <span style={{ fontSize: '11px', color: '#888' }}>Salary</span>
                  <div style={{ display: 'flex', alignItems: 'center', height: '36px', background: '#1E1E1E', border: '1px solid rgba(255, 255, 255, 0.1)', borderRadius: '10px', overflow: 'hidden' }}>
                    <button type="button" onClick={() => adjust(-500)} style={{ width: '28px', height: '100%', background: 'transparent', border: 'none', color: '#888888', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}>
                      <ChevronLeft size={14} />
                    </button>
                    <input
                      type="text"
                      inputMode="decimal"
                      style={{ width: '100%', minWidth: 0, height: '100%', padding: '0 4px', background: 'transparent', border: 'none', color: '#FFFFFF', fontSize: '13px', fontWeight: 500, textAlign: 'center', outline: 'none' }}
                      value={mSalary}
                      onChange={(e) => setMSalary(e.target.value.replace(/[^0-9.]/g, ''))}
                    />
                    <button type="button" onClick={() => adjust(500)} style={{ width: '28px', height: '100%', background: 'transparent', border: 'none', color: '#888888', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}>
                      <ChevronRight size={14} />
                    </button>
                  </div>
                </div>
              );
            })()}

            {/* Month Days (28 / 29 / 30 / 31 only) */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
              <span style={{ fontSize: '11px', color: '#888' }}>Days</span>
              <CustomSelect
                value={['28', '29', '30', '31'].includes(mDays) ? mDays : '30'}
                options={[
                  { value: '28', label: '28 Days' },
                  { value: '29', label: '29 Days' },
                  { value: '30', label: '30 Days' },
                  { value: '31', label: '31 Days' },
                ]}
                onChange={setMDays}
              />
            </div>

            {[
              { label: 'On Time', val: mOnTime, set: setMOnTime },
              { label: 'Lates', val: mLate, set: setMLate },
              { label: 'Half Day', val: mHalfDay, set: setMHalfDay },
              { label: 'Quarter', val: mQuarter, set: setMQuarter },
              { label: 'Absent', val: mAbsent, set: setMAbsent },
              { label: 'Week Off', val: mWeekOff, set: setMWeekOff },
              { label: 'Paid Leave', val: mPaidLeave, set: setMPaidLeave },
            ].map((f) => {
              const adjust = (delta: number) => {
                const next = Math.max(0, (Number(f.val) || 0) + delta);
                f.set(String(next));
              };
              return (
                <div key={f.label} style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                  <span style={{ fontSize: '11px', color: '#888' }}>{f.label}</span>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      height: '36px',
                      background: '#1E1E1E',
                      border: '1px solid rgba(255, 255, 255, 0.1)',
                      borderRadius: '10px',
                      overflow: 'hidden',
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => adjust(-1)}
                      aria-label={`Decrease ${f.label}`}
                      style={{
                        width: '28px',
                        height: '100%',
                        background: 'transparent',
                        border: 'none',
                        color: '#888888',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                        flexShrink: 0,
                      }}
                    >
                      <ChevronLeft size={14} />
                    </button>
                    <input
                      type="text"
                      inputMode="decimal"
                      style={{
                        width: '100%',
                        minWidth: 0,
                        height: '100%',
                        padding: '0 4px',
                        background: 'transparent',
                        border: 'none',
                        color: '#FFFFFF',
                        fontSize: '13px',
                        fontWeight: 500,
                        textAlign: 'center',
                        outline: 'none',
                      }}
                      value={f.val}
                      onChange={(e) => f.set(e.target.value.replace(/[^0-9.]/g, ''))}
                    />
                    <button
                      type="button"
                      onClick={() => adjust(1)}
                      aria-label={`Increase ${f.label}`}
                      style={{
                        width: '28px',
                        height: '100%',
                        background: 'transparent',
                        border: 'none',
                        color: '#888888',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                        flexShrink: 0,
                      }}
                    >
                      <ChevronRight size={14} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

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
                {modalCalc.steps.map((s, idx) => (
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
                      {modalCalc.presentBreakdown.map((p) => (
                        <span key={p.label} style={{ background: '#262626', color: '#A3A3A3', padding: '2px 7px', borderRadius: '6px', fontSize: '11px', whiteSpace: 'nowrap' }}>
                          {p.label}: <span style={{ color: '#D4D4D4', fontWeight: 400 }}>{p.val}</span>
                        </span>
                      ))}
                    </div>
                  </td>
                  <td style={{ padding: '8px 10px', color: '#4ADE80', fontWeight: 600, textAlign: 'right', whiteSpace: 'nowrap' }}>
                    {modalCalc.payableDays}/{mDays}d
                  </td>
                </tr>
              </tbody>
              <tfoot>
                <tr style={{ background: '#212121' }}>
                  <td style={{ padding: '10px', color: '#A3A3A3', fontWeight: 600, whiteSpace: 'nowrap' }}>
                    Cut: <span style={{ color: '#F87171' }}>−{formatINR(modalCalc.attendanceDeduction)}</span>
                  </td>
                  <td style={{ padding: '10px', color: '#737373' }}>
                    {modalCalc.payableDays}d × {formatINR(modalCalc.perDay)}
                  </td>
                  <td style={{ padding: '10px', color: '#4ADE80', fontSize: '16px', fontWeight: 700, textAlign: 'right', whiteSpace: 'nowrap' }}>
                    {formatINR(modalCalc.netSalary)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
        {daysOverflow && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '10px 14px',
              borderRadius: '10px',
              background: 'rgba(248, 113, 113, 0.12)',
              border: '1px solid rgba(248, 113, 113, 0.35)',
              color: '#F87171',
              fontSize: '12px',
              fontWeight: 500,
            }}
          >
            <AlertTriangle size={15} style={{ flexShrink: 0 }} />
            <span>
              Total entered days ({enteredDayTotal}) exceeds month days ({monthDaysNum}) by {enteredDayTotal - monthDaysNum} day{enteredDayTotal - monthDaysNum > 1 ? 's' : ''}.
            </span>
          </div>
        )}
      </HRModal>
    </div>
  );
}
