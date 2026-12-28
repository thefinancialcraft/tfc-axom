'use client';

import React, { useEffect, useState, useMemo } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import MeteorShower from '@/components/MeteorShower';
import { supabase } from '@/lib/supabase';
import { ChevronLeft, ChevronRight, Check, Pencil, QrCode, Copy, Search } from 'lucide-react';
import { HRModal, CustomSelect, MONTH_NAMES, SHORT_MONTHS, formatTime, formatINR } from '@/components/hr-attendance/types';
import SalaryCalculationChart, { CalcRuleItem } from '@/components/hr-attendance/SalaryCalculationChart';

interface ProfileData {
  user_id: string;
  user_name: string | null;
  email: string | null;
  employee_id: string | null;
  branch: string | null;
  role: string | null;
  designation: string | null;
  department: string | null;
  is_caller: boolean;
  atn_mode: string | null;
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
  profile_pic_url: string | null;
}

interface ActivityItem {
  id: string;
  date: string;
  checkin_time: string | null;
  check_out_time: string | null;
  punch_mode: string | null;
  checkin_status: string | null;
  final_status: string | null;
  decision: string | null;
  reason: string | null;
}

interface HolidayItem {
  id: string;
  set_on_date: string;
  occasion: string | null;
  decision: string | null;
  reason: string | null;
}

interface AdjustmentItem {
  id: string;
  adjustment_type: string;
  amount: number;
  reason: string;
  added_by: string | null;
}

export default function UserAttendancePortfolioPage() {
  const params = useParams();
  const router = useRouter();
  const userId = String(params?.userId || '');

  const now = new Date();
  const [selectedYear, setSelectedYear] = useState(now.getFullYear());
  const [selectedMonthIdx, setSelectedMonthIdx] = useState(now.getMonth());
  const [loading, setLoading] = useState(true);
  const [savedToast, setSavedToast] = useState<string | null>(null);

  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [allUsers, setAllUsers] = useState<Array<{ user_id: string; user_name: string | null; employee_id: string | null }>>([]);
  const [userSearch, setUserSearch] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [timingName, setTimingName] = useState('--');
  const [ruleName, setRuleName] = useState('--');
  const [ruleItems, setRuleItems] = useState<CalcRuleItem[]>([]);
  const [timingId, setTimingId] = useState<string>('');
  const [ruleId, setRuleId] = useState<string>('');
  const [assignmentId, setAssignmentId] = useState<string | null>(null);
  const [allTimings, setAllTimings] = useState<Array<{ id: string; name: string }>>([]);
  const [allRules, setAllRules] = useState<Array<{ id: string; name: string }>>([]);

  // Quick Edit Modal State
  const [editField, setEditField] = useState<'branch' | 'caller' | 'timing' | 'rule' | 'bank' | null>(null);
  const [editValue, setEditValue] = useState<string>('');
  const [bankEditMode, setBankEditMode] = useState<boolean>(false);
  const [copiedUpi, setCopiedUpi] = useState<boolean>(false);

  // Attendance Log Edit Modal State
  const [editLog, setEditLog] = useState<ActivityItem | null>(null);
  const [logStatus, setLogStatus] = useState<string>('On Time');
  const [logReason, setLogReason] = useState<string>('');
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
  const [activities, setActivities] = useState<ActivityItem[]>([]);
  const [holidays, setHolidays] = useState<HolidayItem[]>([]);
  const [adjustments, setAdjustments] = useState<AdjustmentItem[]>([]);
  const [leaveInfo, setLeaveInfo] = useState<{ allowed: number; carry: number; pending: number; justPct: number }>({
    allowed: 0,
    carry: 0,
    pending: 0,
    justPct: 100,
  });
  const [summaryPayableDays, setSummaryPayableDays] = useState<number | null>(null);

  const totalDaysInMonth = useMemo(
    () => new Date(selectedYear, selectedMonthIdx + 1, 0).getDate(),
    [selectedYear, selectedMonthIdx]
  );

  const isCurrentMonth = selectedYear === now.getFullYear() && selectedMonthIdx === now.getMonth();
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

  const fetchPortfolio = async () => {
    if (!userId) return;
    setLoading(true);
    try {
      const pad = (n: number) => String(n).padStart(2, '0');
      const start = `${selectedYear}-${pad(selectedMonthIdx + 1)}-01`;
      const end = `${selectedYear}-${pad(selectedMonthIdx + 1)}-${pad(totalDaysInMonth)}`;
      const variants = [
        MONTH_NAMES[selectedMonthIdx],
        SHORT_MONTHS[selectedMonthIdx],
        String(selectedMonthIdx + 1),
        pad(selectedMonthIdx + 1),
      ];

      const [profRes, asgnRes, actRes, holRes, adjRes, plRes, sumRes, ttListRes, rtListRes] = await Promise.all([
        supabase
          .from('user_profiles')
          .select('user_id, user_name, email, employee_id, branch, role, designation, department, is_caller, atn_mode, in_hand_salary, bank_name, account_holder_name, account_number, ifsc_code, branch_city, branch_state, branch_pincode, upi_id, upi_qr_url, profile_pic_url')
          .eq('user_id', userId)
          .maybeSingle(),
        supabase
          .from('user_template_assignments')
          .select('id, timing_template_id, rule_template_id')
          .eq('user_id', userId)
          .order('effective_from', { ascending: false })
          .limit(1)
          .maybeSingle(),
        supabase
          .from('attendance_activities')
          .select('id, date, checkin_time, check_out_time, punch_mode, checkin_status, final_status, decision, reason')
          .eq('user_id', userId)
          .gte('date', start)
          .lte('date', end)
          .order('date', { ascending: false }),
        supabase
          .from('holiday_allowed')
          .select('id, set_on_date, occasion, decision, reason')
          .eq('user_id', userId)
          .gte('set_on_date', start)
          .lte('set_on_date', end)
          .order('set_on_date', { ascending: true }),
        supabase
          .from('salary_adjustments')
          .select('id, adjustment_type, amount, reason, added_by')
          .eq('user_id', userId)
          .eq('year', selectedYear)
          .in('month', variants),
        supabase
          .from('paid_leaves')
          .select('leave_allowed, carry_forward, leaves_pending, justification_pct')
          .eq('user_id', userId)
          .eq('year', selectedYear)
          .in('month', variants)
          .maybeSingle(),
        supabase
          .from('monthly_attendance_summary')
          .select('final_payable_days')
          .eq('user_id', userId)
          .eq('year', selectedYear)
          .in('month', variants)
          .maybeSingle(),
        supabase.from('timing_templates').select('id, name').eq('is_active', true),
        supabase.from('rule_templates').select('id, name').eq('is_active', true),
      ]);

      setAllTimings((ttListRes.data as Array<{ id: string; name: string }>) || []);
      setAllRules((rtListRes.data as Array<{ id: string; name: string }>) || []);
      setAssignmentId(asgnRes.data?.id || null);
      setTimingId(asgnRes.data?.timing_template_id || '');
      setRuleId(asgnRes.data?.rule_template_id || '');

      setProfile((profRes.data as ProfileData) || null);
      setActivities((actRes.data as ActivityItem[]) || []);
      setHolidays((holRes.data as HolidayItem[]) || []);
      setAdjustments((adjRes.data as AdjustmentItem[]) || []);
      setSummaryPayableDays(
        sumRes.data?.final_payable_days != null ? Number(sumRes.data.final_payable_days) : null
      );

      if (plRes.data) {
        setLeaveInfo({
          allowed: Number(plRes.data.leave_allowed || 0),
          carry: Number(plRes.data.carry_forward || 0),
          pending: Number(plRes.data.leaves_pending || 0),
          justPct: Number(plRes.data.justification_pct ?? 100),
        });
      } else {
        setLeaveInfo({ allowed: 0, carry: 0, pending: 0, justPct: 100 });
      }

      if (asgnRes.data?.timing_template_id) {
        const { data: t } = await supabase
          .from('timing_templates')
          .select('name')
          .eq('id', asgnRes.data.timing_template_id)
          .maybeSingle();
        setTimingName(t?.name || '--');
      } else {
        setTimingName('--');
      }

      if (asgnRes.data?.rule_template_id) {
        const [{ data: r }, { data: rItems }] = await Promise.all([
          supabase
            .from('rule_templates')
            .select('name')
            .eq('id', asgnRes.data.rule_template_id)
            .maybeSingle(),
          supabase
            .from('rule_template_items')
            .select('*')
            .eq('rule_template_id', asgnRes.data.rule_template_id)
            .eq('is_active', true)
            .order('priority', { ascending: true }),
        ]);
        setRuleName(r?.name || '--');
        setRuleItems((rItems as CalcRuleItem[]) || []);
      } else {
        setRuleName('--');
        setRuleItems([]);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    supabase
      .from('user_profiles')
      .select('user_id, user_name, employee_id')
      .order('user_name', { ascending: true })
      .then(({ data }) => {
        setAllUsers((data as Array<{ user_id: string; user_name: string | null; employee_id: string | null }>) || []);
      });
  }, []);

  const matchedUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return allUsers;
    return allUsers.filter(
      (u) =>
        (u.user_name || '').toLowerCase().includes(q) ||
        (u.employee_id || '').toLowerCase().includes(q)
    );
  }, [allUsers, userSearch]);

  useEffect(() => {
    fetchPortfolio();
  }, [userId, selectedYear, selectedMonthIdx]);

  const stats = useMemo(() => {
    let onTime = 0;
    let late = 0;
    let halfDay = 0;
    let quarter = 0;
    let absent = 0;
    for (const a of activities) {
      const s = (a.final_status || a.checkin_status || '').toLowerCase();
      if (s.includes('on time') || s.includes('ontime') || s === 'present') onTime++;
      else if (s.includes('late')) late++;
      else if (s.includes('quarter')) quarter++;
      else if (s.includes('half')) halfDay++;
      else if (s.includes('absent')) absent++;
    }

    const monthlySalary = Number(profile?.in_hand_salary || 0);
    const extraPay = adjustments.reduce((acc, x) => acc + Number(x.amount || 0), 0);
    const leaveUsed = Math.max(0, leaveInfo.allowed + leaveInfo.carry - leaveInfo.pending);
    const payableDays = summaryPayableDays ?? Math.min(totalDaysInMonth, onTime + late + halfDay * 0.5 + holidays.length);
    const perDay = totalDaysInMonth > 0 ? monthlySalary / totalDaysInMonth : 0;
    const currentSalary = Math.round(perDay * payableDays);
    const finalSalary = Math.round(perDay * Math.min(totalDaysInMonth, payableDays + leaveUsed) + extraPay);
    const deduction = Math.max(0, Math.round(monthlySalary - currentSalary));

    return { onTime, late, halfDay, quarter, absent, monthlySalary, extraPay, leaveUsed, payableDays, perDay: Math.round(perDay), currentSalary, finalSalary, deduction };
  }, [activities, profile, adjustments, leaveInfo, summaryPayableDays, totalDaysInMonth, holidays.length]);

  const openFieldEdit = (field: 'branch' | 'caller' | 'timing' | 'rule' | 'bank') => {
    setEditField(field);
    if (field === 'branch') setEditValue(profile?.branch || 'Branch A');
    else if (field === 'caller') setEditValue(profile?.is_caller ? 'true' : 'false');
    else if (field === 'timing') setEditValue(timingId);
    else if (field === 'rule') setEditValue(ruleId);
    else if (field === 'bank') {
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
    }
  };

  const saveFieldEdit = async () => {
    if (!editField || !userId) return;
    if (editField === 'branch') {
      await supabase.from('user_profiles').update({ branch: editValue }).eq('user_id', userId);
    } else if (editField === 'caller') {
      await supabase.from('user_profiles').update({ is_caller: editValue === 'true' }).eq('user_id', userId);
    } else if (editField === 'bank') {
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
        .eq('user_id', userId);
    } else if (editField === 'timing' || editField === 'rule') {
      const col = editField === 'timing' ? 'timing_template_id' : 'rule_template_id';
      if (assignmentId) {
        await supabase.from('user_template_assignments').update({ [col]: editValue || null }).eq('id', assignmentId);
      } else {
        await supabase.from('user_template_assignments').insert({
          user_id: userId,
          [col]: editValue || null,
          effective_from: new Date().toISOString().slice(0, 10),
        });
      }
    }
    if (editField === 'bank') {
      setBankEditMode(false);
    } else {
      setEditField(null);
    }
    setSavedToast('Saved');
    setTimeout(() => setSavedToast(null), 1800);
    fetchPortfolio();
  };

  const openLogEdit = (item: ActivityItem) => {
    setEditLog(item);
    setLogStatus(item.final_status || item.checkin_status || 'Absent');
    setLogReason(item.reason || '');
  };

  const openLogByDate = (iso: string) => {
    const existing = activities.find((a) => a.date === iso);
    if (existing) {
      openLogEdit(existing);
    } else {
      openLogEdit({
        id: '',
        date: iso,
        checkin_time: null,
        check_out_time: null,
        punch_mode: null,
        checkin_status: null,
        final_status: null,
        decision: null,
        reason: null,
      });
    }
  };

  const saveLogEdit = async () => {
    if (!editLog || !userId) return;
    if (editLog.id) {
      await supabase
        .from('attendance_activities')
        .update({
          final_status: logStatus,
          reason: logReason || null,
          decision: 'HR',
        })
        .eq('id', editLog.id);
    } else {
      await supabase.from('attendance_activities').insert({
        user_id: userId,
        user_name: profile?.user_name || null,
        date: editLog.date,
        checkin_status: logStatus,
        final_status: logStatus,
        reason: logReason || null,
        decision: 'HR',
      });
    }
    setEditLog(null);
    setSavedToast('Log Updated');
    setTimeout(() => setSavedToast(null), 1800);
    fetchPortfolio();
  };

  const monthPicker = (
    <div style={{ display: 'flex', alignItems: 'center' }}>
      <button
        onClick={handlePrevMonth}
        style={{ background: 'transparent', border: '1px solid rgba(255,255,255,0.4)', color: '#FFFFFF', width: '32px', height: '32px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
      >
        <ChevronLeft size={16} />
      </button>
      <span style={{ color: '#FFFFFF', fontSize: '14px', fontWeight: 500, minWidth: '64px', textAlign: 'center', marginLeft: '10px' }}>
        {SHORT_MONTHS[selectedMonthIdx]} {String(selectedYear).slice(-2)}
      </span>
      <div style={{ width: isCurrentMonth ? '0px' : '32px', marginLeft: isCurrentMonth ? '0px' : '10px', opacity: isCurrentMonth ? 0 : 1, overflow: 'hidden', transition: 'all 0.3s ease', display: 'flex' }}>
        <button
          onClick={handleNextMonth}
          style={{ background: 'transparent', border: '1px solid rgba(255,255,255,0.4)', color: '#FFFFFF', width: '32px', height: '32px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}
        >
          <ChevronRight size={16} />
        </button>
      </div>
    </div>
  );

  const kpis = [
    { label: 'On Time', sub: 'DAYS', value: String(stats.onTime), color: '#34BB88', image: '/chkin.png', marginLeft: '-40px' },
    { label: 'Late', sub: 'DAYS', value: String(stats.late), color: '#FFE76B', image: '/chkout.png', marginLeft: '-40px' },
    { label: 'Half Day', sub: 'DAYS', value: String(stats.halfDay), color: '#4484FF', image: '/brktime.png', flipImage: true, marginLeft: '-50px' },
    { label: 'Absent', sub: 'DAYS', value: String(stats.absent), color: '#FD6579', image: '/fnlst.png', scale: 1.25, marginTop: '24px', marginLeft: '-35px' },
  ];

  // Build Calendar Grid for Selected Month
  const calendarCells = useMemo(() => {
    const pad = (n: number) => String(n).padStart(2, '0');
    const firstDay = new Date(selectedYear, selectedMonthIdx, 1).getDay();
    const startOffset = (firstDay + 6) % 7; // Mon=0..Sun=6
    const holidaySet = new Set(holidays.map((h) => h.set_on_date));
    const actMap = new Map<string, string>();
    for (const a of activities) {
      actMap.set(a.date, (a.final_status || a.checkin_status || '').toLowerCase());
    }

    const cells: Array<{ day: number | null; iso?: string; dot?: string; label?: string }> = [];
    for (let i = 0; i < startOffset; i++) cells.push({ day: null });
    for (let d = 1; d <= totalDaysInMonth; d++) {
      const iso = `${selectedYear}-${pad(selectedMonthIdx + 1)}-${pad(d)}`;
      const st = actMap.get(iso);
      let dot: string | undefined;
      let label: string | undefined;
      if (holidaySet.has(iso)) {
        dot = '#A855F7';
        label = 'Week Off';
      } else if (st) {
        if (st.includes('on time') || st.includes('ontime') || st === 'present') {
          dot = '#34BB88';
          label = 'On Time';
        } else if (st.includes('late')) {
          dot = '#FFE76B';
          label = 'Late';
        } else if (st.includes('half') || st.includes('quarter')) {
          dot = '#4484FF';
          label = 'Half Day';
        } else if (st.includes('absent')) {
          dot = '#FD6579';
          label = 'Absent';
        }
      }
      cells.push({ day: d, iso, dot, label });
    }
    return cells;
  }, [selectedYear, selectedMonthIdx, totalDaysInMonth, holidays, activities]);

  return (
    <main className="page-fade-in" style={{ position: 'relative', width: '100%', paddingBottom: '120px', backgroundColor: 'var(--color-bg)' }}>
      <style>{`
        .up-wrap { width: 100%; padding: 0 24px; display: flex; flex-direction: column; gap: 20px; }
        .up-kpi-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; }
        .up-three-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; }
        .up-table-box { background-color: #262626; border-radius: 16px; overflow: hidden; border: 1px solid rgba(255,255,255,0.05); }
        .up-table-scroll { width: 100%; overflow-x: auto; }
        .up-table { width: 100%; border-collapse: collapse; min-width: 640px; text-align: left; }
        .up-table thead tr { background-color: rgba(255,255,255,0.02); border-bottom: 1px solid rgba(255,255,255,0.05); }
        .up-table th { padding: 14px 16px; color: #888; font-size: 13px; font-weight: 500; white-space: nowrap; }
        .up-table td { padding: 14px 16px; font-size: 14px; color: #A3A3A3; border-bottom: 1px solid rgba(255,255,255,0.05); white-space: nowrap; }
        .up-table tbody tr:last-child td { border-bottom: none; }
        .up-select { background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.1); color: #FFFFFF; border-radius: 8px; padding: 4px 8px; font-size: 12px; outline: none; }
        .up-select option { background: #1E1E1E; color: #FFFFFF; }
        @media (max-width: 1024px) {
          .up-three-grid { grid-template-columns: 1fr; }
        }
        @media (max-width: 960px) {
          .up-kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        }
      `}</style>

      <Header category="H.R & Management • Portfolio" title={profile?.user_name || 'User Portfolio'} />

      <div className="up-wrap">
        {/* User Search Switcher + Month Picker Row */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{ position: 'relative', width: '260px' }}>
              <Search size={14} color="#888" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
              <input
                value={userSearch}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setTimeout(() => setSearchFocused(false), 160)}
                onChange={(e) => setUserSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && matchedUsers.length > 0) {
                    const target = matchedUsers[0];
                    setUserSearch('');
                    setSearchFocused(false);
                    router.push(`/hr/attendance/user/${target.user_id}`);
                  }
                }}
                placeholder="Search Name or User ID..."
                style={{
                  width: '100%',
                  background: '#262626',
                  border: '1px solid rgba(255,255,255,0.1)',
                  color: '#FFFFFF',
                  borderRadius: '12px',
                  padding: '9px 12px 9px 34px',
                  fontSize: '13px',
                  outline: 'none',
                }}
              />

              {searchFocused && (
                <div
                  style={{
                    position: 'absolute',
                    top: 'calc(100% + 6px)',
                    left: 0,
                    right: 0,
                    background: '#1E1E1E',
                    border: '1px solid rgba(255,255,255,0.12)',
                    borderRadius: '14px',
                    padding: '6px',
                    boxShadow: '0 12px 32px rgba(0,0,0,0.5)',
                    zIndex: 60,
                    maxHeight: '240px',
                    overflowY: 'auto',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '2px',
                  }}
                >
                  {matchedUsers.length === 0 ? (
                    <div style={{ padding: '10px 12px', fontSize: '12px', color: '#888' }}>No Employee Found</div>
                  ) : (
                    matchedUsers.map((u) => {
                      const isCurrent = u.user_id === userId;
                      return (
                        <button
                          key={u.user_id}
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            setUserSearch('');
                            setSearchFocused(false);
                            router.push(`/hr/attendance/user/${u.user_id}`);
                          }}
                          style={{
                            width: '100%',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '8px',
                            padding: '8px 10px',
                            borderRadius: '10px',
                            border: 'none',
                            background: isCurrent ? 'rgba(255,255,255,0.08)' : 'transparent',
                            color: '#FFFFFF',
                            cursor: 'pointer',
                            textAlign: 'left',
                          }}
                        >
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '1px', minWidth: 0 }}>
                            <span style={{ fontSize: '13px', fontWeight: 500, color: '#FFFFFF', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {u.user_name || '--'}
                            </span>
                            <span style={{ fontSize: '11px', color: '#888' }}>
                              {u.employee_id || u.user_id.slice(0, 8)}
                            </span>
                          </div>
                          {isCurrent && <Check size={13} color="#4ADE80" />}
                        </button>
                      );
                    })
                  )}
                </div>
              )}
            </div>

            {savedToast && (
              <span style={{ fontSize: '12px', color: '#4ADE80', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <Check size={14} /> {savedToast}
              </span>
            )}
          </div>
          {monthPicker}
        </div>

        {/* Profile Overview Banner */}
        <section style={{ backgroundColor: '#262626', border: '1px solid rgba(255,255,255,0.05)', borderRadius: '20px', padding: '20px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '16px' }}>
          <div><div style={{ fontSize: '11px', color: '#888' }}>Emp ID</div><div style={{ fontSize: '15px', fontWeight: 600, color: '#FFFFFF', marginTop: '3px' }}>{profile?.employee_id || '--'}</div></div>
          <div>
            <div style={{ fontSize: '11px', color: '#888', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span>Branch</span>
              <button type="button" onClick={() => openFieldEdit('branch')} title="Edit Branch" style={{ background: 'transparent', border: 'none', color: '#888', cursor: 'pointer', padding: 0, display: 'inline-flex' }}>
                <Pencil size={11} />
              </button>
            </div>
            <div style={{ fontSize: '15px', fontWeight: 600, color: '#FFFFFF', marginTop: '3px' }}>{profile?.branch || '--'}</div>
          </div>
          <div>
            <div style={{ fontSize: '11px', color: '#888', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span>Role / Type</span>
              <button type="button" onClick={() => openFieldEdit('caller')} title="Edit Role / Type" style={{ background: 'transparent', border: 'none', color: '#888', cursor: 'pointer', padding: 0, display: 'inline-flex' }}>
                <Pencil size={11} />
              </button>
            </div>
            <div style={{ fontSize: '15px', fontWeight: 600, color: '#FFFFFF', marginTop: '3px' }}>{profile?.is_caller ? 'Caller' : 'Non-Caller'}</div>
          </div>
          <div>
            <div style={{ fontSize: '11px', color: '#888', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span>Timing Template</span>
              <button type="button" onClick={() => openFieldEdit('timing')} title="Edit Timing Template" style={{ background: 'transparent', border: 'none', color: '#888', cursor: 'pointer', padding: 0, display: 'inline-flex' }}>
                <Pencil size={11} />
              </button>
            </div>
            <div style={{ fontSize: '15px', fontWeight: 600, color: '#FFFFFF', marginTop: '3px' }}>{timingName}</div>
          </div>
          <div>
            <div style={{ fontSize: '11px', color: '#888', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span>Rule Template</span>
              <button type="button" onClick={() => openFieldEdit('rule')} title="Edit Rule Template" style={{ background: 'transparent', border: 'none', color: '#888', cursor: 'pointer', padding: 0, display: 'inline-flex' }}>
                <Pencil size={11} />
              </button>
            </div>
            <div style={{ fontSize: '15px', fontWeight: 600, color: '#FFFFFF', marginTop: '3px' }}>{ruleName}</div>
          </div>
          <div>
            <div style={{ fontSize: '11px', color: '#888', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span>Bank Details</span>
              <button type="button" onClick={() => openFieldEdit('bank')} title="Edit Bank Details" style={{ background: 'transparent', border: 'none', color: '#888', cursor: 'pointer', padding: 0, display: 'inline-flex' }}>
                <Pencil size={11} />
              </button>
            </div>
            <div style={{ fontSize: '15px', fontWeight: 600, color: '#FFFFFF', marginTop: '3px' }}>{profile?.bank_name || '--'}</div>
          </div>
        </section>

        {/* 4 Fox KPI Cards */}
        <section className="up-kpi-grid">
          {kpis.map((card) => (
            <div
              key={card.label}
              style={{ backgroundColor: '#363636', borderRadius: '20px', padding: '16px', height: '132px', display: 'flex', alignItems: 'center', justifyContent: 'flex-start', position: 'relative', clipPath: 'inset(-200px -200px 0 -200px)' }}
            >
              <div style={{ position: 'absolute', inset: 0, borderRadius: '20px', overflow: 'hidden', zIndex: 0 }}>
                <div className="top-right-pattern" style={{ opacity: 0.15, right: 'auto', left: '-20px', top: '-20px' }} />
              </div>
              <MeteorShower />
              <div style={{ flexShrink: 0, marginLeft: card.marginLeft || '-40px', zIndex: 2, position: 'relative' }}>
                <img
                  src={card.image}
                  alt={card.label}
                  style={{ width: 'auto', height: '132px', objectFit: 'contain', transform: `${card.flipImage ? 'scaleX(-1)' : ''} ${card.scale ? `scale(${card.scale})` : ''}`.trim() || 'none', filter: 'grayscale(100%)', marginTop: card.marginTop || '0' }}
                />
              </div>
              <div style={{ position: 'absolute', top: '16px', right: '18px', zIndex: 3 }}>
                <span style={{ color: 'var(--text-color)', fontSize: '13px', fontWeight: 500 }}>{card.label}</span>
              </div>
              <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: '54px', background: 'linear-gradient(to right, transparent 0%, transparent 20%, rgba(255, 255, 255, 0.1) 70%)', backdropFilter: 'blur(10px)', WebkitBackdropFilter: 'blur(10px)', WebkitMaskImage: 'linear-gradient(to right, transparent 0%, transparent 20%, black 70%)', maskImage: 'linear-gradient(to right, transparent 0%, transparent 20%, black 70%)', borderTop: '1px solid rgba(255, 255, 255, 0.15)', zIndex: 1, display: 'flex', alignItems: 'center', justifyContent: 'flex-end', padding: '0 18px', borderBottomLeftRadius: '20px', borderBottomRightRadius: '20px' }}>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', zIndex: 3 }}>
                  <span style={{ color: 'var(--text-color)', fontSize: '26px', fontWeight: 600, lineHeight: 1.1 }}>{loading ? '—' : card.value}</span>
                  <span style={{ color: card.color, fontSize: '10px', fontWeight: 500, letterSpacing: '0.6px' }}>{card.sub}</span>
                </div>
              </div>
            </div>
          ))}
        </section>

        {/* 3 Cards: Calendar (First) + Salary Summary + Leaves & Holidays */}
        <section className="up-three-grid">
          {/* Card 1: Calendar */}
          <div style={{ backgroundColor: '#262626', border: '1px solid rgba(255,255,255,0.05)', borderRadius: '20px', padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 style={{ margin: 0, fontSize: '16px', fontWeight: 600 }}>Calendar</h2>
              <span style={{ fontSize: '11px', color: '#888' }}>{SHORT_MONTHS[selectedMonthIdx]} {selectedYear}</span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '4px', textAlign: 'center' }}>
              {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((wd) => (
                <span key={wd} style={{ fontSize: '10px', color: '#777', fontWeight: 500 }}>{wd}</span>
              ))}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '6px', justifyItems: 'center' }}>
              {calendarCells.map((cell, idx) => {
                if (!cell.day) {
                  return (
                    <div
                      key={idx}
                      style={{
                        width: '34px',
                        height: '34px',
                        borderRadius: '50%',
                        border: '1px solid #333333',
                        boxSizing: 'border-box',
                      }}
                    />
                  );
                }
                const isYellow = cell.dot === '#FFE76B';
                return (
                  <button
                    key={cell.iso}
                    type="button"
                    title={cell.label || `Edit ${cell.iso}`}
                    onClick={() => openLogByDate(cell.iso!)}
                    style={{
                      width: '34px',
                      height: '34px',
                      borderRadius: '50%',
                      border: 'none',
                      background: cell.dot || 'rgba(255,255,255,0.06)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '12px',
                      fontWeight: 600,
                      color: isYellow ? '#000000' : '#FFFFFF',
                      boxSizing: 'border-box',
                      cursor: 'pointer',
                    }}
                  >
                    {cell.day}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Card 2: Redesigned Salary Summary */}
          <div style={{ backgroundColor: '#262626', border: '1px solid rgba(255,255,255,0.05)', borderRadius: '20px', padding: '18px 20px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '14px' }}>
            {(() => {
              const paidPct = stats.monthlySalary > 0 ? Math.min(100, Math.round((stats.finalSalary / stats.monthlySalary) * 100)) : 0;
              return (
                <>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <h2 style={{ margin: 0, fontSize: '16px', fontWeight: 600 }}>Salary Summary</h2>
                    <span style={{ fontSize: '11px', fontWeight: 600, color: '#4ADE80', background: 'rgba(74, 222, 128, 0.12)', padding: '3px 10px', borderRadius: '999px' }}>
                      {loading ? '—' : `${paidPct}% Paid`}
                    </span>
                  </div>

                  {/* Payout Progress Bar */}
                  <div style={{ width: '100%', height: '6px', borderRadius: '999px', background: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
                    <div style={{ width: `${loading ? 0 : paidPct}%`, height: '100%', borderRadius: '999px', background: '#4ADE80', transition: 'width 0.6s ease' }} />
                  </div>

                  {/* Key Metrics */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '10px' }}>
                    <div><div style={{ fontSize: '11px', color: '#888' }}>Monthly</div><div style={{ fontSize: '14px', fontWeight: 600, color: '#FFFFFF', marginTop: '2px' }}>{formatINR(stats.monthlySalary)}</div></div>
                    <div><div style={{ fontSize: '11px', color: '#888' }}>Per Day</div><div style={{ fontSize: '14px', fontWeight: 600, color: '#FFFFFF', marginTop: '2px' }}>{formatINR(stats.perDay)}</div></div>
                    <div><div style={{ fontSize: '11px', color: '#888' }}>Payable</div><div style={{ fontSize: '14px', fontWeight: 600, color: '#FFFFFF', marginTop: '2px' }}>{stats.payableDays}/{totalDaysInMonth}</div></div>
                    <div><div style={{ fontSize: '11px', color: '#888' }}>Extra Pay</div><div style={{ fontSize: '14px', fontWeight: 600, color: '#FFFFFF', marginTop: '2px' }}>+{formatINR(stats.extraPay)}</div></div>
                    <div><div style={{ fontSize: '11px', color: '#888' }}>Deduction</div><div style={{ fontSize: '14px', fontWeight: 600, color: '#A3A3A3', marginTop: '2px' }}>-{formatINR(stats.deduction)}</div></div>
                    <div><div style={{ fontSize: '11px', color: '#888' }}>Leave Adj</div><div style={{ fontSize: '14px', fontWeight: 600, color: '#FFFFFF', marginTop: '2px' }}>+{stats.leaveUsed}</div></div>
                  </div>

                  {/* Highlighted Final Salary Strip */}
                  <div style={{ background: '#363636', borderRadius: '14px', padding: '12px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '12px', color: '#A3A3A3', fontWeight: 500 }}>Final Salary</span>
                    <span style={{ fontSize: '20px', fontWeight: 700, color: '#4ADE80' }}>{loading ? '—' : formatINR(stats.finalSalary)}</span>
                  </div>
                </>
              );
            })()}
          </div>

          {/* Card 3: Leaves & Holidays (Full Carry-Forward & Next Month Transfer Calculation) */}
          <div style={{ backgroundColor: '#262626', border: '1px solid rgba(255,255,255,0.05)', borderRadius: '20px', padding: '18px 20px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '14px' }}>
            {(() => {
              const totalPool = leaveInfo.allowed + leaveInfo.carry;
              const usedLeaves = Math.max(0, totalPool - leaveInfo.pending);
              const nextMonthTransfer = Math.max(0, leaveInfo.pending);
              const nextMonthName = SHORT_MONTHS[(selectedMonthIdx + 1) % 12];
              const usedPct = totalPool > 0 ? Math.min(100, Math.round((usedLeaves / totalPool) * 100)) : 0;

              return (
                <>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <h2 style={{ margin: 0, fontSize: '16px', fontWeight: 600 }}>Leaves & Holidays</h2>
                    <span style={{ fontSize: '11px', fontWeight: 600, color: '#A855F7', background: 'rgba(168, 85, 247, 0.14)', padding: '3px 10px', borderRadius: '999px' }}>
                      {holidays.length} Week Offs
                    </span>
                  </div>

                  {/* Leave Pool Usage Bar */}
                  <div style={{ width: '100%', height: '6px', borderRadius: '999px', background: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
                    <div style={{ width: `${loading ? 0 : usedPct}%`, height: '100%', borderRadius: '999px', background: '#FFFFFF', transition: 'width 0.6s ease' }} />
                  </div>

                  {/* Full Leave Calculation Grid */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '10px' }}>
                    <div><div style={{ fontSize: '11px', color: '#888' }}>Carry Fwd</div><div style={{ fontSize: '14px', fontWeight: 600, color: '#FFFFFF', marginTop: '2px' }}>+{leaveInfo.carry}</div></div>
                    <div><div style={{ fontSize: '11px', color: '#888' }}>Allowed</div><div style={{ fontSize: '14px', fontWeight: 600, color: '#FFFFFF', marginTop: '2px' }}>+{leaveInfo.allowed}</div></div>
                    <div><div style={{ fontSize: '11px', color: '#888' }}>Total Pool</div><div style={{ fontSize: '14px', fontWeight: 600, color: '#FFFFFF', marginTop: '2px' }}>{totalPool}</div></div>
                    <div><div style={{ fontSize: '11px', color: '#888' }}>Used</div><div style={{ fontSize: '14px', fontWeight: 600, color: '#A3A3A3', marginTop: '2px' }}>−{usedLeaves}</div></div>
                    <div><div style={{ fontSize: '11px', color: '#888' }}>Pending</div><div style={{ fontSize: '14px', fontWeight: 600, color: '#4ADE80', marginTop: '2px' }}>{leaveInfo.pending}</div></div>
                    <div><div style={{ fontSize: '11px', color: '#888' }}>Justif.</div><div style={{ fontSize: '14px', fontWeight: 600, color: '#FFFFFF', marginTop: '2px' }}>{leaveInfo.justPct}%</div></div>
                  </div>

                  {/* Next Month Transfer Strip */}
                  <div style={{ background: '#363636', borderRadius: '14px', padding: '12px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '12px', color: '#A3A3A3', fontWeight: 500 }}>
                      Transfer to {nextMonthName}
                    </span>
                    <span style={{ fontSize: '18px', fontWeight: 700, color: '#4ADE80' }}>
                      {loading ? '—' : `+${nextMonthTransfer} Leaves`}
                    </span>
                  </div>
                </>
              );
            })()}
          </div>
        </section>

        {/* Calculation Chart (Template-Driven) */}
        <SalaryCalculationChart
          templateName={ruleName !== '--' ? ruleName : 'Default Rules'}
          rules={ruleItems}
          baseSalary={stats.monthlySalary}
          totalDaysInMonth={totalDaysInMonth}
          counts={{
            onTime: stats.onTime,
            late: stats.late,
            halfDay: stats.halfDay,
            quarter: (stats as { quarter?: number }).quarter || 0,
            absent: stats.absent,
            weekOff: holidays.length,
          }}
          paidLeaveUsed={stats.leaveUsed}
          extraPay={stats.extraPay}
        />

        {/* Daily Attendance Logs Table */}
        <section>
          <h2 style={{ fontSize: '18px', fontWeight: 600, margin: '0 0 12px 0' }}>
            Attendance Logs — {MONTH_NAMES[selectedMonthIdx]} {selectedYear}
          </h2>
          <div className="up-table-box">
            <div className="up-table-scroll">
              <table className="up-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Check In</th>
                    <th>Check Out</th>
                    <th>Mode</th>
                    <th>Status</th>
                    <th>Decision</th>
                    <th>Reason</th>
                    <th style={{ textAlign: 'right' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr><td colSpan={8} style={{ textAlign: 'center', padding: '28px' }}>Loading...</td></tr>
                  ) : activities.length === 0 ? (
                    <tr><td colSpan={8} style={{ textAlign: 'center', padding: '28px' }}>No Logs</td></tr>
                  ) : (
                    activities.map((a) => {
                      const st = a.final_status || a.checkin_status || 'Absent';
                      return (
                        <tr key={a.id}>
                          <td style={{ color: '#FFFFFF', fontWeight: 500 }}>{a.date}</td>
                          <td>{formatTime(a.checkin_time)}</td>
                          <td>{formatTime(a.check_out_time)}</td>
                          <td>{a.punch_mode || '--'}</td>
                          <td style={{ color: st === 'On Time' ? '#4ADE80' : st === 'Absent' ? '#EF4444' : '#FFFFFF', fontWeight: 500 }}>{st}</td>
                          <td>{a.decision || '--'}</td>
                          <td style={{ maxWidth: '180px', overflow: 'hidden', textOverflow: 'ellipsis' }}>{a.reason || '--'}</td>
                          <td style={{ textAlign: 'right' }}>
                            <button
                              type="button"
                              onClick={() => openLogEdit(a)}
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
        </section>
      </div>

      {/* Attendance Log Edit Modal (Left: Timing Status, Right: Action Buttons + Reason + Save) */}
      <HRModal
        open={Boolean(editLog)}
        maxWidth="620px"
        title={`Edit Attendance — ${editLog?.date || ''}`}
        onClose={() => setEditLog(null)}
      >
        {editLog && (
          <div style={{ display: 'grid', gridTemplateColumns: '210px 1fr', gap: '20px', alignItems: 'start' }}>
            {/* Left Side: Timing & Status Info */}
            <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)', borderRadius: '16px', padding: '14px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div>
                <div style={{ fontSize: '11px', color: '#888' }}>Check In</div>
                <div style={{ fontSize: '14px', fontWeight: 600, color: '#FFFFFF', marginTop: '2px' }}>{formatTime(editLog.checkin_time)}</div>
              </div>
              <div>
                <div style={{ fontSize: '11px', color: '#888' }}>Check Out</div>
                <div style={{ fontSize: '14px', fontWeight: 600, color: '#FFFFFF', marginTop: '2px' }}>{formatTime(editLog.check_out_time)}</div>
              </div>
              <div>
                <div style={{ fontSize: '11px', color: '#888' }}>Punch Mode</div>
                <div style={{ fontSize: '13px', fontWeight: 500, color: '#A3A3A3', marginTop: '2px' }}>{editLog.punch_mode || '--'}</div>
              </div>
              <div>
                <div style={{ fontSize: '11px', color: '#888' }}>Current Status</div>
                <div style={{ fontSize: '14px', fontWeight: 600, color: (editLog.final_status || editLog.checkin_status) === 'On Time' ? '#4ADE80' : '#FFFFFF', marginTop: '2px' }}>
                  {editLog.final_status || editLog.checkin_status || 'Absent'}
                </div>
              </div>
              <div>
                <div style={{ fontSize: '11px', color: '#888' }}>Decision By</div>
                <div style={{ fontSize: '13px', fontWeight: 500, color: '#A3A3A3', marginTop: '2px' }}>{editLog.decision || '--'}</div>
              </div>
            </div>

            {/* Right Side: Action Status Buttons + Reason + Save */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <div style={{ fontSize: '11px', color: '#888', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                  Set Status
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                  {['On Time', 'Late', 'Half Day', 'Quarter', 'Absent'].map((opt) => {
                    const isActive = logStatus === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setLogStatus(opt)}
                        style={{
                          padding: '8px 14px',
                          borderRadius: '10px',
                          border: isActive ? 'none' : '1px solid rgba(255,255,255,0.1)',
                          background: isActive ? '#FFFFFF' : '#1E1E1E',
                          color: isActive ? '#000000' : '#A3A3A3',
                          fontSize: '13px',
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '11px', color: '#888', marginBottom: '6px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                  Reason
                </label>
                <input
                  value={logReason}
                  onChange={(e) => setLogReason(e.target.value)}
                  placeholder="Enter reason..."
                  style={{ width: '100%', background: '#1E1E1E', border: '1px solid rgba(255,255,255,0.12)', color: '#FFFFFF', borderRadius: '12px', padding: '10px 12px', fontSize: '13px', outline: 'none' }}
                />
              </div>

              <button
                type="button"
                onClick={saveLogEdit}
                style={{ width: '100%', background: '#FFFFFF', color: '#000000', border: 'none', padding: '11px', borderRadius: '12px', fontSize: '14px', fontWeight: 600, cursor: 'pointer', marginTop: '4px' }}
              >
                Save
              </button>
            </div>
          </div>
        )}
      </HRModal>

      {/* Quick Field Edit Modal */}
      <HRModal
        open={Boolean(editField)}
        maxWidth={editField === 'bank' ? '640px' : '360px'}
        title={
          editField === 'branch'
            ? 'Edit Branch'
            : editField === 'caller'
            ? 'Edit Role / Type'
            : editField === 'timing'
            ? 'Edit Timing Template'
            : editField === 'bank'
            ? 'Bank Details'
            : 'Edit Rule Template'
        }
        onClose={() => setEditField(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {editField === 'bank' ? (
            <div style={{ display: 'grid', gridTemplateColumns: '200px 1fr', gap: '20px', alignItems: 'start' }}>
              {/* Left: QR Code + UPI ID */}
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
                          aria-label="Copy UPI ID"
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
                    <input
                      value={bankForm.account_holder_name}
                      onChange={(e) => setBankForm((p) => ({ ...p, account_holder_name: e.target.value }))}
                      placeholder="Holder Name"
                      style={{ width: '100%', background: '#1E1E1E', border: '1px solid rgba(255,255,255,0.12)', color: '#FFFFFF', borderRadius: '10px', padding: '8px 10px', fontSize: '13px', outline: 'none' }}
                    />
                  ) : (
                    <div style={{ fontSize: '14px', fontWeight: 600, color: '#FFFFFF' }}>{bankForm.account_holder_name || '--'}</div>
                  )}
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', color: '#888', marginBottom: '4px' }}>Bank Name</label>
                  {bankEditMode ? (
                    <input
                      value={bankForm.bank_name}
                      onChange={(e) => setBankForm((p) => ({ ...p, bank_name: e.target.value }))}
                      placeholder="Bank Name"
                      style={{ width: '100%', background: '#1E1E1E', border: '1px solid rgba(255,255,255,0.12)', color: '#FFFFFF', borderRadius: '10px', padding: '8px 10px', fontSize: '13px', outline: 'none' }}
                    />
                  ) : (
                    <div style={{ fontSize: '14px', fontWeight: 600, color: '#FFFFFF' }}>{bankForm.bank_name || '--'}</div>
                  )}
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', color: '#888', marginBottom: '4px' }}>IFSC Code</label>
                  {bankEditMode ? (
                    <input
                      value={bankForm.ifsc_code}
                      onChange={(e) => setBankForm((p) => ({ ...p, ifsc_code: e.target.value }))}
                      placeholder="IFSC Code"
                      style={{ width: '100%', background: '#1E1E1E', border: '1px solid rgba(255,255,255,0.12)', color: '#FFFFFF', borderRadius: '10px', padding: '8px 10px', fontSize: '13px', outline: 'none' }}
                    />
                  ) : (
                    <div style={{ fontSize: '14px', fontWeight: 600, color: '#FFFFFF' }}>{bankForm.ifsc_code || '--'}</div>
                  )}
                </div>
                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={{ display: 'block', fontSize: '11px', color: '#888', marginBottom: '4px' }}>Account Number</label>
                  {bankEditMode ? (
                    <input
                      value={bankForm.account_number}
                      onChange={(e) => setBankForm((p) => ({ ...p, account_number: e.target.value }))}
                      placeholder="Account Number"
                      style={{ width: '100%', background: '#1E1E1E', border: '1px solid rgba(255,255,255,0.12)', color: '#FFFFFF', borderRadius: '10px', padding: '8px 10px', fontSize: '13px', outline: 'none' }}
                    />
                  ) : (
                    <div style={{ fontSize: '14px', fontWeight: 600, color: '#FFFFFF', letterSpacing: '0.5px' }}>{bankForm.account_number || '--'}</div>
                  )}
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', color: '#888', marginBottom: '4px' }}>Branch City</label>
                  {bankEditMode ? (
                    <input
                      value={bankForm.branch_city}
                      onChange={(e) => setBankForm((p) => ({ ...p, branch_city: e.target.value }))}
                      placeholder="City"
                      style={{ width: '100%', background: '#1E1E1E', border: '1px solid rgba(255,255,255,0.12)', color: '#FFFFFF', borderRadius: '10px', padding: '8px 10px', fontSize: '13px', outline: 'none' }}
                    />
                  ) : (
                    <div style={{ fontSize: '14px', fontWeight: 500, color: '#A3A3A3' }}>{bankForm.branch_city || '--'}</div>
                  )}
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', color: '#888', marginBottom: '4px' }}>Branch State</label>
                  {bankEditMode ? (
                    <input
                      value={bankForm.branch_state}
                      onChange={(e) => setBankForm((p) => ({ ...p, branch_state: e.target.value }))}
                      placeholder="State"
                      style={{ width: '100%', background: '#1E1E1E', border: '1px solid rgba(255,255,255,0.12)', color: '#FFFFFF', borderRadius: '10px', padding: '8px 10px', fontSize: '13px', outline: 'none' }}
                    />
                  ) : (
                    <div style={{ fontSize: '14px', fontWeight: 500, color: '#A3A3A3' }}>{bankForm.branch_state || '--'}</div>
                  )}
                </div>
                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={{ display: 'block', fontSize: '11px', color: '#888', marginBottom: '4px' }}>Branch Pincode</label>
                  {bankEditMode ? (
                    <input
                      value={bankForm.branch_pincode}
                      onChange={(e) => setBankForm((p) => ({ ...p, branch_pincode: e.target.value }))}
                      placeholder="Pincode"
                      style={{ width: '100%', background: '#1E1E1E', border: '1px solid rgba(255,255,255,0.12)', color: '#FFFFFF', borderRadius: '10px', padding: '8px 10px', fontSize: '13px', outline: 'none' }}
                    />
                  ) : (
                    <div style={{ fontSize: '14px', fontWeight: 500, color: '#A3A3A3' }}>{bankForm.branch_pincode || '--'}</div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <CustomSelect
              value={editValue}
              options={
                editField === 'branch'
                  ? [
                      { value: 'Branch A', label: 'Branch A' },
                      { value: 'Branch B', label: 'Branch B' },
                    ]
                  : editField === 'caller'
                  ? [
                      { value: 'false', label: 'Non-Caller' },
                      { value: 'true', label: 'Caller' },
                    ]
                  : editField === 'timing'
                  ? [{ value: '', label: 'None' }, ...allTimings.map((t) => ({ value: t.id, label: t.name }))]
                  : [{ value: '', label: 'None' }, ...allRules.map((r) => ({ value: r.id, label: r.name }))]
              }
              onChange={setEditValue}
            />
          )}

          {editField === 'bank' && !bankEditMode ? (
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
              onClick={saveFieldEdit}
              style={{ background: '#FFFFFF', color: '#000', border: 'none', padding: '11px', borderRadius: '12px', fontSize: '14px', fontWeight: 600, cursor: 'pointer' }}
            >
              Save
            </button>
          )}
        </div>
      </HRModal>

      <Footer />
      <div className="bottom-left-pattern" />
    </main>
  );
}
