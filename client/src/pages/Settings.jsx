// Settings — see how sending is set up, send a test message, install the app,
// back up, change password, log out.
import { useEffect, useState } from 'react';
import { api, downloadFile } from '../api.js';
import { useApi } from '../hooks.js';
import { useAuth } from '../auth.jsx';
import { useToast } from '../toast.jsx';
import { Badge, ErrorBox, Spinner } from '../components/ui.jsx';
import { Modal } from '../components/Modal.jsx';
import { SendIcon, DownloadIcon, LogoutIcon, TrashIcon } from '../components/Icons.jsx';
import { formatDateTime } from '../utils.js';
import { canInstall, isIos, isStandalone, onInstallChange, promptInstall } from '../install.js';

export default function Settings() {
  const { data, loading, error, reload } = useApi('/settings');
  const { logout } = useAuth();

  return (
    <div className="stack">
      {loading && !data && <Spinner />}
      {error && !data && <ErrorBox message={error} onRetry={() => reload()} />}
      {data && <SetupCard s={data} />}
      <TestMessageCard dryRun={data?.dryRun} />
      <InstallCard />
      <BackupCard />
      <PasswordCard />
      <DangerCard />
      <button type="button" className="btn btn-secondary btn-block" onClick={logout}>
        <LogoutIcon size={20} /> Log out
      </button>
      <p className="tiny muted center">Birthday Wishes app · v1.0</p>
    </div>
  );
}

function Row({ label, children }) {
  return (
    <div className="kv">
      <span className="kv-label">{label}</span>
      <span className="kv-value">{children}</span>
    </div>
  );
}

function SetupCard({ s }) {
  return (
    <section className="card">
      <h2 className="card-title">Sending setup</h2>
      <Row label="Mode">{s.dryRun ? <Badge tone="amber">Test mode (DRY_RUN)</Badge> : <Badge tone="green">LIVE — real WhatsApp</Badge>}</Row>
      <Row label="Automatic send">
        {s.schedulerEnabled ? `Every day at ${s.sendTime} (India time)` : 'Off'}
      </Row>
      {s.nextRun && <Row label="Next run">{formatDateTime(s.nextRun, { full: true })}</Row>}
      <Row label="Template">
        {s.template.name} ({s.template.language})
      </Row>
      <Row label="Turiya API key">{s.turiya.apiKeySet ? <Badge tone="green">✓ Set</Badge> : <Badge tone="red">Not set</Badge>}</Row>
      <Row label="WABA number">{s.turiya.wabaNumber || <Badge tone="red">Not set</Badge>}</Row>
      <Row label="API address">{s.turiya.baseUrl || <Badge tone="red">Not set</Badge>}</Row>
      <p className="tiny muted mt-8">
        These come from the <code>server/.env</code> file. After changing it, restart the app on the server: <code>pm2 restart birthday-app</code>
      </p>
    </section>
  );
}

function TestMessageCard({ dryRun }) {
  const toast = useToast();
  const [mobile, setMobile] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);

  async function send(e) {
    e.preventDefault();
    setBusy(true);
    setResult(null);
    try {
      const data = await api('/send-test', { method: 'POST', body: { mobile, name } });
      setResult({ ok: true, data });
      toast(data.dryRun ? 'Logged (test mode — not really sent)' : 'Test message sent', 'success');
    } catch (err) {
      setResult({ ok: false, error: err.message, data: err.data });
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card">
      <h2 className="card-title">Send a test message</h2>
      <p className="muted small">Sends the birthday template to one number, to check everything works.</p>
      <form onSubmit={send} className="form">
        <label className="field">
          <span className="field-label">Mobile number</span>
          <input value={mobile} onChange={(e) => setMobile(e.target.value)} inputMode="tel" placeholder="98765 43210" required />
        </label>
        <label className="field">
          <span className="field-label">Name in the message</span>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Test" />
        </label>
        <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
          <SendIcon size={18} /> {busy ? 'Sending…' : dryRun ? 'Send test (test mode)' : 'Send test message'}
        </button>
      </form>
      {result && (
        <div className={`alert ${result.ok ? 'alert-success' : 'alert-error'} mt-8`}>
          <div>
            {result.ok
              ? result.data.dryRun
                ? 'Test mode: nothing was sent. This is what would be sent:'
                : '✓ Turiya accepted the message.'
              : `✗ ${result.error}`}
          </div>
          {result.data?.response && <pre className="code">{JSON.stringify(result.data.response, null, 2)}</pre>}
        </div>
      )}
    </section>
  );
}

function InstallCard() {
  const [, force] = useState(0);
  useEffect(() => onInstallChange(() => force((n) => n + 1)), []);

  if (isStandalone()) {
    return (
      <section className="card">
        <h2 className="card-title">App installed ✓</h2>
        <p className="muted small">You are using the installed app.</p>
      </section>
    );
  }

  return (
    <section className="card">
      <h2 className="card-title">Install on your phone</h2>
      {canInstall() && (
        <button type="button" className="btn btn-primary btn-block" onClick={promptInstall}>
          Install app
        </button>
      )}
      {isIos() ? (
        <ol className="hint-list">
          <li>Open this page in <b>Safari</b>.</li>
          <li>
            Tap the <b>Share</b> button (square with arrow).
          </li>
          <li>
            Choose <b>Add to Home Screen</b> → <b>Add</b>.
          </li>
        </ol>
      ) : (
        <ol className="hint-list">
          <li>Open this page in <b>Chrome</b>.</li>
          <li>
            Tap the <b>⋮</b> menu (top right).
          </li>
          <li>
            Choose <b>Install app</b> or <b>Add to Home screen</b>.
          </li>
        </ol>
      )}
    </section>
  );
}

function BackupCard() {
  const toast = useToast();
  return (
    <section className="card">
      <h2 className="card-title">Backup</h2>
      <p className="muted small">Download everyone as a CSV file (opens in Excel). Keep a copy safe.</p>
      <button
        type="button"
        className="btn btn-secondary btn-block"
        onClick={() => downloadFile('/people/export', 'birthdays.csv').catch((err) => toast(err.message, 'error'))}
      >
        <DownloadIcon size={18} /> Download all people (CSV)
      </button>
    </section>
  );
}

function PasswordCard() {
  const { replaceToken } = useAuth();
  const toast = useToast();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [repeat, setRepeat] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e) {
    e.preventDefault();
    setError('');
    if (next !== repeat) return setError('The two new passwords are not the same');
    setBusy(true);
    try {
      const data = await api('/auth/change-password', { method: 'POST', body: { currentPassword: current, newPassword: next } });
      replaceToken(data.token);
      setCurrent('');
      setNext('');
      setRepeat('');
      toast('Password changed. Other phones must log in again.', 'success');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card">
      <h2 className="card-title">Change password</h2>
      <form onSubmit={submit} className="form">
        {error && <div className="alert alert-error">{error}</div>}
        <label className="field">
          <span className="field-label">Current password</span>
          <input type="password" value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" required />
        </label>
        <label className="field">
          <span className="field-label">New password (min. 8 characters)</span>
          <input type="password" value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" minLength={8} required />
        </label>
        <label className="field">
          <span className="field-label">New password again</span>
          <input type="password" value={repeat} onChange={(e) => setRepeat(e.target.value)} autoComplete="new-password" minLength={8} required />
        </label>
        <button type="submit" className="btn btn-secondary btn-block" disabled={busy}>
          {busy ? 'Saving…' : 'Change password'}
        </button>
      </form>
    </section>
  );
}

function DangerCard() {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);

  async function deleteAll() {
    setBusy(true);
    try {
      const data = await api('/people', { method: 'DELETE', body: { confirm: typed } });
      toast(`${data.deleted} people deleted`, 'success');
      setOpen(false);
      setTyped('');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card card-danger">
      <h2 className="card-title">Danger zone</h2>
      <p className="muted small">Remove every person (for example after testing with the sample file). The message log is kept.</p>
      <button type="button" className="btn btn-danger-outline btn-block" onClick={() => setOpen(true)}>
        <TrashIcon size={18} /> Delete ALL people
      </button>
      {open && (
        <Modal
          title="Delete all people?"
          onClose={() => setOpen(false)}
          footer={
            <>
              <button type="button" className="btn btn-secondary" onClick={() => setOpen(false)} disabled={busy}>
                Cancel
              </button>
              <button type="button" className="btn btn-danger" onClick={deleteAll} disabled={busy || typed !== 'DELETE'}>
                {busy ? 'Deleting…' : 'Delete all'}
              </button>
            </>
          }
        >
          <p>
            This cannot be undone. Download a backup first. Type <b>DELETE</b> to confirm:
          </p>
          <input value={typed} onChange={(e) => setTyped(e.target.value)} autoCapitalize="characters" aria-label="Type DELETE" />
        </Modal>
      )}
    </section>
  );
}
