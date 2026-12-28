'use client';

import React, { useEffect, useState, useMemo } from 'react';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import { supabase } from '@/lib/supabase';
import { ChevronLeft, ChevronRight, ChevronDown, Search, Check } from 'lucide-react';
import { EmployeeProfile, SHORT_MONTHS } from './types';

export interface HRShellContext {
  employees: EmployeeProfile[];
  selectedYear: number;
  selectedMonthIdx: number;
  loading: boolean;
  onSaved: (msg: string) => void;
  filterControls: React.ReactNode;
  monthPickerControl: React.ReactNode;
}

export default function HRAttendanceShell({
  title,
  showMonthPicker = true,
  inlineFilters = false,
  children,
}: {
  title: string;
  showMonthPicker?: boolean;
  inlineFilters?: boolean;
  children: (ctx: HRShellContext) => React.ReactNode;
}) {
  const now = new Date();
  const [selectedYear, setSelectedYear] = useState<number>(now.getFullYear());
  const [selectedMonthIdx, setSelectedMonthIdx] = useState<number>(now.getMonth());
  const [branchFilter, setBranchFilter] = useState<string>('All');
  const [branchMenuOpen, setBranchMenuOpen] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [employees, setEmployees] = useState<EmployeeProfile[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [savingMsg, setSavingMsg] = useState<string | null>(null);

  const flashSaved = (msg: string) => {
    setSavingMsg(msg);
    setTimeout(() => setSavingMsg(null), 2200);
  };

  useEffect(() => {
    let active = true;
    async function loadEmployees() {
      setLoading(true);
      const { data } = await supabase
        .from('user_profiles')
        .select('user_id, user_name, employee_id, branch, role, is_caller, atn_mode, in_hand_salary')
        .order('user_name', { ascending: true });
      if (active) {
        setEmployees((data as EmployeeProfile[]) || []);
        setLoading(false);
      }
    }
    loadEmployees();
    return () => {
      active = false;
    };
  }, []);

  const filteredEmployees = useMemo(() => {
    return employees.filter((e) => {
      if (branchFilter !== 'All' && (e.branch || '') !== branchFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const name = (e.user_name || '').toLowerCase();
        const empId = (e.employee_id || '').toLowerCase();
        if (!name.includes(q) && !empId.includes(q)) return false;
      }
      return true;
    });
  }, [employees, branchFilter, searchQuery]);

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

  const monthPickerNode = (
    <div style={{ display: 'flex', alignItems: 'center' }}>
      <button
        onClick={handlePrevMonth}
        style={{
          background: 'transparent',
          border: '1px solid rgba(255,255,255,0.4)',
          color: '#FFFFFF',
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
      <span style={{ color: '#FFFFFF', fontSize: '14px', fontWeight: 500, minWidth: '64px', textAlign: 'center', marginLeft: '10px' }}>
        {SHORT_MONTHS[selectedMonthIdx]} {String(selectedYear).slice(-2)}
      </span>
      <div
        style={{
          width: isCurrentMonth ? '0px' : '32px',
          marginLeft: isCurrentMonth ? '0px' : '10px',
          opacity: isCurrentMonth ? 0 : 1,
          overflow: 'hidden',
          transition: 'all 0.3s ease',
          display: 'flex',
        }}
      >
        <button
          onClick={handleNextMonth}
          style={{
            background: 'transparent',
            border: '1px solid rgba(255,255,255,0.4)',
            color: '#FFFFFF',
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

  const monthPicker = showMonthPicker ? monthPickerNode : undefined;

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
        .hr-wrap {
          width: 100%;
          padding: 0 24px;
          display: flex;
          flex-direction: column;
          gap: 20px;
        }
        .hr-kpi-grid {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 16px;
        }
        .hr-table-box {
          background-color: #262626;
          border-radius: 16px;
          overflow: hidden;
          border: 1px solid rgba(255, 255, 255, 0.05);
        }
        .hr-table-scroll {
          width: 100%;
          overflow-x: auto;
        }
        .hr-table {
          width: 100%;
          border-collapse: collapse;
          min-width: 700px;
          text-align: left;
        }
        .hr-table thead tr {
          background-color: rgba(255, 255, 255, 0.02);
          border-bottom: 1px solid rgba(255, 255, 255, 0.05);
        }
        .hr-table th {
          padding: 14px 16px;
          color: #888;
          font-size: 13px;
          font-weight: 500;
          white-space: nowrap;
        }
        .hr-table td {
          padding: 14px 16px;
          font-size: 14px;
          color: #A3A3A3;
          border-bottom: 1px solid rgba(255, 255, 255, 0.05);
          white-space: nowrap;
        }
        .hr-table tbody tr:last-child td {
          border-bottom: none;
        }
        .hr-input {
          background: rgba(255, 255, 255, 0.05);
          border: 1px solid rgba(255, 255, 255, 0.1);
          color: #FFFFFF;
          border-radius: 10px;
          padding: 8px 12px;
          font-size: 13px;
          outline: none;
        }
        .hr-input option {
          background: #1E1E1E;
          color: #FFFFFF;
        }
        @media (max-width: 960px) {
          .hr-kpi-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }
      `}</style>

      <Header category="H.R & Management • Attendance" title={title} actionButton={monthPicker} />

      <div className="hr-wrap">
        {(() => {
          const filterControls = (
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                <Search size={14} color="#888" style={{ position: 'absolute', left: '10px' }} />
                <input
                  className="hr-input"
                  placeholder="Search Employee"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  style={{ paddingLeft: '30px', width: '180px' }}
                />
              </div>

              {/* Custom Branch Dropdown */}
              <div style={{ position: 'relative' }}>
                <button
                  type="button"
                  onClick={() => setBranchMenuOpen((o) => !o)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                    minWidth: '140px',
                    background: '#262626',
                    border: '1px solid rgba(255, 255, 255, 0.1)',
                    color: '#FFFFFF',
                    borderRadius: '12px',
                    padding: '8px 14px',
                    fontSize: '13px',
                    fontWeight: 500,
                    cursor: 'pointer',
                  }}
                >
                  <span>{branchFilter === 'All' ? 'All Branches' : branchFilter}</span>
                  <ChevronDown
                    size={14}
                    color="#888"
                    style={{
                      transform: branchMenuOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                      transition: 'transform 0.2s ease',
                    }}
                  />
                </button>

                {branchMenuOpen && (
                  <>
                    <div
                      onClick={() => setBranchMenuOpen(false)}
                      style={{ position: 'fixed', inset: 0, zIndex: 40 }}
                    />
                    <div
                      style={{
                        position: 'absolute',
                        top: 'calc(100% + 6px)',
                        left: 0,
                        minWidth: '160px',
                        background: '#1E1E1E',
                        border: '1px solid rgba(255, 255, 255, 0.1)',
                        borderRadius: '14px',
                        padding: '6px',
                        boxShadow: '0 12px 32px rgba(0, 0, 0, 0.45)',
                        zIndex: 50,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '2px',
                      }}
                    >
                      {[
                        { value: 'All', label: 'All Branches' },
                        { value: 'Branch A', label: 'Branch A' },
                        { value: 'Branch B', label: 'Branch B' },
                      ].map((opt) => {
                        const selected = branchFilter === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => {
                              setBranchFilter(opt.value);
                              setBranchMenuOpen(false);
                            }}
                            style={{
                              width: '100%',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              padding: '8px 12px',
                              borderRadius: '10px',
                              border: 'none',
                              background: selected ? 'rgba(255,255,255,0.08)' : 'transparent',
                              color: selected ? '#FFFFFF' : '#A3A3A3',
                              fontSize: '13px',
                              fontWeight: selected ? 600 : 400,
                              cursor: 'pointer',
                              textAlign: 'left',
                            }}
                          >
                            <span>{opt.label}</span>
                            {selected && <Check size={14} color="#4ADE80" />}
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            </div>
          );

          return (
            <>
              {!inlineFilters && (
                <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  {savingMsg && (
                    <span style={{ fontSize: '12px', color: '#4ADE80', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '4px', marginRight: 'auto' }}>
                      <Check size={14} /> {savingMsg}
                    </span>
                  )}
                  {filterControls}
                </div>
              )}

              {inlineFilters && savingMsg && (
                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <span style={{ fontSize: '12px', color: '#4ADE80', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                    <Check size={14} /> {savingMsg}
                  </span>
                </div>
              )}

              {children({
                employees: filteredEmployees,
                selectedYear,
                selectedMonthIdx,
                loading,
                onSaved: flashSaved,
                filterControls,
                monthPickerControl: monthPickerNode,
              })}
            </>
          );
        })()}
      </div>

      <Footer />
      <div className="bottom-left-pattern" />
    </main>
  );
}
