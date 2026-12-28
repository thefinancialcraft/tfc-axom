'use client';

import React from 'react';
import { createPortal } from 'react-dom';
import { X, ChevronDown, Check, Clock, Calendar, ChevronLeft, ChevronRight, Search } from 'lucide-react';

export interface EmployeeProfile {
  user_id: string;
  user_name: string | null;
  employee_id: string | null;
  branch: string | null;
  role: string | null;
  is_caller: boolean;
  atn_mode: string | null;
  in_hand_salary: number | null;
}

export const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatTime(iso: string | null): string {
  if (!iso) return '--:--';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
}

export function formatINR(v: number): string {
  return `₹${Math.round(v).toLocaleString('en-IN')}`;
}

export function CustomSelect({
  value,
  options,
  onChange,
  compact = false,
  align = 'left',
}: {
  value: string;
  options: Array<{ value: string; label: string }>;
  onChange: (val: string) => void;
  compact?: boolean;
  align?: 'left' | 'right';
}) {
  const [open, setOpen] = React.useState(false);
  const selectedLabel = options.find((o) => o.value === value)?.label || value || 'Select';

  return (
    <div style={{ position: 'relative', display: compact ? 'inline-block' : 'block', width: compact ? 'auto' : '100%' }}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        style={{
          width: compact ? 'auto' : '100%',
          minWidth: compact ? '106px' : undefined,
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
          background: '#1E1E1E',
          border: '1px solid rgba(255, 255, 255, 0.1)',
          color: '#FFFFFF',
          borderRadius: compact ? '10px' : '12px',
          padding: compact ? '5px 10px' : '10px 14px',
          fontSize: compact ? '12px' : '14px',
          fontWeight: 500,
          cursor: 'pointer',
        }}
      >
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{selectedLabel}</span>
        <ChevronDown
          size={compact ? 12 : 15}
          color="#888"
          style={{
            flexShrink: 0,
            transform: open ? 'rotate(180deg)' : 'rotate(0deg)',
            transition: 'transform 0.2s ease',
          }}
        />
      </button>

      {open && (
        <>
          <div onClick={() => setOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 99998 }} />
          <div
            style={{
              position: 'absolute',
              top: 'calc(100% + 6px)',
              left: align === 'left' ? 0 : undefined,
              right: align === 'right' ? 0 : undefined,
              minWidth: compact ? '130px' : '100%',
              background: '#1E1E1E',
              border: '1px solid rgba(255, 255, 255, 0.12)',
              borderRadius: '14px',
              padding: '6px',
              boxShadow: '0 12px 32px rgba(0, 0, 0, 0.5)',
              zIndex: 99999,
              display: 'flex',
              flexDirection: 'column',
              gap: '2px',
              maxHeight: '220px',
              overflowY: 'auto',
            }}
          >
            {options.map((opt) => {
              const isSel = opt.value === value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '8px',
                    padding: compact ? '7px 10px' : '9px 12px',
                    borderRadius: '10px',
                    border: 'none',
                    background: isSel ? 'rgba(255,255,255,0.08)' : 'transparent',
                    color: isSel ? '#FFFFFF' : '#A3A3A3',
                    fontSize: compact ? '12px' : '13px',
                    fontWeight: isSel ? 600 : 400,
                    cursor: 'pointer',
                    textAlign: 'left',
                  }}
                >
                  <span>{opt.label}</span>
                  {isSel && <Check size={13} color="#4ADE80" />}
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

export function CustomTimePicker({
  value,
  onChange,
}: {
  value: string; // "HH:mm"
  onChange: (val: string) => void;
}) {
  const [open, setOpen] = React.useState(false);

  const [hh, mm] = (value || '09:30').split(':').map((x) => Number(x) || 0);
  const ampm = hh >= 12 ? 'PM' : 'AM';
  const h12 = hh % 12 || 12;

  const setTime = (newH12: number, newMin: number, newAmPm: 'AM' | 'PM') => {
    let h24 = newH12 % 12;
    if (newAmPm === 'PM') h24 += 12;
    onChange(`${String(h24).padStart(2, '0')}:${String(newMin).padStart(2, '0')}`);
  };

  return (
    <div style={{ position: 'relative', width: '100%' }}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        style={{
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
          background: '#1E1E1E',
          border: '1px solid rgba(255,255,255,0.1)',
          color: '#FFFFFF',
          borderRadius: '10px',
          padding: '8px 12px',
          fontSize: '13px',
          fontWeight: 500,
          cursor: 'pointer',
        }}
      >
        <span>{String(h12).padStart(2, '0')}:{String(mm).padStart(2, '0')} {ampm}</span>
        <Clock size={14} color="#888" />
      </button>

      {open && (
        <>
          <div onClick={() => setOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 99998 }} />
          <div
            style={{
              position: 'absolute',
              top: 'calc(100% + 6px)',
              left: 0,
              width: '220px',
              background: '#1E1E1E',
              border: '1px solid rgba(255,255,255,0.12)',
              borderRadius: '14px',
              padding: '12px',
              boxShadow: '0 12px 32px rgba(0,0,0,0.55)',
              zIndex: 99999,
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
            }}
          >
            {/* AM / PM */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
              {(['AM', 'PM'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setTime(h12, mm, p)}
                  style={{
                    padding: '6px',
                    borderRadius: '8px',
                    border: 'none',
                    background: ampm === p ? '#FFFFFF' : 'rgba(255,255,255,0.06)',
                    color: ampm === p ? '#000000' : '#A3A3A3',
                    fontSize: '12px',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  {p}
                </button>
              ))}
            </div>

            {/* Hours 1-12 */}
            <div>
              <div style={{ fontSize: '10px', color: '#888', marginBottom: '4px' }}>Hour</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: '4px' }}>
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((h) => (
                  <button
                    key={h}
                    type="button"
                    onClick={() => setTime(h, mm, ampm)}
                    style={{
                      padding: '5px 0',
                      borderRadius: '6px',
                      border: 'none',
                      background: h12 === h ? '#FFFFFF' : 'rgba(255,255,255,0.05)',
                      color: h12 === h ? '#000000' : '#FFFFFF',
                      fontSize: '11px',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    {String(h).padStart(2, '0')}
                  </button>
                ))}
              </div>
            </div>

            {/* Minutes 00-55 */}
            <div>
              <div style={{ fontSize: '10px', color: '#888', marginBottom: '4px' }}>Minute</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: '4px' }}>
                {[0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      setTime(h12, m, ampm);
                      setOpen(false);
                    }}
                    style={{
                      padding: '5px 0',
                      borderRadius: '6px',
                      border: 'none',
                      background: mm === m ? '#FFFFFF' : 'rgba(255,255,255,0.05)',
                      color: mm === m ? '#000000' : '#FFFFFF',
                      fontSize: '11px',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    {String(m).padStart(2, '0')}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export function CustomDatePicker({
  value,
  onChange,
}: {
  value: string; // "YYYY-MM-DD"
  onChange: (val: string) => void;
}) {
  const [open, setOpen] = React.useState(false);
  const parsed = value ? new Date(`${value}T00:00:00`) : new Date();
  const [viewYear, setViewYear] = React.useState(parsed.getFullYear());
  const [viewMonth, setViewMonth] = React.useState(parsed.getMonth());

  const pad = (n: number) => String(n).padStart(2, '0');
  const firstDay = new Date(viewYear, viewMonth, 1).getDay();
  const startOffset = (firstDay + 6) % 7;
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const cells: Array<{ day: number | null; iso?: string }> = [];
  for (let i = 0; i < startOffset; i++) cells.push({ day: null });
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({ day: d, iso: `${viewYear}-${pad(viewMonth + 1)}-${pad(d)}` });
  }

  const display = value
    ? `${pad(parsed.getDate())} ${SHORT_MONTHS[parsed.getMonth()]} ${parsed.getFullYear()}`
    : 'Select Date';

  return (
    <div style={{ position: 'relative', width: '100%' }}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        style={{
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
          background: '#1E1E1E',
          border: '1px solid rgba(255,255,255,0.1)',
          color: '#FFFFFF',
          borderRadius: '12px',
          padding: '10px 14px',
          fontSize: '13px',
          fontWeight: 500,
          cursor: 'pointer',
        }}
      >
        <span>{display}</span>
        <Calendar size={14} color="#888" />
      </button>

      {open && (
        <>
          <div onClick={() => setOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 99998 }} />
          <div
            style={{
              position: 'absolute',
              bottom: 'calc(100% + 6px)',
              left: 0,
              width: '260px',
              background: '#1E1E1E',
              border: '1px solid rgba(255,255,255,0.12)',
              borderRadius: '16px',
              padding: '14px',
              boxShadow: '0 12px 32px rgba(0,0,0,0.55)',
              zIndex: 99999,
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <button
                type="button"
                onClick={() => {
                  if (viewMonth === 0) {
                    setViewMonth(11);
                    setViewYear((y) => y - 1);
                  } else setViewMonth((m) => m - 1);
                }}
                style={{ background: 'transparent', border: '1px solid rgba(255,255,255,0.25)', color: '#FFF', width: '24px', height: '24px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
              >
                <ChevronLeft size={12} />
              </button>
              <span style={{ fontSize: '13px', fontWeight: 600, color: '#FFFFFF' }}>
                {SHORT_MONTHS[viewMonth]} {viewYear}
              </span>
              <button
                type="button"
                onClick={() => {
                  if (viewMonth === 11) {
                    setViewMonth(0);
                    setViewYear((y) => y + 1);
                  } else setViewMonth((m) => m + 1);
                }}
                style={{ background: 'transparent', border: '1px solid rgba(255,255,255,0.25)', color: '#FFF', width: '24px', height: '24px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
              >
                <ChevronRight size={12} />
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '4px', textAlign: 'center' }}>
              {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((w) => (
                <span key={w} style={{ fontSize: '10px', color: '#777' }}>{w}</span>
              ))}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '4px', justifyItems: 'center' }}>
              {cells.map((c, idx) => {
                if (!c.day || !c.iso) return <div key={idx} style={{ width: '28px', height: '28px' }} />;
                const isSel = c.iso === value;
                return (
                  <button
                    key={c.iso}
                    type="button"
                    onClick={() => {
                      onChange(c.iso!);
                      setOpen(false);
                    }}
                    style={{
                      width: '28px',
                      height: '28px',
                      borderRadius: '50%',
                      border: 'none',
                      background: isSel ? '#FFFFFF' : 'rgba(255,255,255,0.05)',
                      color: isSel ? '#000000' : '#FFFFFF',
                      fontSize: '11px',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    {c.day}
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export function HRModal({
  open,
  title,
  onClose,
  maxWidth = '360px',
  closeOnBackdrop = true,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  maxWidth?: string;
  closeOnBackdrop?: boolean;
  children: React.ReactNode;
}) {
  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      onClick={closeOnBackdrop ? onClose : undefined}
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.8)',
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
          maxWidth,
          backgroundColor: '#242424',
          border: '1px solid rgba(255, 255, 255, 0.08)',
          borderRadius: '22px',
          padding: '20px',
          display: 'flex',
          flexDirection: 'column',
          gap: '14px',
          overflow: 'visible',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ margin: 0, fontSize: '17px', fontWeight: 600, color: '#FFFFFF' }}>{title}</h3>
          <button
            type="button"
            onClick={onClose}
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
            <X size={15} />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body
  );
}

export type TargetScope = 'everyone' | 'branch' | 'user';

export function resolveScopeTargets(
  employees: EmployeeProfile[],
  scope: TargetScope,
  branch: string,
  userId: string
): EmployeeProfile[] {
  if (scope === 'everyone') return employees;
  if (scope === 'branch') return employees.filter((e) => (e.branch || '') === branch);
  const selectedIds = new Set(userId.split(',').map((s) => s.trim()).filter(Boolean));
  return employees.filter((e) => selectedIds.has(e.user_id));
}

export function ScopeSelector({
  employees,
  scope,
  onScopeChange,
  branch,
  onBranchChange,
  userId,
  onUserChange,
}: {
  employees: EmployeeProfile[];
  scope: TargetScope;
  onScopeChange: (s: TargetScope) => void;
  branch: string;
  onBranchChange: (b: string) => void;
  userId: string;
  onUserChange: (u: string) => void;
}) {
  const [userMenuOpen, setUserMenuOpen] = React.useState(false);
  const [userSearch, setUserSearch] = React.useState('');

  const selectedIds = React.useMemo(
    () => new Set(userId.split(',').map((s) => s.trim()).filter(Boolean)),
    [userId]
  );

  const filteredUsers = React.useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return employees;
    return employees.filter(
      (e) =>
        (e.user_name || '').toLowerCase().includes(q) ||
        (e.employee_id || '').toLowerCase().includes(q)
    );
  }, [employees, userSearch]);

  const toggleUserId = (id: string) => {
    const next = new Set(selectedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onUserChange(Array.from(next).join(','));
  };

  const count = resolveScopeTargets(employees, scope, branch, userId).length;

  const userBtnLabel =
    selectedIds.size === 0
      ? 'Select Employees'
      : selectedIds.size === 1
      ? employees.find((e) => selectedIds.has(e.user_id))?.user_name || '1 Selected'
      : `${selectedIds.size} Employees Selected`;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ fontSize: '11px', color: '#888', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
          Apply To
        </span>
        <span style={{ fontSize: '11px', color: '#4ADE80', fontWeight: 600 }}>
          {count} {count === 1 ? 'Employee' : 'Employees'}
        </span>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '6px', background: '#1A1A1A', padding: '4px', borderRadius: '12px' }}>
        {(
          [
            { id: 'everyone', label: 'Everyone' },
            { id: 'branch', label: 'Branch' },
            { id: 'user', label: 'User' },
          ] as const
        ).map((opt) => {
          const active = scope === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onScopeChange(opt.id)}
              style={{
                padding: '7px 10px',
                borderRadius: '9px',
                border: 'none',
                background: active ? '#FFFFFF' : 'transparent',
                color: active ? '#000000' : '#888',
                fontSize: '12px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {scope === 'branch' && (
        <CustomSelect
          value={branch}
          options={[
            { value: 'Branch A', label: 'Branch A' },
            { value: 'Branch B', label: 'Branch B' },
          ]}
          onChange={onBranchChange}
        />
      )}

      {scope === 'user' && (
        <div style={{ position: 'relative', width: '100%' }}>
          <button
            type="button"
            onClick={() => setUserMenuOpen((o) => !o)}
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
              background: '#1E1E1E',
              border: '1px solid rgba(255,255,255,0.1)',
              color: '#FFFFFF',
              borderRadius: '12px',
              padding: '10px 14px',
              fontSize: '13px',
              fontWeight: 500,
              cursor: 'pointer',
            }}
          >
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {userBtnLabel}
            </span>
            <ChevronDown
              size={15}
              color="#888"
              style={{
                flexShrink: 0,
                transform: userMenuOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                transition: 'transform 0.2s ease',
              }}
            />
          </button>

          {userMenuOpen && (
            <>
              <div onClick={() => setUserMenuOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 99998 }} />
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
                  gap: '8px',
                }}
              >
                {/* Search Box */}
                <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                  <Search size={13} color="#888" style={{ position: 'absolute', left: '10px', pointerEvents: 'none' }} />
                  <input
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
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

                {/* Select All / Clear */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0 4px', fontSize: '11px' }}>
                  <button
                    type="button"
                    onClick={() => onUserChange(filteredUsers.map((e) => e.user_id).join(','))}
                    style={{ background: 'transparent', border: 'none', color: '#4ADE80', cursor: 'pointer', padding: 0, fontWeight: 600 }}
                  >
                    Select All
                  </button>
                  <button
                    type="button"
                    onClick={() => onUserChange('')}
                    style={{ background: 'transparent', border: 'none', color: '#888', cursor: 'pointer', padding: 0 }}
                  >
                    Clear
                  </button>
                </div>

                {/* Multi-Select Checkbox List */}
                <div style={{ maxHeight: '180px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '2px' }}>
                  {filteredUsers.length === 0 ? (
                    <div style={{ padding: '10px', textAlign: 'center', fontSize: '12px', color: '#888' }}>No Employees</div>
                  ) : (
                    filteredUsers.map((e) => {
                      const checked = selectedIds.has(e.user_id);
                      return (
                        <button
                          key={e.user_id}
                          type="button"
                          onClick={() => toggleUserId(e.user_id)}
                          style={{
                            width: '100%',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '10px',
                            padding: '7px 8px',
                            borderRadius: '9px',
                            border: 'none',
                            background: checked ? 'rgba(255,255,255,0.07)' : 'transparent',
                            color: '#FFFFFF',
                            cursor: 'pointer',
                            textAlign: 'left',
                          }}
                        >
                          <span
                            style={{
                              width: '16px',
                              height: '16px',
                              borderRadius: '5px',
                              border: checked ? 'none' : '1px solid rgba(255,255,255,0.25)',
                              background: checked ? '#FFFFFF' : 'transparent',
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              flexShrink: 0,
                            }}
                          >
                            {checked && <Check size={11} color="#000000" strokeWidth={3} />}
                          </span>
                          <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                            <span style={{ fontSize: '13px', fontWeight: checked ? 600 : 400, color: '#FFFFFF', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {e.user_name || '--'}
                            </span>
                            {e.employee_id && (
                              <span style={{ fontSize: '10px', color: '#888' }}>{e.employee_id}</span>
                            )}
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

export function SubTabBar({
  tabs,
  active,
  onChange,
  action,
}: {
  tabs: Array<{ id: string; label: string; icon?: React.ReactNode; iconOnly?: boolean }>;
  active: string;
  onChange: (id: string) => void;
  action?: React.ReactNode;
}) {
  const btnRefs = React.useRef<Record<string, HTMLButtonElement | null>>({});
  const [slider, setSlider] = React.useState<{ left: number; width: number }>({ left: 4, width: 0 });

  React.useLayoutEffect(() => {
    const el = btnRefs.current[active];
    if (el) {
      setSlider({ left: el.offsetLeft, width: el.offsetWidth });
    }
  }, [active, tabs]);

  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
      <div
        style={{
          position: 'relative',
          display: 'flex',
          alignItems: 'center',
          gap: '4px',
          background: 'transparent',
          padding: '4px',
          borderRadius: '14px',
          border: 'none',
        }}
      >
        {slider.width > 0 && (
          <div
            style={{
              position: 'absolute',
              top: '4px',
              bottom: '4px',
              left: `${slider.left}px`,
              width: `${slider.width}px`,
              background: '#363636',
              borderRadius: '10px',
              transition: 'left 0.28s cubic-bezier(0.22, 1, 0.36, 1), width 0.28s cubic-bezier(0.22, 1, 0.36, 1)',
              zIndex: 0,
              pointerEvents: 'none',
            }}
          />
        )}
        {tabs.map((t) => {
          const isAct = active === t.id;
          return (
            <button
              key={t.id}
              ref={(node) => {
                btnRefs.current[t.id] = node;
              }}
              type="button"
              title={t.label}
              aria-label={t.label}
              onClick={() => onChange(t.id)}
              style={{
                position: 'relative',
                zIndex: 1,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                padding: t.iconOnly ? '8px 12px' : '7px 14px',
                borderRadius: '10px',
                border: 'none',
                background: 'transparent',
                color: isAct ? '#FFFFFF' : '#888',
                fontSize: '13px',
                fontWeight: isAct ? 600 : 500,
                cursor: 'pointer',
                transition: 'color 0.22s ease',
              }}
            >
              {t.icon}
              {!t.iconOnly && t.label}
            </button>
          );
        })}
      </div>
      {action}
    </div>
  );
}
