// PersonForm.jsx — Add / Edit a person, in an iPhone-style sheet (like editing a contact).
import { useState } from 'react';
import { api } from '../api.js';
import { MONTHS, formatMobile } from '../utils.js';
import { Sheet } from './Modal.jsx';
import { Group, Switch } from './ui.jsx';

const LANGUAGES = [
  { value: 'mr', label: 'Marathi' },
  { value: 'hi', label: 'Hindi' },
  { value: 'en', label: 'English' },
];

export default function PersonForm({ person, onSaved, onClose, onDelete }) {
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
  const complete = form.name.trim() && form.mobile.trim() && form.dob_day && form.dob_month;

  async function save() {
    if (!complete || saving) return;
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
    <Sheet
      title={editing ? 'Edit Person' : 'New Person'}
      onClose={onClose}
      doneLabel={saving ? 'Saving…' : editing ? 'Save' : 'Add'}
      onDone={save}
      doneDisabled={!complete || saving}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        {error && (
          <p className="inline-error" role="alert" style={{ padding: '0 16px 12px' }}>
            {error}
          </p>
        )}

        <Group footer="The name is used in the WhatsApp message.">
          <label className="row">
            <input value={form.name} onChange={set('name')} placeholder="Name" maxLength={120} autoComplete="off" aria-label="Name" />
          </label>
          <label className="row">
            <input value={form.mobile} onChange={set('mobile')} placeholder="WhatsApp number" inputMode="tel" autoComplete="off" aria-label="WhatsApp number" />
          </label>
        </Group>

        <Group header="Birthday" footer="Year is optional.">
          <label className="row">
            <span className="row-main">Day</span>
            <select className="menu-select" value={form.dob_day} onChange={set('dob_day')} aria-label="Day">
              <option value="">Choose</option>
              {Array.from({ length: 31 }, (_, i) => (
                <option key={i + 1} value={i + 1}>
                  {i + 1}
                </option>
              ))}
            </select>
          </label>
          <label className="row">
            <span className="row-main">Month</span>
            <select className="menu-select" value={form.dob_month} onChange={set('dob_month')} aria-label="Month">
              <option value="">Choose</option>
              {MONTHS.map((m, i) => (
                <option key={m} value={i + 1}>
                  {m}
                </option>
              ))}
            </select>
          </label>
          <label className="row">
            <span className="row-label">Year</span>
            <input className="input-right" value={form.dob_year} onChange={set('dob_year')} inputMode="numeric" maxLength={4} placeholder="Optional" aria-label="Year" />
          </label>
        </Group>

        <Group>
          <label className="row">
            <span className="row-main">Language</span>
            <select className="menu-select" value={form.language} onChange={set('language')} aria-label="Language">
              {LANGUAGES.map((l) => (
                <option key={l.value} value={l.value}>
                  {l.label}
                </option>
              ))}
            </select>
          </label>
          <div className="row">
            <span className="row-main">Send Birthday Wishes</span>
            <Switch checked={form.opted_in} onChange={(v) => setForm((f) => ({ ...f, opted_in: v }))} label="Send birthday wishes" />
          </div>
        </Group>

        <Group header="Notes">
          <label className="row">
            <textarea value={form.notes} onChange={set('notes')} rows={3} maxLength={1000} placeholder="Village, other number…" aria-label="Notes" />
          </label>
        </Group>

        {editing && onDelete && (
          <Group>
            <button type="button" className="row row-destructive" onClick={() => onDelete(person)}>
              Delete Person
            </button>
          </Group>
        )}
      </form>
    </Sheet>
  );
}
