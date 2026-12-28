'use client';

import React, { useEffect, useState } from 'react';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import { supabase } from '@/lib/supabase';
import { Building2, Pencil, Check, Loader2 } from 'lucide-react';

interface OrgSettings {
  id: string;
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

export default function HROrgDetailsPage() {
  const [org, setOrg] = useState<OrgSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [editMode, setEditMode] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const [form, setForm] = useState({
    org_name: '',
    org_logo_url: '',
    address: '',
    city: '',
    state: '',
    pincode: '',
    email: '',
    phone: '',
    gstin: '',
    pan: '',
    footer_note: '',
  });

  const loadOrg = async () => {
    setLoading(true);
    const { data } = await supabase
      .from('organization_settings')
      .select('*')
      .eq('is_active', true)
      .limit(1)
      .maybeSingle();

    const row = (data as OrgSettings) || null;
    setOrg(row);
    if (row) {
      setForm({
        org_name: row.org_name || '',
        org_logo_url: row.org_logo_url || '',
        address: row.address || '',
        city: row.city || '',
        state: row.state || '',
        pincode: row.pincode || '',
        email: row.email || '',
        phone: row.phone || '',
        gstin: row.gstin || '',
        pan: row.pan || '',
        footer_note: row.footer_note || '',
      });
    }
    setLoading(false);
  };

  useEffect(() => {
    loadOrg();
  }, []);

  const handleSave = async () => {
    if (!form.org_name.trim() || saving) return;
    setSaving(true);
    try {
      const payload = {
        org_name: form.org_name.trim(),
        org_logo_url: form.org_logo_url.trim() || null,
        address: form.address.trim() || null,
        city: form.city.trim() || null,
        state: form.state.trim() || null,
        pincode: form.pincode.trim() || null,
        email: form.email.trim() || null,
        phone: form.phone.trim() || null,
        gstin: form.gstin.trim() || null,
        pan: form.pan.trim() || null,
        footer_note: form.footer_note.trim() || null,
      };

      if (org) {
        await supabase.from('organization_settings').update(payload).eq('id', org.id);
      } else {
        await supabase.from('organization_settings').insert({ ...payload, is_active: true });
      }
      await loadOrg();
      setEditMode(false);
      setToast('Org Details Updated');
      setTimeout(() => setToast(null), 2200);
    } finally {
      setSaving(false);
    }
  };

  const inputStyle: React.CSSProperties = {
    width: '100%',
    height: '40px',
    padding: '0 14px',
    background: '#1C1C1C',
    border: '1px solid rgba(255,255,255,0.1)',
    borderRadius: '12px',
    color: '#FFFFFF',
    fontSize: '13.5px',
    outline: 'none',
  };

  const fields: Array<{ key: keyof typeof form; label: string; full?: boolean }> = [
    { key: 'org_name', label: 'Organization Name' },
    { key: 'email', label: 'Email' },
    { key: 'phone', label: 'Phone' },
    { key: 'gstin', label: 'GSTIN' },
    { key: 'pan', label: 'PAN Number' },
    { key: 'org_logo_url', label: 'Logo URL' },
    { key: 'address', label: 'Address', full: true },
    { key: 'city', label: 'City' },
    { key: 'state', label: 'State' },
    { key: 'pincode', label: 'Pincode' },
    { key: 'footer_note', label: 'Pay Slip Footer Note', full: true },
  ];

  return (
    <main className="page-fade-in" style={{ minHeight: '100vh', color: '#FFFFFF', display: 'flex', flexDirection: 'column' }}>
      <Header category="H.R & Management" title="Org Details" />

      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '20px', padding: '16px 0 40px 0' }}>
        {toast && (
          <div style={{ position: 'fixed', bottom: '28px', right: '28px', zIndex: 99999, background: '#1E1E1E', border: '1px solid rgba(74, 222, 128, 0.35)', color: '#4ADE80', padding: '10px 16px', borderRadius: '12px', fontSize: '13px', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '8px', boxShadow: '0 10px 30px rgba(0,0,0,0.45)' }}>
            <Check size={15} /> {toast}
          </div>
        )}

        <div style={{ background: '#262626', border: '1px solid #363636', borderRadius: '20px', padding: '24px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* Top Bar */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', paddingBottom: '16px', borderBottom: '1px solid #333333' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <div style={{ width: '44px', height: '44px', borderRadius: '14px', background: '#1C1C1C', border: '1px solid #333333', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#FFFFFF' }}>
                <Building2 size={20} />
              </div>
              <div>
                <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 600, color: '#FFFFFF' }}>
                  {loading ? 'Loading...' : form.org_name || 'Organization'}
                </h2>
                <span style={{ fontSize: '12px', color: '#888888' }}>
                  {form.city || form.state ? [form.city, form.state].filter(Boolean).join(', ') : 'Organization Profile'}
                </span>
              </div>
            </div>

            {!editMode ? (
              <button
                type="button"
                onClick={() => setEditMode(true)}
                style={{ background: '#FFFFFF', color: '#000000', border: 'none', padding: '8px 16px', borderRadius: '12px', fontSize: '13px', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}
              >
                <Pencil size={13} /> Edit Details
              </button>
            ) : (
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  onClick={() => {
                    setEditMode(false);
                    loadOrg();
                  }}
                  style={{ background: 'rgba(255,255,255,0.08)', color: '#FFFFFF', border: 'none', padding: '8px 16px', borderRadius: '12px', fontSize: '13px', fontWeight: 600, cursor: 'pointer' }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSave}
                  style={{ background: '#4ADE80', color: '#000000', border: 'none', padding: '8px 18px', borderRadius: '12px', fontSize: '13px', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: saving ? 'not-allowed' : 'pointer' }}
                >
                  {saving ? <Loader2 size={14} style={{ animation: 'spin 0.8s linear infinite' }} /> : <Check size={14} />}
                  {saving ? 'Saving...' : 'Save'}
                </button>
              </div>
            )}
          </div>

          {/* Fields Grid */}
          {loading ? (
            <div style={{ padding: '40px 0', textAlign: 'center', color: '#888', fontSize: '13px' }}>Loading...</div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '16px' }}>
              {fields.map((f) => (
                <div key={f.key} style={{ display: 'flex', flexDirection: 'column', gap: '6px', gridColumn: f.full ? '1 / -1' : undefined }}>
                  <span style={{ fontSize: '11.5px', fontWeight: 500, color: '#888888' }}>{f.label}</span>
                  {editMode ? (
                    <input
                      style={inputStyle}
                      value={form[f.key]}
                      onChange={(e) => setForm((prev) => ({ ...prev, [f.key]: e.target.value }))}
                      placeholder={f.label}
                    />
                  ) : (
                    <div
                      style={{
                        minHeight: '40px',
                        padding: '10px 14px',
                        background: '#1C1C1C',
                        borderRadius: '12px',
                        color: form[f.key] ? '#FFFFFF' : '#666666',
                        fontSize: '13.5px',
                        fontWeight: 500,
                      }}
                    >
                      {form[f.key] || '--'}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <Footer />
    </main>
  );
}
