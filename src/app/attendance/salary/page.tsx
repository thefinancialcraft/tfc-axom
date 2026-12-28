'use client';

import React, { useEffect, useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import MeteorShower from '@/components/MeteorShower';
import { supabase } from '@/lib/supabase';
import {
  ChevronLeft,
  ChevronRight,
  Printer,
  TrendingUp,
  TrendingDown,
  Gift,
  Building2,
  Copy,
  Check,
  QrCode,
  X,
  Upload,
  Pencil,
} from 'lucide-react';
import { HRModal } from '@/components/hr-attendance/types';
import SalaryCalculationChart, { CalcRuleItem } from '@/components/hr-attendance/SalaryCalculationChart';

interface SalaryRow {
  id: string;
  user_id: string;
  month: string;
  year: number;
  salary: number;
  set_on_date: string;
  change_type: string;
  reason: string | null;
}

interface AdjustmentRow {
  id: string;
  month: string;
  year: number;
  amount: number;
  adjustment_type: string;
  reason: string;
  added_by: string | null;
  created_at: string;
}

interface PayoutRow {
  id: string;
  month: string;
  year: number;
  base_salary: number;
  working_days: number;
  total_days: number;
  extra_pay: number;
  deductions: number;
  net_payout: number;
  payment_status: string;
  paid_on: string | null;
  transaction_ref: string | null;
}

interface OrgSettings {
  org_name: string;
  org_logo_url: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  pincode: string | null;
  email: string | null;
  phone: string | null;
  gstin: string | null;
  pan: string | null;
  footer_note: string | null;
}

interface UserProfileInfo {
  user_name: string | null;
  employee_id: string | null;
  designation: string | null;
  department: string | null;
  in_hand_salary: number | null;
  bank_name: string | null;
  account_holder_name: string | null;
  account_number: string | null;
  ifsc_code: string | null;
  branch_city: string | null;
  branch_state: string | null;
  branch_pincode: string | null;
  upi_id: string | null;
  upi_qr_url: string | null;
  pan_card_no: string | null;
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function formatDate(dateStr: string | null): string {
  if (!dateStr) return '--';
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return `${String(d.getDate()).padStart(2, '0')} ${SHORT_MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

function formatINR(val: number): string {
  return `₹${Math.round(val).toLocaleString('en-IN')}`;
}

export default function SalaryPage() {
  const now = new Date();
  const [selectedYear, setSelectedYear] = useState(now.getFullYear());
  const [selectedMonthIdx, setSelectedMonthIdx] = useState(now.getMonth());
  const [loading, setLoading] = useState(true);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [uploadingQr, setUploadingQr] = useState(false);
  const qrInputRef = React.useRef<HTMLInputElement | null>(null);
  const [bankModalOpen, setBankModalOpen] = useState(false);
  const [bankEditMode, setBankEditMode] = useState(false);
  const [bankForm, setBankForm] = useState({
    account_holder_name: '',
    bank_name: '',
    account_number: '',
    ifsc_code: '',
    branch_city: '',
    branch_state: '',
    branch_pincode: '',
    upi_id: '',
  });

  const [profile, setProfile] = useState<UserProfileInfo | null>(null);
  const [org, setOrg] = useState<OrgSettings | null>(null);
  const [revisions, setRevisions] = useState<SalaryRow[]>([]);
  const [adjustments, setAdjustments] = useState<AdjustmentRow[]>([]);
  const [payouts, setPayouts] = useState<PayoutRow[]>([]);
  const [workingDaysSummary, setWorkingDaysSummary] = useState<number | null>(null);
  const [ruleTemplateName, setRuleTemplateName] = useState('Default Rules');
  const [ruleItems, setRuleItems] = useState<CalcRuleItem[]>([]);
  const [calcBreakdown, setCalcBreakdown] = useState({
    onTime: 0,
    late: 0,
    halfDay: 0,
    quarter: 0,
    absent: 0,
    weekOff: 0,
    paidLeave: 0,
    lateToHalfDay: 0,
    halfDayToAbsent: 0,
    penaltyDays: 0,
  });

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

    async function fetchSalaryData() {
      setLoading(true);
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();

        if (!user) {
          if (active) setLoading(false);
          return;
        }

        const monthName = MONTH_NAMES[selectedMonthIdx];
        const shortName = SHORT_MONTHS[selectedMonthIdx];
        const numStr = String(selectedMonthIdx + 1);
        const padStr = numStr.padStart(2, '0');
        const monthVariants = [monthName, shortName, numStr, padStr];

        const totalDays = new Date(selectedYear, selectedMonthIdx + 1, 0).getDate();
        const monthStart = `${selectedYear}-${padStr}-01`;
        const monthEnd = `${selectedYear}-${padStr}-${String(totalDays).padStart(2, '0')}`;

        const [profRes, orgRes, revRes, adjRes, payRes, sumRes, actRes, holRes, plRes, asgnRes] = await Promise.all([
          supabase
            .from('user_profiles')
            .select('user_name, employee_id, designation, department, in_hand_salary, bank_name, account_holder_name, account_number, ifsc_code, branch_city, branch_state, branch_pincode, upi_id, upi_qr_url, pan_card_no')
            .eq('user_id', user.id)
            .maybeSingle(),
          supabase
            .from('organization_settings')
            .select('*')
            .eq('is_active', true)
            .limit(1)
            .maybeSingle(),
          supabase
            .from('salaries')
            .select('id, user_id, month, year, salary, set_on_date, change_type, reason')
            .eq('user_id', user.id)
            .order('set_on_date', { ascending: true }),
          supabase
            .from('salary_adjustments')
            .select('id, month, year, amount, adjustment_type, reason, added_by, created_at')
            .eq('user_id', user.id)
            .eq('year', selectedYear)
            .in('month', monthVariants)
            .order('created_at', { ascending: false }),
          supabase
            .from('monthly_payouts')
            .select('*')
            .eq('user_id', user.id)
            .eq('year', selectedYear)
            .order('created_at', { ascending: false }),
          supabase
            .from('monthly_attendance_summary')
            .select('final_payable_days, penalty_deduction_days')
            .eq('user_id', user.id)
            .eq('year', selectedYear)
            .in('month', monthVariants)
            .maybeSingle(),
          supabase
            .from('attendance_activities')
            .select('checkin_status, final_status')
            .eq('user_id', user.id)
            .gte('date', monthStart)
            .lte('date', monthEnd),
          supabase
            .from('holiday_allowed')
            .select('id', { count: 'exact', head: true })
            .eq('user_id', user.id)
            .gte('set_on_date', monthStart)
            .lte('set_on_date', monthEnd),
          supabase
            .from('paid_leaves')
            .select('leave_allowed, leaves_pending, carry_forward')
            .eq('user_id', user.id)
            .eq('year', selectedYear)
            .in('month', monthVariants)
            .maybeSingle(),
          supabase
            .from('user_template_assignments')
            .select('rule_template_id')
            .eq('user_id', user.id)
            .order('effective_from', { ascending: false })
            .limit(1)
            .maybeSingle(),
        ]);

        if (asgnRes.data?.rule_template_id) {
          const [{ data: rTpl }, { data: rItems }] = await Promise.all([
            supabase.from('rule_templates').select('name').eq('id', asgnRes.data.rule_template_id).maybeSingle(),
            supabase
              .from('rule_template_items')
              .select('*')
              .eq('rule_template_id', asgnRes.data.rule_template_id)
              .eq('is_active', true)
              .order('priority', { ascending: true }),
          ]);
          if (active) {
            setRuleTemplateName(rTpl?.name || 'Default Rules');
            setRuleItems((rItems as CalcRuleItem[]) || []);
          }
        } else if (active) {
          setRuleTemplateName('Default Rules');
          setRuleItems([]);
        }

        if (!active) return;

        setProfile((profRes.data as UserProfileInfo) || null);
        setOrg((orgRes.data as OrgSettings) || null);
        setRevisions((revRes.data as SalaryRow[]) || []);
        setAdjustments((adjRes.data as AdjustmentRow[]) || []);
        setPayouts((payRes.data as PayoutRow[]) || []);
        setWorkingDaysSummary(
          sumRes.data?.final_payable_days != null ? Number(sumRes.data.final_payable_days) : null
        );

        let onTime = 0;
        let late = 0;
        let halfDay = 0;
        let quarter = 0;
        let absent = 0;
        for (const a of (actRes.data as Array<{ checkin_status: string | null; final_status: string | null }>) || []) {
          const s = (a.checkin_status || a.final_status || '').toLowerCase();
          if (s.includes('on time') || s.includes('ontime') || s === 'present') onTime++;
          else if (s.includes('late')) late++;
          else if (s.includes('quarter')) quarter++;
          else if (s.includes('half')) halfDay++;
          else if (s.includes('absent')) absent++;
        }

        const weekOff = holRes.count || 0;
        const plData = plRes.data as { leave_allowed?: number; leaves_pending?: number; carry_forward?: number } | null;
        const plPool = Number(plData?.leave_allowed || 0) + Number(plData?.carry_forward || 0);
        const paidLeave = plData ? Math.max(0, plPool - Number(plData.leaves_pending || 0)) : 0;

        // Rule conversions: 3 lates -> 1 half day, 2 half days -> 1 absent
        const lateToHalfDay = Math.floor(late / 3);
        const totalHalfDays = halfDay + lateToHalfDay;
        const halfDayToAbsent = Math.floor(totalHalfDays / 2);
        const penaltyDays =
          sumRes.data?.penalty_deduction_days != null
            ? Number(sumRes.data.penalty_deduction_days)
            : Number((lateToHalfDay * 0.5).toFixed(1));

        setCalcBreakdown({
          onTime,
          late,
          halfDay,
          quarter,
          absent,
          weekOff,
          paidLeave,
          lateToHalfDay,
          halfDayToAbsent,
          penaltyDays,
        });
      } catch (err) {
        console.error('Salary fetch error:', err);
      } finally {
        if (active) setLoading(false);
      }
    }

    fetchSalaryData();
    return () => {
      active = false;
    };
  }, [selectedYear, selectedMonthIdx]);

  // Active salary effective on or before selected month end
  const selectedMonthEnd = `${selectedYear}-${String(selectedMonthIdx + 1).padStart(2, '0')}-${String(
    totalDaysInMonth
  ).padStart(2, '0')}`;

  const activeRevision = useMemo(() => {
    const eligible = revisions.filter((r) => !r.set_on_date || r.set_on_date <= selectedMonthEnd);
    if (eligible.length > 0) return eligible[eligible.length - 1];
    return revisions.length > 0 ? revisions[revisions.length - 1] : null;
  }, [revisions, selectedMonthEnd]);

  const currentMonthPayout = useMemo(() => {
    const full = MONTH_NAMES[selectedMonthIdx].toLowerCase();
    const short = SHORT_MONTHS[selectedMonthIdx].toLowerCase();
    const num = String(selectedMonthIdx + 1);
    const pad = num.padStart(2, '0');
    return (
      payouts.find((p) => {
        const m = (p.month || '').toLowerCase();
        return m === full || m === short || m === num || m === pad;
      }) || null
    );
  }, [payouts, selectedMonthIdx]);

  const calc = useMemo(() => {
    const baseSalary = currentMonthPayout
      ? Number(currentMonthPayout.base_salary)
      : activeRevision
      ? Number(activeRevision.salary)
      : Number(profile?.in_hand_salary || 0);

    const extraPay = currentMonthPayout
      ? Number(currentMonthPayout.extra_pay)
      : adjustments.reduce((acc, a) => acc + Number(a.amount || 0), 0);

    const payableDays = currentMonthPayout
      ? Number(currentMonthPayout.working_days)
      : workingDaysSummary ?? totalDaysInMonth;

    const perDay = totalDaysInMonth > 0 ? baseSalary / totalDaysInMonth : 0;
    const earnedBase = Math.round(perDay * payableDays);

    const deductions = currentMonthPayout
      ? Number(currentMonthPayout.deductions)
      : Math.max(0, Math.round(baseSalary - earnedBase));

    const netPayout = currentMonthPayout
      ? Number(currentMonthPayout.net_payout)
      : Math.max(0, earnedBase + extraPay);

    const paidPct = baseSalary > 0 ? Math.min(100, Math.round((netPayout / (baseSalary + extraPay || 1)) * 100)) : 0;

    // Latest revision % delta
    let revDeltaPct = 0;
    if (revisions.length >= 2) {
      const prev = Number(revisions[revisions.length - 2].salary || 0);
      const curr = Number(revisions[revisions.length - 1].salary || 0);
      if (prev > 0) revDeltaPct = Math.round(((curr - prev) / prev) * 100);
    }

    return {
      baseSalary,
      extraPay,
      deductions,
      netPayout,
      payableDays,
      perDay: Math.round(perDay),
      paidPct,
      revDeltaPct,
      setOnDate: activeRevision?.set_on_date || null,
    };
  }, [currentMonthPayout, activeRevision, profile, adjustments, workingDaysSummary, totalDaysInMonth, revisions]);

  // Growth Graph points from revisions
  const graphPoints = useMemo(() => {
    const source =
      revisions.length > 0
        ? revisions.map((r) => ({
            label: `${SHORT_MONTHS[new Date(`${r.set_on_date}T00:00:00`).getMonth()] || r.month.slice(0, 3)} ${String(r.year).slice(-2)}`,
            value: Number(r.salary || 0),
            type: r.change_type,
          }))
        : [
            { label: `${SHORT_MONTHS[selectedMonthIdx]} ${String(selectedYear).slice(-2)}`, value: calc.baseSalary, type: 'Initial' },
          ];

    const maxVal = Math.max(1, ...source.map((s) => s.value));
    const minVal = Math.min(...source.map((s) => s.value)) * 0.8;
    const span = Math.max(1, maxVal - minVal);

    const w = 480;
    const h = 195;
    const pL = 44;
    const pR = 20;
    const pT = 26;
    const pB = 22;
    const plotW = w - pL - pR;
    const plotH = h - pT - pB;

    const pts = source.map((s, i) => {
      const x = source.length === 1 ? pL + plotW / 2 : pL + (i * plotW) / (source.length - 1);
      const y = pT + plotH - ((s.value - minVal) / span) * plotH;
      return { x, y, ...s };
    });

    let line = '';
    if (pts.length === 1) {
      line = `M ${pL} ${pts[0].y.toFixed(1)} L ${(w - pR).toFixed(1)} ${pts[0].y.toFixed(1)}`;
    } else {
      line = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
      for (let i = 0; i < pts.length - 1; i++) {
        const p0 = pts[i];
        const p1 = pts[i + 1];
        const cpX = ((p0.x + p1.x) / 2).toFixed(1);
        line += ` C ${cpX} ${p0.y.toFixed(1)}, ${cpX} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
      }
    }

    const baseY = (pT + plotH).toFixed(1);
    const area =
      pts.length === 1
        ? `${line} L ${(w - pR).toFixed(1)} ${baseY} L ${pL} ${baseY} Z`
        : `${line} L ${pts[pts.length - 1].x.toFixed(1)} ${baseY} L ${pts[0].x.toFixed(1)} ${baseY} Z`;

    return { w, h, pL, pR, pT, plotH, pts, line, area };
  }, [revisions, selectedMonthIdx, selectedYear, calc.baseSalary]);

  const kpiCards = [
    { label: 'Base Salary', sub: 'ACTIVE', value: formatINR(calc.baseSalary), color: '#4484FF', image: '/chkin.png', marginLeft: '-40px' },
    { label: 'Extra Pay', sub: 'BONUS', value: `+${formatINR(calc.extraPay)}`, color: '#FFE76B', image: '/chkout.png', marginLeft: '-40px' },
    { label: 'Deduction', sub: 'CUT', value: `-${formatINR(calc.deductions)}`, color: '#FD6579', image: '/brktime.png', flipImage: true, marginLeft: '-50px' },
    { label: 'Net Payout', sub: 'FINAL', value: formatINR(calc.netPayout), color: '#34BB88', image: '/fnlst.png', scale: 1.25, marginTop: '24px', marginLeft: '-35px' },
  ];

  const openBankModal = () => {
    setBankEditMode(false);
    setBankForm({
      account_holder_name: profile?.account_holder_name || '',
      bank_name: profile?.bank_name || '',
      account_number: profile?.account_number || '',
      ifsc_code: profile?.ifsc_code || '',
      branch_city: profile?.branch_city || '',
      branch_state: profile?.branch_state || '',
      branch_pincode: profile?.branch_pincode || '',
      upi_id: profile?.upi_id || '',
    });
    setBankModalOpen(true);
  };

  const saveBankDetails = async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    await supabase
      .from('user_profiles')
      .update({
        account_holder_name: bankForm.account_holder_name || null,
        bank_name: bankForm.bank_name || null,
        account_number: bankForm.account_number || null,
        ifsc_code: bankForm.ifsc_code || null,
        branch_city: bankForm.branch_city || null,
        branch_state: bankForm.branch_state || null,
        branch_pincode: bankForm.branch_pincode || null,
        upi_id: bankForm.upi_id || null,
      })
      .eq('user_id', user.id);

    setProfile((prev) =>
      prev
        ? {
            ...prev,
            account_holder_name: bankForm.account_holder_name || null,
            bank_name: bankForm.bank_name || null,
            account_number: bankForm.account_number || null,
            ifsc_code: bankForm.ifsc_code || null,
            branch_city: bankForm.branch_city || null,
            branch_state: bankForm.branch_state || null,
            branch_pincode: bankForm.branch_pincode || null,
            upi_id: bankForm.upi_id || null,
          }
        : prev
    );
    setBankEditMode(false);
  };

  const handleQrUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingQr(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      const ext = file.name.split('.').pop() || 'png';
      const filePath = `upi-qr/${user.id}-${Date.now()}.${ext}`;

      const { error: uploadErr } = await supabase.storage
        .from('user-uploads')
        .upload(filePath, file, { upsert: true });

      if (uploadErr) throw uploadErr;

      const { data: urlData } = supabase.storage
        .from('user-uploads')
        .getPublicUrl(filePath);

      const publicUrl = urlData.publicUrl;

      const { error: updateErr } = await supabase
        .from('user_profiles')
        .update({ upi_qr_url: publicUrl })
        .eq('user_id', user.id);

      if (updateErr) throw updateErr;

      setProfile((prev) => (prev ? { ...prev, upi_qr_url: publicUrl } : prev));
    } catch (err) {
      console.error('QR upload failed:', err);
    } finally {
      setUploadingQr(false);
      if (qrInputRef.current) qrInputRef.current.value = '';
    }
  };

  const monthPicker = (
    <div className="no-print" style={{ display: 'flex', alignItems: 'center' }}>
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

  const ringRadius = 64;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringOffset = ringCirc * (1 - calc.paidPct / 100);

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
        .sal-wrap {
          width: 100%;
          padding: 0 24px;
          display: flex;
          flex-direction: column;
          gap: 20px;
        }
        .sal-kpi-grid {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 16px;
        }
        .sal-vis-grid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 16px;
        }
        .sal-card {
          background-color: #363636;
          border: 1px solid rgba(255, 255, 255, 0.06);
          border-radius: 20px;
          padding: 18px 20px;
        }
        .sal-table-box {
          background-color: #262626;
          border-radius: 16px;
          overflow: hidden;
          border: 1px solid rgba(255, 255, 255, 0.05);
        }
        .sal-table-scroll {
          width: 100%;
          overflow-x: auto;
        }
        .sal-table {
          width: 100%;
          border-collapse: collapse;
          min-width: 680px;
          text-align: left;
        }
        .sal-table thead tr {
          background-color: rgba(255, 255, 255, 0.02);
          border-bottom: 1px solid rgba(255, 255, 255, 0.05);
        }
        .sal-table th {
          padding: 15px 16px;
          color: #888;
          font-size: 13px;
          font-weight: 500;
          white-space: nowrap;
        }
        .sal-table td {
          padding: 15px 16px;
          font-size: 14px;
          color: #A3A3A3;
          border-bottom: 1px solid rgba(255, 255, 255, 0.05);
          white-space: nowrap;
        }
        .sal-table tbody tr:last-child td {
          border-bottom: none;
        }
        @media (max-width: 960px) {
          .sal-kpi-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
          .sal-vis-grid {
            grid-template-columns: 1fr;
          }
        }
        @media print {
          body * {
            visibility: hidden;
          }
          #tfc-payslip-card, #tfc-payslip-card * {
            visibility: visible;
          }
          #tfc-payslip-card {
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
            background: #ffffff !important;
            color: #111111 !important;
            border: 1px solid #ddd !important;
            box-shadow: none !important;
          }
          .no-print {
            display: none !important;
          }
        }
      `}</style>

      <div className="no-print">
        <Header category="Attendance" title="Salary" actionButton={monthPicker} />
      </div>

      <div className="sal-wrap">
        {/* ROW 1: 4 Fox KPI Cards */}
        <section className="sal-kpi-grid no-print">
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

        {/* ROW 2: 3 Tight, Flat Dashboard Cards (Zero Unwanted Space / Nested Boxes) */}
        <section className="sal-vis-grid no-print">
          {/* Card 1: Breakdown */}
          <div
            style={{
              backgroundColor: '#262626',
              border: '1px solid rgba(255, 255, 255, 0.05)',
              borderRadius: '20px',
              padding: '18px 20px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: '14px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 style={{ fontSize: '16px', fontWeight: 600, margin: 0, color: '#FFFFFF' }}>Breakdown</h2>
              <span style={{ fontSize: '12px', fontWeight: 600, color: '#4ADE80' }}>
                {loading ? '—' : `${calc.paidPct}% Net`}
              </span>
            </div>

            {(() => {
              const total = Math.max(1, calc.baseSalary + calc.extraPay + calc.deductions);
              const basePct = Math.round((calc.baseSalary / total) * 100);
              const extraPct = Math.round((calc.extraPay / total) * 100);
              const dedPct = Math.max(0, 100 - basePct - extraPct);
              return (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div style={{ width: '100%', height: '8px', borderRadius: '999px', background: 'rgba(255,255,255,0.08)', overflow: 'hidden', display: 'flex', gap: '2px' }}>
                    <div style={{ width: `${basePct}%`, background: '#FFFFFF', borderRadius: '999px' }} />
                    {calc.extraPay > 0 && <div style={{ width: `${extraPct}%`, background: 'rgba(255,255,255,0.5)', borderRadius: '999px' }} />}
                    {calc.deductions > 0 && <div style={{ width: `${dedPct}%`, background: 'rgba(255,255,255,0.22)', borderRadius: '999px' }} />}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: '#888' }}>
                    <span>Base</span>
                    <span>Extra Pay</span>
                    <span>Deduction</span>
                  </div>
                </div>
              );
            })()}

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px', paddingTop: '4px' }}>
              <div>
                <div style={{ fontSize: '11px', color: '#888' }}>Per Day</div>
                <div style={{ fontSize: '16px', fontWeight: 600, color: '#FFFFFF', marginTop: '2px' }}>{loading ? '—' : formatINR(calc.perDay)}</div>
              </div>
              <div>
                <div style={{ fontSize: '11px', color: '#888' }}>Payable</div>
                <div style={{ fontSize: '16px', fontWeight: 600, color: '#FFFFFF', marginTop: '2px' }}>{loading ? '—' : `${calc.payableDays}/${totalDaysInMonth}`}</div>
              </div>
              <div>
                <div style={{ fontSize: '11px', color: '#888' }}>Set On</div>
                <div style={{ fontSize: '13px', fontWeight: 600, color: '#FFFFFF', marginTop: '4px' }}>{loading ? '—' : formatDate(calc.setOnDate)}</div>
              </div>
            </div>
          </div>

          {/* Card 2: Registered Bank + UPI QR */}
          <div
            style={{
              backgroundColor: '#262626',
              border: '1px solid rgba(255, 255, 255, 0.05)',
              borderRadius: '20px',
              padding: '18px 20px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: '14px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <h2 style={{ fontSize: '16px', fontWeight: 600, margin: 0, color: '#FFFFFF' }}>Registered Bank</h2>
                <button
                  type="button"
                  onClick={openBankModal}
                  title="View / Edit Bank Details"
                  style={{ background: 'transparent', border: 'none', color: '#888', cursor: 'pointer', padding: 0, display: 'inline-flex' }}
                >
                  <Pencil size={13} />
                </button>
              </div>
              <span style={{ fontSize: '11px', color: '#888' }}>{loading ? '—' : profile?.bank_name || '--'}</span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '10px' }}>
              <div>
                <div style={{ fontSize: '11px', color: '#888' }}>Holder</div>
                <div style={{ fontSize: '13px', fontWeight: 600, color: '#FFFFFF', marginTop: '2px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {loading ? '—' : profile?.account_holder_name || profile?.user_name || '--'}
                </div>
              </div>
              <div>
                <div style={{ fontSize: '11px', color: '#888' }}>Account / IFSC</div>
                <div style={{ fontSize: '13px', fontWeight: 600, color: '#FFFFFF', marginTop: '2px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {loading ? '—' : profile?.account_number ? `${profile.account_number.slice(-4)} • ${profile?.ifsc_code || '--'}` : '--'}
                </div>
              </div>
            </div>

            {/* Bottom: UPI QR + UPI ID (Clickable to open QR Modal) */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', paddingTop: '2px' }}>
              <button
                type="button"
                onClick={() => setQrModalOpen(true)}
                title="View / Update QR Code"
                style={{
                  width: '54px',
                  height: '54px',
                  borderRadius: '10px',
                  background: '#FFFFFF',
                  padding: '4px',
                  border: 'none',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                  cursor: 'pointer',
                  overflow: 'hidden',
                }}
              >
                {profile?.upi_qr_url ? (
                  <img
                    src={profile.upi_qr_url}
                    alt="UPI QR"
                    style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '6px' }}
                  />
                ) : (
                  <QrCode size={34} color="#111111" />
                )}
              </button>

              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: '11px', color: '#888' }}>UPI ID</div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '2px' }}>
                  <span style={{ fontSize: '13px', fontWeight: 600, color: '#FFFFFF', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {loading ? '—' : profile?.upi_id || 'Not Set'}
                  </span>
                  {profile?.upi_id && (
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(profile.upi_id || '');
                        setCopiedUpi(true);
                        setTimeout(() => setCopiedUpi(false), 1800);
                      }}
                      aria-label="Copy UPI ID"
                      style={{
                        background: 'transparent',
                        border: 'none',
                        color: '#A3A3A3',
                        padding: '2px',
                        cursor: 'pointer',
                        display: 'inline-flex',
                      }}
                    >
                      {copiedUpi ? <Check size={14} color="#4ADE80" /> : <Copy size={14} />}
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Card 3: Payout Status */}
          <div
            style={{
              backgroundColor: '#262626',
              border: '1px solid rgba(255, 255, 255, 0.05)',
              borderRadius: '20px',
              padding: '18px 20px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: '14px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 style={{ fontSize: '16px', fontWeight: 600, margin: 0, color: '#FFFFFF' }}>Payout Status</h2>
              <span
                style={{
                  fontSize: '12px',
                  fontWeight: 600,
                  color: currentMonthPayout?.payment_status === 'Paid' ? '#4ADE80' : '#FFFFFF',
                }}
              >
                {currentMonthPayout?.payment_status || 'Pending'}
              </span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '12px' }}>
              <div>
                <div style={{ fontSize: '11px', color: '#888' }}>Paid On</div>
                <div style={{ fontSize: '14px', fontWeight: 600, color: '#FFFFFF', marginTop: '2px' }}>
                  {loading ? '—' : formatDate(currentMonthPayout?.paid_on || null)}
                </div>
              </div>
              <div>
                <div style={{ fontSize: '11px', color: '#888' }}>Ref ID</div>
                <div style={{ fontSize: '14px', fontWeight: 600, color: '#A3A3A3', marginTop: '2px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {loading ? '—' : currentMonthPayout?.transaction_ref || '--'}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', paddingTop: '4px' }}>
              <span style={{ fontSize: '12px', color: '#888' }}>Net Payable</span>
              <span style={{ fontSize: '22px', fontWeight: 700, color: '#4ADE80' }}>
                {loading ? '—' : formatINR(calc.netPayout)}
              </span>
            </div>
          </div>
        </section>

        {/* ROW 2.5: Calculation Chart (Template-Driven) */}
        <div className="no-print">
          <SalaryCalculationChart
            templateName={ruleTemplateName}
            rules={ruleItems}
            baseSalary={calc.baseSalary}
            totalDaysInMonth={totalDaysInMonth}
            counts={{
              onTime: calcBreakdown.onTime,
              late: calcBreakdown.late,
              halfDay: calcBreakdown.halfDay,
              quarter: calcBreakdown.quarter,
              absent: calcBreakdown.absent,
              weekOff: calcBreakdown.weekOff,
            }}
            paidLeaveUsed={calcBreakdown.paidLeave}
            extraPay={calc.extraPay}
          />
        </div>

        {/* Printable Pay Slip (Minimal Dashboard Style) */}
        <section style={{ marginTop: '6px' }}>
          <div className="no-print" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
            <h2 style={{ color: 'var(--text-color)', fontSize: '20px', fontWeight: 600, margin: 0 }}>
              Pay Slip
            </h2>
            <button
              onClick={() => window.print()}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                background: 'var(--text-color)',
                color: '#000000',
                border: 'none',
                padding: '7px 16px',
                borderRadius: '20px',
                fontSize: '13px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              <Printer size={14} />
              Print Slip
            </button>
          </div>

          <div
            id="tfc-payslip-card"
            style={{
              backgroundColor: '#262626',
              border: '1px solid rgba(255, 255, 255, 0.05)',
              borderRadius: '24px',
              padding: '26px',
              display: 'flex',
              flexDirection: 'column',
              gap: '20px',
            }}
          >
            {/* Org Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '16px', borderBottom: '1px solid rgba(255,255,255,0.06)', paddingBottom: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                {org?.org_logo_url ? (
                  <img src={org.org_logo_url} alt="Org Logo" style={{ width: '42px', height: '42px', objectFit: 'contain', borderRadius: '10px' }} />
                ) : (
                  <div style={{ width: '42px', height: '42px', borderRadius: '12px', background: 'rgba(255,255,255,0.06)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Building2 size={20} />
                  </div>
                )}
                <div>
                  <div style={{ fontSize: '17px', fontWeight: 600, color: '#FFFFFF' }}>
                    {org?.org_name || 'The Financial Craft (TFC Axom)'}
                  </div>
                  <div style={{ fontSize: '12px', color: '#888', marginTop: '2px' }}>
                    {[org?.address, org?.city, org?.state, org?.pincode].filter(Boolean).join(', ') || org?.email || 'hr@tfcaxom.com'}
                  </div>
                </div>
              </div>

              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: '14px', fontWeight: 600, color: '#FFFFFF' }}>
                  {MONTH_NAMES[selectedMonthIdx]} {selectedYear}
                </div>
                {org?.gstin && (
                  <div style={{ fontSize: '11px', color: '#888', marginTop: '2px' }}>
                    GSTIN: {org.gstin}
                  </div>
                )}
              </div>
            </div>

            {/* Employee Info Grid */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '14px' }}>
              {[
                { label: 'Employee', value: profile?.user_name || '--' },
                { label: 'Employee ID', value: profile?.employee_id || '--' },
                { label: 'Designation', value: profile?.designation || '--' },
                { label: 'Department', value: profile?.department || '--' },
                { label: 'Bank', value: profile?.bank_name || '--' },
                { label: 'Payable Days', value: `${calc.payableDays} / ${totalDaysInMonth}` },
              ].map((item) => (
                <div key={item.label}>
                  <div style={{ fontSize: '11px', color: '#888', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                    {item.label}
                  </div>
                  <div style={{ fontSize: '14px', fontWeight: 500, color: '#FFFFFF', marginTop: '3px' }}>
                    {item.value}
                  </div>
                </div>
              ))}
            </div>

            {/* Earnings & Deductions Summary */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px', borderTop: '1px solid rgba(255,255,255,0.06)', paddingTop: '16px' }}>
              <div style={{ background: 'rgba(255,255,255,0.03)', borderRadius: '14px', padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px' }}>
                  <span style={{ color: '#888' }}>Base Salary</span>
                  <span style={{ fontWeight: 600, color: '#FFFFFF' }}>{formatINR(calc.baseSalary)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px' }}>
                  <span style={{ color: '#888' }}>Extra Pay</span>
                  <span style={{ fontWeight: 600, color: '#FFFFFF' }}>+{formatINR(calc.extraPay)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px' }}>
                  <span style={{ color: '#888' }}>Deductions</span>
                  <span style={{ fontWeight: 600, color: '#A3A3A3' }}>-{formatINR(calc.deductions)}</span>
                </div>
              </div>

              <div
                style={{
                  background: '#363636',
                  border: '1px solid rgba(255, 255, 255, 0.08)',
                  borderRadius: '14px',
                  padding: '16px 20px',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'center',
                  alignItems: 'flex-end',
                }}
              >
                <span style={{ fontSize: '11px', fontWeight: 500, color: '#888', textTransform: 'uppercase', letterSpacing: '0.6px' }}>
                  Net Payable
                </span>
                <span style={{ fontSize: '30px', fontWeight: 700, color: '#4ADE80', lineHeight: 1.2, marginTop: '4px' }}>
                  {formatINR(calc.netPayout)}
                </span>
              </div>
            </div>

            {/* Footer Note */}
            <div style={{ fontSize: '11px', color: '#666', textAlign: 'center', borderTop: '1px solid rgba(255,255,255,0.05)', paddingTop: '12px' }}>
              {org?.footer_note || 'Computer generated payslip.'}
            </div>
          </div>
        </section>

        {/* ROW 3: Extra Pay / Adjustments Table */}
        <section className="no-print" style={{ marginTop: '6px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
            <h2 style={{ color: 'var(--text-color)', fontSize: '20px', fontWeight: 600, margin: 0 }}>
              Extra Pay
            </h2>
            <span style={{ fontSize: '13px', fontWeight: 500, color: '#A3A3A3', background: 'rgba(255,255,255,0.06)', padding: '4px 12px', borderRadius: '999px' }}>
              +{formatINR(calc.extraPay)}
            </span>
          </div>

          <div className="sal-table-box">
            <div className="sal-table-scroll">
              <table className="sal-table">
                <thead>
                  <tr>
                    <th>Type</th>
                    <th>Amount</th>
                    <th>Reason</th>
                    <th>Added By</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr><td colSpan={4} style={{ textAlign: 'center', padding: '28px', color: '#888' }}>Loading...</td></tr>
                  ) : adjustments.length === 0 ? (
                    <tr><td colSpan={4} style={{ textAlign: 'center', padding: '28px', color: '#888' }}>No Extra Pay</td></tr>
                  ) : (
                    adjustments.map((a) => (
                      <tr key={a.id}>
                        <td style={{ color: 'var(--text-color)', fontWeight: 500 }}>{a.adjustment_type}</td>
                        <td style={{ color: '#4ADE80', fontWeight: 600 }}>+{formatINR(Number(a.amount || 0))}</td>
                        <td>{a.reason}</td>
                        <td>{a.added_by || 'Admin'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* ROW 4: Revision History Table */}
        <section className="no-print" style={{ marginTop: '6px' }}>
          <h2 style={{ color: 'var(--text-color)', fontSize: '20px', fontWeight: 600, margin: '0 0 14px 0' }}>
            Revision History
          </h2>
          <div className="sal-table-box">
            <div className="sal-table-scroll">
              <table className="sal-table">
                <thead>
                  <tr>
                    <th>Set On</th>
                    <th>Salary</th>
                    <th>Change</th>
                    <th>Type</th>
                    <th>Reason</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr><td colSpan={5} style={{ textAlign: 'center', padding: '28px', color: '#888' }}>Loading...</td></tr>
                  ) : revisions.length === 0 ? (
                    <tr><td colSpan={5} style={{ textAlign: 'center', padding: '28px', color: '#888' }}>No Revisions</td></tr>
                  ) : (
                    [...revisions].reverse().map((r, idx, arr) => {
                      const prev = arr[idx + 1] ? Number(arr[idx + 1].salary) : null;
                      const diff = prev != null ? Number(r.salary) - prev : 0;
                      return (
                        <tr key={r.id}>
                          <td style={{ color: 'var(--text-color)', fontWeight: 500 }}>{formatDate(r.set_on_date)}</td>
                          <td style={{ color: '#FFFFFF', fontWeight: 600 }}>{formatINR(Number(r.salary))}</td>
                          <td style={{ color: diff > 0 ? '#4ADE80' : diff < 0 ? '#EF4444' : '#888', fontWeight: 500 }}>
                            {prev == null ? '--' : diff >= 0 ? `+${formatINR(diff)}` : `-${formatINR(Math.abs(diff))}`}
                          </td>
                          <td style={{ color: '#FFFFFF' }}>{r.change_type}</td>
                          <td>{r.reason || '--'}</td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* ROW 5: Per-Month Payouts Table */}
        <section className="no-print" style={{ marginTop: '6px' }}>
          <h2 style={{ color: 'var(--text-color)', fontSize: '20px', fontWeight: 600, margin: '0 0 14px 0' }}>
            Monthly Payouts — {selectedYear}
          </h2>
          <div className="sal-table-box">
            <div className="sal-table-scroll">
              <table className="sal-table">
                <thead>
                  <tr>
                    <th>Month</th>
                    <th>Working Days</th>
                    <th>Base</th>
                    <th>Extra Pay</th>
                    <th>Deduction</th>
                    <th>Net Payout</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr><td colSpan={7} style={{ textAlign: 'center', padding: '28px', color: '#888' }}>Loading...</td></tr>
                  ) : payouts.length === 0 ? (
                    <tr><td colSpan={7} style={{ textAlign: 'center', padding: '28px', color: '#888' }}>No Payouts</td></tr>
                  ) : (
                    payouts.map((p) => (
                      <tr key={p.id}>
                        <td style={{ color: 'var(--text-color)', fontWeight: 500 }}>{p.month} {p.year}</td>
                        <td>{p.working_days} / {p.total_days}</td>
                        <td>{formatINR(Number(p.base_salary))}</td>
                        <td>+{formatINR(Number(p.extra_pay))}</td>
                        <td>-{formatINR(Number(p.deductions))}</td>
                        <td style={{ color: '#FFFFFF', fontWeight: 600 }}>{formatINR(Number(p.net_payout))}</td>
                        <td style={{ color: p.payment_status === 'Paid' ? '#4ADE80' : '#A3A3A3', fontWeight: 500 }}>
                          {p.payment_status}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>

      </div>

      {/* Bank Details 2-Column Modal (Same as Portfolio) */}
      <HRModal open={bankModalOpen} maxWidth="640px" title="Bank Details" onClose={() => setBankModalOpen(false)}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '200px 1fr', gap: '20px', alignItems: 'start' }}>
            {/* Left: QR Code + UPI ID + Copy */}
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px' }}>
              <div
                style={{
                  width: '180px',
                  height: '180px',
                  borderRadius: '16px',
                  background: '#FFFFFF',
                  padding: '10px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  overflow: 'hidden',
                }}
              >
                {profile?.upi_qr_url ? (
                  <img src={profile.upi_qr_url} alt="UPI QR" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', color: '#555' }}>
                    <QrCode size={68} color="#111111" />
                    <span style={{ fontSize: '11px', fontWeight: 500 }}>No QR</span>
                  </div>
                )}
              </div>

              <div style={{ width: '100%' }}>
                <label style={{ display: 'block', fontSize: '11px', color: '#888', marginBottom: '4px' }}>UPI ID</label>
                {bankEditMode ? (
                  <input
                    value={bankForm.upi_id}
                    onChange={(e) => setBankForm((p) => ({ ...p, upi_id: e.target.value }))}
                    placeholder="user@upi"
                    style={{ width: '100%', background: '#1E1E1E', border: '1px solid rgba(255,255,255,0.12)', color: '#FFFFFF', borderRadius: '10px', padding: '8px 10px', fontSize: '13px', outline: 'none' }}
                  />
                ) : (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', padding: '6px 0' }}>
                    <span style={{ fontSize: '13px', fontWeight: 600, color: '#FFFFFF', wordBreak: 'break-all' }}>
                      {bankForm.upi_id || '--'}
                    </span>
                    {bankForm.upi_id && (
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(bankForm.upi_id);
                          setCopiedUpi(true);
                          setTimeout(() => setCopiedUpi(false), 1800);
                        }}
                        title="Copy UPI ID"
                        style={{ background: 'rgba(255,255,255,0.08)', border: 'none', color: '#FFFFFF', width: '26px', height: '26px', borderRadius: '8px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}
                      >
                        {copiedUpi ? <Check size={13} color="#4ADE80" /> : <Copy size={13} />}
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Right: All user_profiles Banking Fields */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              <div style={{ gridColumn: '1 / -1' }}>
                <label style={{ display: 'block', fontSize: '11px', color: '#888', marginBottom: '4px' }}>Account Holder</label>
                {bankEditMode ? (
                  <input value={bankForm.account_holder_name} onChange={(e) => setBankForm((p) => ({ ...p, account_holder_name: e.target.value }))} placeholder="Holder Name" style={{ width: '100%', background: '#1E1E1E', border: '1px solid rgba(255,255,255,0.12)', color: '#FFFFFF', borderRadius: '10px', padding: '8px 10px', fontSize: '13px', outline: 'none' }} />
                ) : (
                  <div style={{ fontSize: '14px', fontWeight: 600, color: '#FFFFFF' }}>{bankForm.account_holder_name || '--'}</div>
                )}
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '11px', color: '#888', marginBottom: '4px' }}>Bank Name</label>
                {bankEditMode ? (
                  <input value={bankForm.bank_name} onChange={(e) => setBankForm((p) => ({ ...p, bank_name: e.target.value }))} placeholder="Bank Name" style={{ width: '100%', background: '#1E1E1E', border: '1px solid rgba(255,255,255,0.12)', color: '#FFFFFF', borderRadius: '10px', padding: '8px 10px', fontSize: '13px', outline: 'none' }} />
                ) : (
                  <div style={{ fontSize: '14px', fontWeight: 600, color: '#FFFFFF' }}>{bankForm.bank_name || '--'}</div>
                )}
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '11px', color: '#888', marginBottom: '4px' }}>IFSC Code</label>
                {bankEditMode ? (
                  <input value={bankForm.ifsc_code} onChange={(e) => setBankForm((p) => ({ ...p, ifsc_code: e.target.value }))} placeholder="IFSC Code" style={{ width: '100%', background: '#1E1E1E', border: '1px solid rgba(255,255,255,0.12)', color: '#FFFFFF', borderRadius: '10px', padding: '8px 10px', fontSize: '13px', outline: 'none' }} />
                ) : (
                  <div style={{ fontSize: '14px', fontWeight: 600, color: '#FFFFFF' }}>{bankForm.ifsc_code || '--'}</div>
                )}
              </div>
              <div style={{ gridColumn: '1 / -1' }}>
                <label style={{ display: 'block', fontSize: '11px', color: '#888', marginBottom: '4px' }}>Account Number</label>
                {bankEditMode ? (
                  <input value={bankForm.account_number} onChange={(e) => setBankForm((p) => ({ ...p, account_number: e.target.value }))} placeholder="Account Number" style={{ width: '100%', background: '#1E1E1E', border: '1px solid rgba(255,255,255,0.12)', color: '#FFFFFF', borderRadius: '10px', padding: '8px 10px', fontSize: '13px', outline: 'none' }} />
                ) : (
                  <div style={{ fontSize: '14px', fontWeight: 600, color: '#FFFFFF', letterSpacing: '0.5px' }}>{bankForm.account_number || '--'}</div>
                )}
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '11px', color: '#888', marginBottom: '4px' }}>Branch City</label>
                {bankEditMode ? (
                  <input value={bankForm.branch_city} onChange={(e) => setBankForm((p) => ({ ...p, branch_city: e.target.value }))} placeholder="City" style={{ width: '100%', background: '#1E1E1E', border: '1px solid rgba(255,255,255,0.12)', color: '#FFFFFF', borderRadius: '10px', padding: '8px 10px', fontSize: '13px', outline: 'none' }} />
                ) : (
                  <div style={{ fontSize: '14px', fontWeight: 500, color: '#A3A3A3' }}>{bankForm.branch_city || '--'}</div>
                )}
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '11px', color: '#888', marginBottom: '4px' }}>Branch State</label>
                {bankEditMode ? (
                  <input value={bankForm.branch_state} onChange={(e) => setBankForm((p) => ({ ...p, branch_state: e.target.value }))} placeholder="State" style={{ width: '100%', background: '#1E1E1E', border: '1px solid rgba(255,255,255,0.12)', color: '#FFFFFF', borderRadius: '10px', padding: '8px 10px', fontSize: '13px', outline: 'none' }} />
                ) : (
                  <div style={{ fontSize: '14px', fontWeight: 500, color: '#A3A3A3' }}>{bankForm.branch_state || '--'}</div>
                )}
              </div>
              <div style={{ gridColumn: '1 / -1' }}>
                <label style={{ display: 'block', fontSize: '11px', color: '#888', marginBottom: '4px' }}>Branch Pincode</label>
                {bankEditMode ? (
                  <input value={bankForm.branch_pincode} onChange={(e) => setBankForm((p) => ({ ...p, branch_pincode: e.target.value }))} placeholder="Pincode" style={{ width: '100%', background: '#1E1E1E', border: '1px solid rgba(255,255,255,0.12)', color: '#FFFFFF', borderRadius: '10px', padding: '8px 10px', fontSize: '13px', outline: 'none' }} />
                ) : (
                  <div style={{ fontSize: '14px', fontWeight: 500, color: '#A3A3A3' }}>{bankForm.branch_pincode || '--'}</div>
                )}
              </div>
            </div>
          </div>

          {!bankEditMode ? (
            <button
              type="button"
              onClick={() => setBankEditMode(true)}
              style={{ background: '#FFFFFF', color: '#000', border: 'none', padding: '11px', borderRadius: '12px', fontSize: '14px', fontWeight: 600, cursor: 'pointer' }}
            >
              Edit Details
            </button>
          ) : (
            <button
              type="button"
              onClick={saveBankDetails}
              style={{ background: '#FFFFFF', color: '#000', border: 'none', padding: '11px', borderRadius: '12px', fontSize: '14px', fontWeight: 600, cursor: 'pointer' }}
            >
              Save
            </button>
          )}
        </div>
      </HRModal>

      {/* UPI QR Preview & Update Modal (Rendered via Portal to document.body) */}
      {qrModalOpen && typeof document !== 'undefined' && createPortal(
        <div
          className="no-print"
          onClick={() => setQrModalOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.82)',
            backdropFilter: 'blur(8px)',
            zIndex: 99999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '360px',
              backgroundColor: '#242424',
              border: '1px solid rgba(255,255,255,0.08)',
              borderRadius: '24px',
              padding: '22px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '18px',
            }}
          >
            <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: '17px', fontWeight: 600, color: '#FFFFFF' }}>UPI QR Code</h3>
              <button
                type="button"
                onClick={() => setQrModalOpen(false)}
                aria-label="Close"
                style={{
                  background: 'rgba(255,255,255,0.08)',
                  border: 'none',
                  color: '#FFFFFF',
                  width: '30px',
                  height: '30px',
                  borderRadius: '50%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                }}
              >
                <X size={16} />
              </button>
            </div>

            <div
              style={{
                width: '240px',
                height: '240px',
                borderRadius: '18px',
                background: '#FFFFFF',
                padding: '12px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                overflow: 'hidden',
              }}
            >
              {profile?.upi_qr_url ? (
                <img
                  src={profile.upi_qr_url}
                  alt="Uploaded UPI QR"
                  style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                />
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px', color: '#555' }}>
                  <QrCode size={84} color="#111111" />
                  <span style={{ fontSize: '12px', fontWeight: 500 }}>No QR Uploaded</span>
                </div>
              )}
            </div>

            {profile?.upi_id && (
              <div style={{ fontSize: '13px', fontWeight: 500, color: '#A3A3A3' }}>
                {profile.upi_id}
              </div>
            )}

            <input
              ref={qrInputRef}
              type="file"
              accept="image/*"
              onChange={handleQrUpload}
              style={{ display: 'none' }}
            />

            <button
              type="button"
              disabled={uploadingQr}
              onClick={() => qrInputRef.current?.click()}
              style={{
                width: '100%',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                background: '#FFFFFF',
                color: '#000000',
                border: 'none',
                padding: '12px 16px',
                borderRadius: '14px',
                fontSize: '14px',
                fontWeight: 600,
                cursor: uploadingQr ? 'not-allowed' : 'pointer',
                opacity: uploadingQr ? 0.6 : 1,
              }}
            >
              <Upload size={16} />
              {uploadingQr ? 'Uploading...' : 'Update QR Code'}
            </button>
          </div>
        </div>,
        document.body
      )}

      <div className="no-print">
        <Footer />
        <div className="bottom-left-pattern" />
      </div>
    </main>
  );
}
