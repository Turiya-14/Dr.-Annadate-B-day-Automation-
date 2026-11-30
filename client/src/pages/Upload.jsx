// Upload — import birthdays from a CSV / Excel file in two safe steps:
//   1. "Check file"  → shows what would happen (nothing saved yet)
//   2. "Add N people" → saves the good rows, skips duplicates and errors
import { useRef, useState } from 'react';
import { Link } from 'react-router';
import { api } from '../api.js';
import { useToast } from '../toast.jsx';
import { Stat, Badge } from '../components/ui.jsx';
import { UploadIcon, DownloadIcon } from '../components/Icons.jsx';
import { birthdayText, formatMobile, plural } from '../utils.js';

const ROLE_LABELS = { mobile: 'Mobile', name: 'Name', date: 'Date / DOB', month: 'Month', year: 'Year', language: 'Language', notes: 'Notes' };

export default function Upload() {
  const toast = useToast();
  const inputRef = useRef(null);
  const [file, setFile] = useState(null);
  const [summary, setSummary] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  function chooseFile(e) {
    setFile(e.target.files?.[0] || null);
    setSummary(null);
    setError('');
  }

  async function send(commit) {
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      const form = new FormData();
      form.append('file', file);
      const result = await api(`/import?commit=${commit}`, { method: 'POST', form });
      setSummary(result);
      if (commit) toast(`${plural(result.importedCount, 'person', 'people')} added`, 'success');
    } catch (err) {
      setError(err.message);
      setSummary(null);
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    setFile(null);
    setSummary(null);
    setError('');
    if (inputRef.current) inputRef.current.value = '';
  }

  return (
    <div className="stack">
      <section className="card">
        <h2 className="card-title">1 · Prepare your file</h2>
        <p>
          Excel (<b>.xlsx</b>, <b>.xls</b>) or <b>.csv</b>, with these columns in the first row:
        </p>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>mobile</th>
                <th>name</th>
                <th>date</th>
                <th>month</th>
                <th>year</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>9876543210</td>
                <td>आरव पाटील</td>
                <td>15</td>
                <td>8</td>
                <td>2018</td>
              </tr>
              <tr>
                <td>+91 91234 56789</td>
                <td>Sai Joshi</td>
                <td>3</td>
                <td>Jan</td>
                <td className="muted">(empty)</td>
              </tr>
            </tbody>
          </table>
        </div>
        <ul className="hint-list">
          <li>Mobile can be written any way (with or without +91, spaces, 0).</li>
          <li>Year is optional. Month can be a number or a name.</li>
          <li>A full date like <b>15/08/2018</b> in the date column also works.</li>
          <li>Same name + same mobile already saved → skipped (no duplicates).</li>
        </ul>
        <a className="btn btn-secondary btn-small" href="/sample_birthdays.csv" download>
          <DownloadIcon size={18} /> Download sample file
        </a>
      </section>

      <section className="card">
        <h2 className="card-title">2 · Choose the file</h2>
        <label className="file-drop">
          <UploadIcon size={28} />
          <span>{file ? file.name : 'Tap to choose a file'}</span>
          {file && <span className="tiny muted">{file.size < 1024 ? `${file.size} bytes` : `${Math.round(file.size / 1024)} KB`}</span>}
          <input ref={inputRef} type="file" accept=".csv,.xlsx,.xls,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={chooseFile} />
        </label>

        {error && (
          <div className="alert alert-error mt-8" role="alert">
            {error}
          </div>
        )}

        {!summary && (
          <button type="button" className="btn btn-primary btn-block mt-8" disabled={!file || busy} onClick={() => send(false)}>
            {busy ? 'Checking…' : 'Check file'}
          </button>
        )}
      </section>

      {summary && <ImportSummary summary={summary} busy={busy} onImport={() => send(true)} onReset={reset} />}
    </div>
  );
}

function ImportSummary({ summary, busy, onImport, onReset }) {
  const s = summary;
  const done = s.committed;

  return (
    <section className="card">
      <h2 className="card-title">{done ? '✅ Import finished' : '3 · Check the result'}</h2>
      <p className="muted small">
        {s.fileName}
        {s.sheetName && s.sheetName !== 'Sheet1' ? ` · sheet "${s.sheetName}"` : ''}
      </p>

      <div className="stats stats-4">
        <Stat label="Rows found" value={s.totalRows} />
        <Stat label={done ? 'Added' : 'Ready to add'} value={done ? s.importedCount : s.readyCount} tone="green" />
        <Stat label="Duplicates" value={s.duplicateCount} tone={s.duplicateCount ? 'amber' : undefined} />
        <Stat label="Errors" value={s.invalidCount} tone={s.invalidCount ? 'red' : undefined} />
      </div>

      <div className="detected">
        <span className="muted small">Columns found: </span>
        {Object.entries(s.columns).map(([role, label]) => (
          <Badge key={role} tone="grey">
            {ROLE_LABELS[role] || role}: {label}
          </Badge>
        ))}
      </div>

      {s.warnings.length > 0 && (
        <div className="alert alert-warn">
          {s.warnings.map((w, i) => (
            <div key={i}>{w}</div>
          ))}
        </div>
      )}

      {!done && s.preview.length > 0 && (
        <details className="details" open>
          <summary>Preview (first {s.preview.length})</summary>
          <ul className="mini-list">
            {s.preview.map((p, i) => (
              <li key={i}>
                <b>{p.name}</b> · {formatMobile(p.mobile)} · 🎂 {birthdayText(p)}
              </li>
            ))}
          </ul>
        </details>
      )}

      {s.invalid.length > 0 && (
        <details className="details" open>
          <summary>
            Rows with errors ({s.invalidCount}) — these will be skipped
          </summary>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Row</th>
                  <th>Name</th>
                  <th>Mobile</th>
                  <th>Problem</th>
                </tr>
              </thead>
              <tbody>
                {s.invalid.map((r) => (
                  <tr key={r.row}>
                    <td>{r.row}</td>
                    <td>{r.name}</td>
                    <td>{r.mobile}</td>
                    <td className="text-red">{r.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {s.invalidCount > s.invalid.length && <p className="muted small">…and {s.invalidCount - s.invalid.length} more.</p>}
        </details>
      )}

      {s.duplicates.length > 0 && (
        <details className="details">
          <summary>Duplicates skipped ({s.duplicateCount})</summary>
          <ul className="mini-list">
            {s.duplicates.map((r) => (
              <li key={r.row}>
                Row {r.row}: <b>{r.name}</b> · {r.mobile} — {r.reason}
              </li>
            ))}
          </ul>
        </details>
      )}

      {done ? (
        <div className="row-gap mt-8">
          <Link to="/people" className="btn btn-primary">
            See people
          </Link>
          <button type="button" className="btn btn-secondary" onClick={onReset}>
            Upload another file
          </button>
        </div>
      ) : (
        <div className="stack-sm mt-8">
          <button type="button" className="btn btn-primary btn-block btn-large" onClick={onImport} disabled={busy || s.readyCount === 0}>
            {busy ? 'Adding…' : s.readyCount ? `Add ${plural(s.readyCount, 'person', 'people')}` : 'Nothing new to add'}
          </button>
          <button type="button" className="btn btn-secondary btn-block" onClick={onReset} disabled={busy}>
            Choose a different file
          </button>
        </div>
      )}
    </section>
  );
}
