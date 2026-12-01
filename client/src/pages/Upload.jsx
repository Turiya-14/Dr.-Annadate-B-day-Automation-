// Upload — import birthdays from a CSV / Excel file in two safe steps:
//   1. "Check File"   → shows what would happen (nothing saved yet)
//   2. "Add N People" → saves the good rows, skips duplicates and errors
import { useRef, useState } from 'react';
import { Link } from 'react-router';
import { api } from '../api.js';
import { useToast } from '../toast.jsx';
import PageHeader from '../components/PageHeader.jsx';
import { Group, InfoRow, Activity } from '../components/ui.jsx';
import { ChevronRight, DocIcon, DownloadIcon } from '../components/Icons.jsx';
import { birthdayText, formatMobile, plural } from '../utils.js';

const ROLE_LABELS = { mobile: 'Mobile', name: 'Name', date: 'Date / DOB', month: 'Month', year: 'Year', language: 'Language', notes: 'Notes' };

function fileSize(bytes) {
  return bytes < 1024 ? `${bytes} bytes` : bytes < 1024 * 1024 ? `${Math.round(bytes / 1024)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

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
    <>
      <PageHeader title="Upload" />

      {!summary && (
        <>
          <Group
            header="File format"
            footer="Excel (.xlsx, .xls) or CSV, with these column headings in the first row. Mobile numbers can be written any way. Year is optional. A full date like 15/08/2018 in the date column also works."
          >
            <InfoRow label="mobile">98765 43210</InfoRow>
            <InfoRow label="name">Aarav Patil</InfoRow>
            <InfoRow label="date · month · year">15 · 8 · 2018</InfoRow>
            <a className="row row-action left" href="/sample_birthdays.csv" download>
              <DownloadIcon size={20} /> Download Sample File
            </a>
          </Group>

          <Group header="Your file" footer={error ? <span className="inline-error">{error}</span> : 'Nothing is saved until you confirm in the next step.'}>
            <label className="row tappable has-icon" style={{ cursor: 'pointer' }}>
              <span className="row-icon icon-green">
                <DocIcon size={18} />
              </span>
              <span className={`row-main${file ? '' : ' text-blue'}`}>{file ? file.name : 'Choose File…'}</span>
              {file && <span className="row-detail">{fileSize(file.size)}</span>}
              <ChevronRight className="row-chevron" />
              <input
                ref={inputRef}
                type="file"
                hidden
                accept=".csv,.xlsx,.xls,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                onChange={chooseFile}
              />
            </label>
          </Group>

          <button type="button" className="btn btn-filled btn-block" disabled={!file || busy} onClick={() => send(false)}>
            {busy ? <Activity /> : 'Check File'}
          </button>
        </>
      )}

      {summary && <ImportSummary summary={summary} busy={busy} onImport={() => send(true)} onReset={reset} />}
    </>
  );
}

function ImportSummary({ summary: s, busy, onImport, onReset }) {
  const done = s.committed;
  const [showDuplicates, setShowDuplicates] = useState(false);

  return (
    <>
      <Group header={done ? 'Import finished' : 'Check result'} footer={s.fileName}>
        <InfoRow label="Rows in file">{s.totalRows.toLocaleString('en-IN')}</InfoRow>
        <InfoRow label={done ? 'Added' : 'Ready to add'}>
          <span className="text-green">{(done ? s.importedCount : s.readyCount).toLocaleString('en-IN')}</span>
        </InfoRow>
        <InfoRow label="Already saved or repeated">{s.duplicateCount.toLocaleString('en-IN')}</InfoRow>
        <InfoRow label="Rows with problems">
          <span className={s.invalidCount ? 'text-red' : ''}>{s.invalidCount.toLocaleString('en-IN')}</span>
        </InfoRow>
      </Group>

      {!done && (
        <div style={{ marginBottom: 35 }}>
          <button type="button" className="btn btn-filled btn-block" onClick={onImport} disabled={busy || s.readyCount === 0}>
            {busy ? <Activity /> : s.readyCount ? `Add ${plural(s.readyCount, 'Person', 'People')}` : 'Nothing New to Add'}
          </button>
          <button type="button" className="btn btn-plain btn-block" onClick={onReset} disabled={busy}>
            Choose Another File
          </button>
        </div>
      )}

      {done && (
        <Group>
          <Link to="/people" className="row row-action">
            See People
          </Link>
          <button type="button" className="row row-action" onClick={onReset}>
            Upload Another File
          </button>
        </Group>
      )}

      {s.warnings.length > 0 && (
        <Group header="Please note">
          {s.warnings.map((w, i) => (
            <div key={i} className="row">
              <span className="row-main row-sub text-orange">{w}</span>
            </div>
          ))}
        </Group>
      )}

      {s.invalid.length > 0 && (
        <Group header={`Rows with problems (${s.invalidCount})`} footer={s.invalidCount > s.invalid.length ? `…and ${s.invalidCount - s.invalid.length} more.` : 'These rows are skipped.'}>
          {s.invalid.map((r) => (
            <div key={r.row} className="row">
              <div className="row-main">
                <div className="row-title">
                  Row {r.row}
                  {r.name ? ` · ${r.name}` : ''}
                </div>
                <div className="row-sub text-red">{r.reason}</div>
              </div>
            </div>
          ))}
        </Group>
      )}

      {!done && s.preview.length > 0 && (
        <Group header={`Preview (first ${s.preview.length})`}>
          {s.preview.map((p, i) => (
            <div key={i} className="row">
              <div className="row-main">
                <div className="row-title">{p.name}</div>
                <div className="row-sub">
                  {formatMobile(p.mobile)} · {birthdayText(p)}
                </div>
              </div>
            </div>
          ))}
        </Group>
      )}

      <Group header="Columns found">
        {Object.entries(s.columns).map(([role, label]) => (
          <InfoRow key={role} label={ROLE_LABELS[role] || role}>
            {label}
          </InfoRow>
        ))}
      </Group>

      {s.duplicates.length > 0 && (
        <Group header={`Duplicates skipped (${s.duplicateCount})`}>
          <button type="button" className="row" onClick={() => setShowDuplicates((v) => !v)} aria-expanded={showDuplicates}>
            <span className="row-main">{showDuplicates ? 'Hide List' : 'Show List'}</span>
            <ChevronRight className={`row-chevron${showDuplicates ? ' open' : ''}`} />
          </button>
          {showDuplicates &&
            s.duplicates.map((r) => (
              <div key={r.row} className="row">
                <div className="row-main">
                  <div className="row-title">
                    Row {r.row} · {r.name}
                  </div>
                  <div className="row-sub">
                    {r.mobile} — {r.reason}
                  </div>
                </div>
              </div>
            ))}
        </Group>
      )}
    </>
  );
}
