'use client';

import React, { useEffect, useState, useMemo } from 'react';
import { supabase } from '@/lib/supabase';
import { Plus, Check } from 'lucide-react';
import { HRModal, CustomDatePicker, MONTH_NAMES, SHORT_MONTHS } from './types';

export interface HolidayTemplateRow {
  id: string;
  name: string;
  month: string;
  year: number;
  branch: string | null;
  include_sundays?: boolean;
  include_occasions?: boolean;
  custom_dates_enabled?: boolean;
}

interface HolidayEntry {
  date: string; // YYYY-MM-DD
  occasion: string;
  source: 'sunday' | 'occasion' | 'custom';
  is_active: boolean;
}

// Standard Indian Public Holidays (Google Calendar India Holidays mirror)
const INDIAN_PUBLIC_HOLIDAYS: Record<string, Array<{ day: number; occasion: string }>> = {
  January: [
    { day: 1, occasion: "New Year's Day" },
    { day: 14, occasion: 'Makar Sankranti' },
    { day: 26, occasion: 'Republic Day' },
  ],
  February: [{ day: 15, occasion: 'Maha Shivaratri' }],
  March: [
    { day: 4, occasion: 'Holi' },
    { day: 21, occasion: 'Eid-ul-Fitr' },
    { day: 26, occasion: 'Ram Navami' },
  ],
  April: [
    { day: 3, occasion: 'Good Friday' },
    { day: 14, occasion: 'Ambedkar Jayanti' },
  ],
  May: [{ day: 1, occasion: 'Labour Day' }],
  June: [{ day: 27, occasion: 'Muharram' }],
  July: [],
  August: [
    { day: 15, occasion: 'Independence Day' },
    { day: 28, occasion: 'Raksha Bandhan' },
  ],
  September: [
    { day: 4, occasion: 'Janmashtami' },
    { day: 14, occasion: 'Ganesh Chaturthi' },
  ],
  October: [
    { day: 2, occasion: 'Gandhi Jayanti' },
    { day: 20, occasion: 'Dussehra' },
  ],
  November: [
    { day: 8, occasion: 'Diwali' },
    { day: 24, occasion: 'Guru Nanak Jayanti' },
  ],
  December: [{ day: 25, occasion: 'Christmas' }],
};

export default function HolidayTemplateEditorModal({
  template,
  onClose,
  onSaved,
}: {
  template: HolidayTemplateRow | null;
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const [entries, setEntries] = useState<HolidayEntry[]>([]);
  const [includeSundays, setIncludeSundays] = useState(false);
  const [includeOccasions, setIncludeOccasions] = useState(false);
  const [customMode, setCustomMode] = useState(false);
  const [customOccasion, setCustomOccasion] = useState('Custom Off');
  const [customDateVal, setCustomDateVal] = useState('');
  const [saving, setSaving] = useState(false);

  const monthIdx = useMemo(() => {
    if (!template) return new Date().getMonth();
    const idx = MONTH_NAMES.findIndex((m) => m.toLowerCase() === (template.month || '').toLowerCase());
    return idx >= 0 ? idx : new Date().getMonth();
  }, [template]);

  const year = template?.year || new Date().getFullYear();
  const daysInMonth = useMemo(() => new Date(year, monthIdx + 1, 0).getDate(), [year, monthIdx]);
  const pad = (n: number) => String(n).padStart(2, '0');

  // Load saved flags + dates from holiday_templates & holiday_template_dates
  useEffect(() => {
    if (!template) return;
    let active = true;

    async function loadDates() {
      const [tplRes, datesRes] = await Promise.all([
        supabase
          .from('holiday_templates')
          .select('include_sundays, include_occasions, custom_dates_enabled')
          .eq('id', template!.id)
          .maybeSingle(),
        supabase
          .from('holiday_template_dates')
          .select('holiday_date, occasion, source, is_active')
          .eq('template_id', template!.id)
          .order('holiday_date', { ascending: true }),
      ]);

      if (!active) return;

      const loaded: HolidayEntry[] = ((datesRes.data as Array<{ holiday_date: string; occasion: string; source?: string; is_active?: boolean }>) || []).map((d) => ({
        date: d.holiday_date,
        occasion: d.occasion,
        source: (d.source === 'sunday' || d.source === 'occasion' || d.source === 'custom'
          ? d.source
          : d.occasion.toLowerCase() === 'sunday'
          ? 'sunday'
          : 'custom') as 'sunday' | 'occasion' | 'custom',
        is_active: d.is_active !== false,
      }));

      setEntries(loaded);
      setIncludeSundays(Boolean(tplRes.data?.include_sundays));
      setIncludeOccasions(Boolean(tplRes.data?.include_occasions));
      setCustomMode(Boolean(tplRes.data?.custom_dates_enabled));
      setCustomDateVal(`${year}-${pad(monthIdx + 1)}-01`);
    }

    loadDates();
    return () => {
      active = false;
    };
  }, [template]);

  const toggleAllSundays = () => {
    const next = !includeSundays;
    setIncludeSundays(next);
    const sundayDates: HolidayEntry[] = [];
    for (let d = 1; d <= daysInMonth; d++) {
      const dt = new Date(year, monthIdx, d);
      if (dt.getDay() === 0) {
        sundayDates.push({
          date: `${year}-${pad(monthIdx + 1)}-${pad(d)}`,
          occasion: 'Sunday',
          source: 'sunday',
          is_active: true,
        });
      }
    }

    setEntries((prev) => {
      const map = new Map(prev.map((e) => [e.date, e]));
      for (const s of sundayDates) {
        if (next) {
          map.set(s.date, { ...s, is_active: true });
        } else if (map.has(s.date) && map.get(s.date)!.occasion === 'Sunday') {
          map.set(s.date, { ...map.get(s.date)!, is_active: false });
        }
      }
      return Array.from(map.values()).sort((a, b) => a.date.localeCompare(b.date));
    });
  };

  const toggleAllOccasions = async () => {
    const next = !includeOccasions;
    setIncludeOccasions(next);

    const monthName = MONTH_NAMES[monthIdx];
    const preset = INDIAN_PUBLIC_HOLIDAYS[monthName] || [];
    const occasionEntries: HolidayEntry[] = preset
      .filter((p) => p.day <= daysInMonth)
      .map((p) => ({
        date: `${year}-${pad(monthIdx + 1)}-${pad(p.day)}`,
        occasion: p.occasion,
        source: 'occasion',
        is_active: true,
      }));

    setEntries((prev) => {
      const map = new Map(prev.map((e) => [e.date, e]));
      for (const o of occasionEntries) {
        if (next) {
          map.set(o.date, { ...o, is_active: true });
        } else if (map.has(o.date) && map.get(o.date)!.source === 'occasion') {
          map.set(o.date, { ...map.get(o.date)!, is_active: false });
        }
      }
      return Array.from(map.values()).sort((a, b) => a.date.localeCompare(b.date));
    });
  };

  const handleCalendarDayClick = (iso: string) => {
    if (!customMode) return;
    setEntries((prev) => {
      const idx = prev.findIndex((e) => e.date === iso);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...copy[idx], is_active: !copy[idx].is_active };
        return copy;
      }
      return [
        ...prev,
        {
          date: iso,
          occasion: customOccasion.trim() || 'Custom Off',
          source: 'custom' as const,
          is_active: true,
        },
      ].sort((a, b) => a.date.localeCompare(b.date));
    });
  };

  const addCustomDateEntry = () => {
    if (!customDateVal) return;
    setEntries((prev) => {
      const idx = prev.findIndex((e) => e.date === customDateVal);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...copy[idx], occasion: customOccasion.trim() || copy[idx].occasion, is_active: true };
        return copy;
      }
      return [
        ...prev,
        {
          date: customDateVal,
          occasion: customOccasion.trim() || 'Custom Off',
          source: 'custom' as const,
          is_active: true,
        },
      ].sort((a, b) => a.date.localeCompare(b.date));
    });
  };

  const toggleEntryActive = (dateStr: string) => {
    setEntries((prev) =>
      prev.map((e) => (e.date === dateStr ? { ...e, is_active: !e.is_active } : e))
    );
  };

  const handleSave = async () => {
    if (!template) return;
    setSaving(true);
    try {
      await supabase
        .from('holiday_templates')
        .update({
          include_sundays: includeSundays,
          include_occasions: includeOccasions,
          custom_dates_enabled: customMode,
          updated_at: new Date().toISOString(),
        })
        .eq('id', template.id);

      await supabase.from('holiday_template_dates').delete().eq('template_id', template.id);
      if (entries.length > 0) {
        await supabase.from('holiday_template_dates').insert(
          entries.map((e) => ({
            template_id: template.id,
            holiday_date: e.date,
            occasion: e.occasion,
            source: e.source,
            is_active: e.is_active,
          }))
        );
      }
      onSaved('Holiday Template Saved');
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const calendarCells = useMemo(() => {
    const firstDay = new Date(year, monthIdx, 1).getDay();
    const startOffset = (firstDay + 6) % 7;
    const entryMap = new Map(entries.map((e) => [e.date, e]));
    const cells: Array<{ day: number | null; iso?: string; entry?: HolidayEntry }> = [];
    for (let i = 0; i < startOffset; i++) cells.push({ day: null });
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${year}-${pad(monthIdx + 1)}-${pad(d)}`;
      cells.push({ day: d, iso, entry: entryMap.get(iso) });
    }
    return cells;
  }, [year, monthIdx, daysInMonth, entries]);

  return (
    <HRModal
      open={Boolean(template)}
      maxWidth="920px"
      title={`Edit Holiday Template — ${template?.name || ''} (${SHORT_MONTHS[monthIdx]} ${year})`}
      onClose={onClose}
    >
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '16px', alignItems: 'stretch' }}>
        {/* LEFT: Month Calendar */}
        <div style={{ background: '#1C1C1C', border: '1px solid rgba(255,255,255,0.06)', borderRadius: '16px', padding: '14px', height: '310px', display: 'flex', flexDirection: 'column', gap: '10px', overflow: 'hidden' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '14px', fontWeight: 600, color: '#FFFFFF' }}>
              {MONTH_NAMES[monthIdx]} {year}
            </span>
            {customMode && (
              <span style={{ fontSize: '10px', color: '#4ADE80', fontWeight: 600 }}>Pick Dates</span>
            )}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '4px', textAlign: 'center' }}>
            {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((wd) => (
              <span key={wd} style={{ fontSize: '10px', color: '#777' }}>{wd}</span>
            ))}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '5px', justifyItems: 'center' }}>
            {calendarCells.map((c, i) => {
              if (!c.day || !c.iso) {
                return <div key={i} style={{ width: '30px', height: '30px' }} />;
              }
              const isOff = Boolean(c.entry?.is_active);
              return (
                <button
                  key={c.iso}
                  type="button"
                  title={c.entry?.occasion || c.iso}
                  onClick={() => handleCalendarDayClick(c.iso!)}
                  style={{
                    width: '30px',
                    height: '30px',
                    borderRadius: '50%',
                    border: 'none',
                    background: isOff ? '#A855F7' : 'rgba(255,255,255,0.06)',
                    color: '#FFFFFF',
                    fontSize: '11px',
                    fontWeight: 600,
                    cursor: customMode ? 'pointer' : 'default',
                  }}
                >
                  {c.day}
                </button>
              );
            })}
          </div>
        </div>

        {/* CENTER: 3 Clean Custom Checkbox Controls (Sundays, Occasions, Custom Dates) */}
        <div style={{ background: '#1C1C1C', border: '1px solid rgba(255,255,255,0.06)', borderRadius: '16px', padding: '16px', height: '310px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <span style={{ fontSize: '13px', fontWeight: 600, color: '#FFFFFF' }}>Options</span>

          {[
            { label: 'Include All Sundays', checked: includeSundays, onClick: toggleAllSundays },
            { label: 'Include Occasions', checked: includeOccasions, onClick: toggleAllOccasions },
            { label: 'Custom Dates', checked: customMode, onClick: () => setCustomMode((v) => !v) },
          ].map((opt) => (
            <button
              key={opt.label}
              type="button"
              onClick={opt.onClick}
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                padding: '4px 0',
                border: 'none',
                background: 'transparent',
                color: opt.checked ? '#FFFFFF' : '#A3A3A3',
                fontSize: '13px',
                fontWeight: opt.checked ? 600 : 500,
                cursor: 'pointer',
                textAlign: 'left',
              }}
            >
              <span
                style={{
                  width: '18px',
                  height: '18px',
                  borderRadius: '6px',
                  border: opt.checked ? 'none' : '1.5px solid rgba(255,255,255,0.28)',
                  background: opt.checked ? '#FFFFFF' : 'transparent',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                  transition: 'all 0.15s ease',
                }}
              >
                {opt.checked && <Check size={12} color="#000000" strokeWidth={3} />}
              </span>
              <span>{opt.label}</span>
            </button>
          ))}

          {customMode && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <input
                value={customOccasion}
                onChange={(e) => setCustomOccasion(e.target.value)}
                placeholder="Custom Occasion Name"
                style={{
                  width: '100%',
                  background: '#1E1E1E',
                  border: '1px solid rgba(255,255,255,0.12)',
                  color: '#FFFFFF',
                  borderRadius: '10px',
                  padding: '9px 12px',
                  fontSize: '12px',
                  outline: 'none',
                }}
              />
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <div style={{ flex: 1 }}>
                  <CustomDatePicker value={customDateVal} onChange={setCustomDateVal} />
                </div>
                <button
                  type="button"
                  onClick={addCustomDateEntry}
                  title="Add Custom Date"
                  aria-label="Add Custom Date"
                  style={{
                    width: '38px',
                    height: '38px',
                    borderRadius: '10px',
                    border: 'none',
                    background: '#FFFFFF',
                    color: '#000000',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    flexShrink: 0,
                  }}
                >
                  <Plus size={16} />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* RIGHT: Month Offs List with Active / Inactive Toggle */}
        <div style={{ background: '#1C1C1C', border: '1px solid rgba(255,255,255,0.06)', borderRadius: '16px', padding: '14px', height: '310px', display: 'flex', flexDirection: 'column', gap: '10px', overflowY: 'auto' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '13px', fontWeight: 600, color: '#FFFFFF' }}>Month Offs</span>
            <span style={{ fontSize: '11px', color: '#4ADE80', fontWeight: 600 }}>
              {entries.filter((e) => e.is_active).length} Active
            </span>
          </div>

          {entries.length === 0 ? (
            <div style={{ fontSize: '12px', color: '#777', padding: '20px 0', textAlign: 'center' }}>
              No Offs Selected
            </div>
          ) : (
            entries.map((e) => (
              <div
                key={e.date}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '10px',
                  padding: '8px 10px',
                  borderRadius: '10px',
                  background: 'rgba(255,255,255,0.03)',
                  opacity: e.is_active ? 1 : 0.5,
                }}
              >
                <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                  <span style={{ fontSize: '13px', fontWeight: 500, color: '#FFFFFF' }}>{e.occasion}</span>
                  <span style={{ fontSize: '11px', color: '#888' }}>{e.date}</span>
                </div>

                {/* Active / Inactive Toggle Switch */}
                <button
                  type="button"
                  onClick={() => toggleEntryActive(e.date)}
                  aria-label="Toggle Active"
                  style={{
                    width: '40px',
                    height: '22px',
                    borderRadius: '999px',
                    border: 'none',
                    background: e.is_active ? '#4ADE80' : 'rgba(255,255,255,0.15)',
                    position: 'relative',
                    cursor: 'pointer',
                    transition: 'background 0.2s ease',
                    flexShrink: 0,
                  }}
                >
                  <span
                    style={{
                      position: 'absolute',
                      top: '3px',
                      left: e.is_active ? '21px' : '3px',
                      width: '16px',
                      height: '16px',
                      borderRadius: '50%',
                      background: '#FFFFFF',
                      transition: 'left 0.2s ease',
                    }}
                  />
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Footer Save (Centered) */}
      <div style={{ display: 'flex', justifyContent: 'center', gap: '12px', marginTop: '6px' }}>
        <button
          type="button"
          onClick={onClose}
          style={{ background: 'rgba(255,255,255,0.08)', color: '#FFFFFF', border: 'none', padding: '10px 18px', borderRadius: '12px', fontSize: '13px', fontWeight: 600, cursor: 'pointer' }}
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={handleSave}
          style={{ background: '#FFFFFF', color: '#000000', border: 'none', padding: '10px 22px', borderRadius: '12px', fontSize: '13px', fontWeight: 600, cursor: 'pointer', opacity: saving ? 0.6 : 1 }}
        >
          {saving ? 'Saving...' : 'Save Template'}
        </button>
      </div>
    </HRModal>
  );
}
