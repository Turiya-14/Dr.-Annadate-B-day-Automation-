// PersonForm.jsx — the Add / Edit person form (opens in a Modal).
import { useState } from 'react';
import { api } from '../api.js';
import { MONTHS, formatMobile } from '../utils.js';
import { Modal } from './Modal.jsx';
import { Switch } from './ui.jsx';

const LANGUAGES = [
  { value: 'mr', label: 'Marathi (मराठी)' },
  { value: 'hi', label: 'Hindi (हिंदी)' },
  { value: 'en', label: 'English' },
];

export default function PersonForm({ person, onSaved, onClose }) {
  const editing = Boolean(person?.id);
  const [form, setForm] = useState(() => ({
    name: person?.name || '',
    mobile: person?.mobile ? formatMobile(person.mobile) : '',
    dob_day: person?.dob_day ? String(person.dob_day) : '',
    dob_month: person?.dob_month ? String(person.dob_month) : '',
    dob_year: person?.dob_year ? String(person.dob_year) : '',
    language: person?.language || 'mr',
    opted_in: person ? Boolean(person.opted_in) : true,
    notes: person?.notes || '',
  }));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const body = { ...form, opted_in: form.opted_in ? 1 : 0 };
      const saved = editing
        ? await api(`/people/${person.id}`, { method: 'PUT', body })
        : await api('/people', { method: 'POST', body });
      onSaved(saved, editing);
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  }

  return (
    <Modal
      title={editing ? 'Edit person' : 'Add person'}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="submit" form="person-form" className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving…' : 'Save'}
          </button>
        </>
      }
    >
      <form id="person-form" onSubmit={submit} className="form">
        {error && (
          <div className="alert alert-error" role="alert">
            {error}
          </div>
        )}

        <label className="field">
          <span className="field-label">Name</span>
          <input value={form.name} onChange={set('name')} required maxLength={120} autoComplete="off" placeholder="e.g. आरव पाटील" />
          <span className="field-hint">This name goes into the WhatsApp message.</span>
        </label>

        <label className="field">
          <span className="field-label">WhatsApp mobile number</span>
          <input value={form.mobile} onChange={set('mobile')} required inputMode="tel" autoComplete="off" placeholder="98765 43210" />
        </label>

        <fieldset className="field">
          <legend className="field-label">Birthday</legend>
          <div className="dob-row">
            <select value={form.dob_day} onChange={set('dob_day')} required aria-label="Day">
              <option value="">Day</option>
              {Array.from({ length: 31 }, (_, i) => (
                <option key={i + 1} value={i + 1}>
                  {i + 1}
                </option>
              ))}
            </select>
            <select value={form.dob_month} onChange={set('dob_month')} required aria-label="Month">
              <option value="">Month</option>
              {MONTHS.map((m, i) => (
                <option key={m} value={i + 1}>
                  {m}
                </option>
              ))}
            </select>
            <input value={form.dob_year} onChange={set('dob_year')} inputMode="numeric" maxLength={4} placeholder="Year" aria-label="Year (optional)" />
          </div>
          <span className="field-hint">Year is optional.</span>
        </fieldset>

        <label className="field">
          <span className="field-label">Language</span>
          <select value={form.language} onChange={set('language')}>
            {LANGUAGES.map((l) => (
              <option key={l.value} value={l.value}>
                {l.label}
              </option>
            ))}
          </select>
        </label>

        <div className="field">
          <Switch checked={form.opted_in} onChange={(v) => setForm((f) => ({ ...f, opted_in: v }))} label="Send birthday wishes" />
        </div>

        <label className="field">
          <span className="field-label">Notes (optional)</span>
          <textarea value={form.notes} onChange={set('notes')} rows={2} maxLength={1000} />
        </label>
      </form>
    </Modal>
  );
}
