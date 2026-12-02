// Settings — built like the iPhone Settings app.
import { useEffect, useState } from 'react';
import { api, downloadFile } from '../api.js';
import { useApi } from '../hooks.js';
import { useAuth } from '../auth.jsx';
import { useToast } from '../toast.jsx';
import PageHeader from '../components/PageHeader.jsx';
import { Alert, Sheet } from '../components/Modal.jsx';
import { ErrorGroup, Group, InfoRow, Loading, NavRow, RowIcon, Switch } from '../components/ui.jsx';
import {
  CalendarIcon, ClockIcon, DocIcon, DownloadIcon, GlobeIcon, InstallIcon, KeyIcon, LockIcon, ModeIcon, PhoneIcon, TrashIcon,
} from '../components/Icons.jsx';
import { formatDateTime } from '../utils.js';
import { canInstall, isIos, isStandalone, onInstallChange, promptInstall } from '../install.js';

export default function Settings() {
  const { data, loading, error, reload } = useApi('/settings');
  const { logout } = useAuth();
  const [sheet, setSheet] = useState(null); // 'password'
  const [confirmLogout, setConfirmLogout] = useState(false);

  return (
    <>
      <PageHeader title="Settings" />

      {loading && !data && <Loading />}
      {error && !data && <ErrorGroup message={error} onRetry={() => reload()} />}
      {data && <SendingGroup s={data} />}
      <ConnectionGroup />
      <TestMessageGroup dryRun={data?.dryRun} />
      <InstallGroup />
      <DataGroup onPassword={() => setSheet('password')} />

      <Group>
        <button type="button" className="row row-destructive" onClick={() => setConfirmLogout(true)}>
          Log Out
        </button>
      </Group>
      <p className="group-footer" style={{ textAlign: 'center', paddingBottom: 8 }}>
        Birthday Wishes 1.1 · Dr. Amol Annadate
      </p>

      {sheet === 'password' && <PasswordSheet onClose={() => setSheet(null)} />}
      {confirmLogout && (
        <Alert title="Log Out?" message="You will need the password to log in again." confirmLabel="Log Out" destructive onConfirm={logout} onCancel={() => setConfirmLogout(false)} />
      )}
    </>
  );
}

function SendingGroup({ s }) {
  const notSet = <span className="text-red">Not Set</span>;
  return (
    <Group
      header="Sending"
      footer={
        <>
          These values come from the server/.env file. After changing it, restart the app on the server (pm2 restart birthday-app).
        </>
      }
    >
      <InfoRow icon={<RowIcon color={s.dryRun ? 'orange' : 'green'}><ModeIcon size={18} /></RowIcon>} label="Mode">
        {s.dryRun ? <span className="text-orange">Test Mode</span> : <span className="text-green">Live</span>}
      </InfoRow>
      <InfoRow icon={<RowIcon color="indigo"><ClockIcon size={18} /></RowIcon>} label="Automatic Send">
        {s.schedulerEnabled ? `Daily, ${s.sendTime}` : 'Off'}
      </InfoRow>
      {s.nextRun && (
        <InfoRow icon={<RowIcon color="red"><CalendarIcon size={18} /></RowIcon>} label="Next Run">
          {formatDateTime(s.nextRun)}
        </InfoRow>
      )}
      <InfoRow icon={<RowIcon color="teal"><DocIcon size={18} /></RowIcon>} label="Template">
        {s.template.name} ({s.template.language})
      </InfoRow>
      <InfoRow icon={<RowIcon color="gray"><KeyIcon size={18} /></RowIcon>} label="Turiya API Key">
        {s.turiya.apiKeySet ? 'Set' : notSet}
      </InfoRow>
      <InfoRow icon={<RowIcon color="green"><PhoneIcon size={17} /></RowIcon>} label="WABA Number">
        {s.turiya.wabaNumber || notSet}
      </InfoRow>
      <InfoRow icon={<RowIcon color="blue"><GlobeIcon size={18} /></RowIcon>} label="API Address">
        {s.turiya.baseUrl || notSet}
      </InfoRow>
    </Group>
  );
}

// Read-only check with Turiya: is the key right, and is the template there? Sends no message.
function ConnectionGroup() {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);

  async function check() {
    setBusy(true);
    setResult(null);
    try {
      setResult(await api('/turiya-check', { method: 'POST' }));
    } catch (err) {
      setResult({ ok: false, error: err.message });
    } finally {
      setBusy(false);
    }
  }

  let footer = 'Asks Turiya for your template list to confirm the API key works. No message is sent.';
  if (result && !result.ok) footer = <span className="text-red">{result.error}</span>;
  if (result?.ok) {
    const m = result.templateMatches?.[0];
    const langMismatch = m?.language && String(m.language).toLowerCase() !== String(result.templateLang).toLowerCase();
    footer = result.templateFound ? (
      <>
        <span className="text-green">Connected — the API key works.</span> Template “{result.templateName}” found
        {m?.language ? `, language ${m.language}` : ''}
        {m?.status ? `, status ${m.status}` : ''}.
        {langMismatch && <span className="text-red"> The language differs from TEMPLATE_LANG ({result.templateLang}) in server/.env.</span>}
      </>
    ) : (
      <>
        <span className="text-green">Connected — the API key works.</span>{' '}
        <span className="text-red">But template “{result.templateName}” was not found.</span>
        {result.otherTemplates?.length ? ` Templates on this account: ${result.otherTemplates.join(', ')}.` : ''}
      </>
    );
  }

  return (
    <Group header="Connection" footer={footer}>
      <NavRow
        icon={<RowIcon color="green"><GlobeIcon size={18} /></RowIcon>}
        label={busy ? 'Checking…' : 'Check Turiya Connection'}
        chevron={false}
        disabled={busy}
        detail={result ? (result.ok ? <span className="text-green">OK</span> : <span className="text-red">Problem</span>) : undefined}
        onClick={check}
      />
    </Group>
  );
}

function TestMessageGroup({ dryRun }) {
  const toast = useToast();
  const [mobile, setMobile] = useState('');
  const [name, setName] = useState('');
  const [forceLive, setForceLive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);

  async function send() {
    if (!mobile.trim() || busy) return;
    setBusy(true);
    setResult(null);
    try {
      const data = await api('/send-test', { method: 'POST', body: { mobile, name, forceLive: Boolean(dryRun && forceLive) } });
      setResult({ ok: true, data });
      toast(data.dryRun ? 'Logged (test mode)' : 'Test message sent', 'success');
    } catch (err) {
      setResult({ ok: false, error: err.message, data: err.data });
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  const footer = result
    ? result.ok
      ? result.data.dryRun
        ? 'Test mode: nothing was sent. This is what would be sent:'
        : 'Turiya accepted the message. Check WhatsApp on that phone.'
      : <span className="text-red">{result.error}</span>
    : dryRun
      ? forceLive
        ? 'This ONE message will really be sent on WhatsApp. Daily sending stays in test mode.'
        : 'Test mode is on, so this only shows what would be sent. Turn on “Send for real” to receive it on WhatsApp.'
      : 'Sends the birthday template to one number, to check that everything works.';

  return (
    <section className="group">
      <div className="group-header">
        <span>Test Message</span>
      </div>
      <form
        className="group-body"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <label className="row">
          <span className="row-label">Mobile</span>
          <input value={mobile} onChange={(e) => setMobile(e.target.value)} inputMode="tel" placeholder="98765 43210" aria-label="Mobile number" />
        </label>
        <label className="row">
          <span className="row-label">Name</span>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Test" aria-label="Name in the message" />
        </label>
        {dryRun && (
          <div className="row">
            <span className="row-main">Send for real</span>
            <Switch checked={forceLive} onChange={setForceLive} label="Send this test message for real" />
          </div>
        )}
        <button type="submit" className="row row-action" disabled={busy || !mobile.trim()}>
          {busy ? 'Sending…' : 'Send Test Message'}
        </button>
      </form>
      <div className="group-footer">
        {footer}
        {result?.data?.response && <pre className="code">{JSON.stringify(result.data.response, null, 2)}</pre>}
      </div>
    </section>
  );
}

function InstallGroup() {
  const [, force] = useState(0);
  useEffect(() => onInstallChange(() => force((n) => n + 1)), []);

  if (isStandalone()) {
    return (
      <Group header="On this phone">
        <InfoRow icon={<RowIcon color="blue"><InstallIcon size={18} /></RowIcon>} label="App">
          <span className="text-green">Installed</span>
        </InfoRow>
      </Group>
    );
  }

  return (
    <Group
      header="On this phone"
      footer={
        isIos()
          ? 'In Safari, tap the Share button, then “Add to Home Screen”.'
          : 'In Chrome, tap ⋮ (top right), then “Install app” or “Add to Home screen”.'
      }
    >
      {canInstall() ? (
        <NavRow icon={<RowIcon color="blue"><InstallIcon size={18} /></RowIcon>} label="Install App" onClick={promptInstall} />
      ) : (
        <InfoRow icon={<RowIcon color="blue"><InstallIcon size={18} /></RowIcon>} label="Install App">
          See below
        </InfoRow>
      )}
    </Group>
  );
}

function DataGroup({ onPassword }) {
  const toast = useToast();
  const [deleting, setDeleting] = useState(false);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);

  async function deleteAll() {
    setBusy(true);
    try {
      const data = await api('/people', { method: 'DELETE', body: { confirm: typed } });
      toast(`${data.deleted.toLocaleString('en-IN')} people deleted`, 'success');
      setDeleting(false);
      setTyped('');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Group header="Data & security" footer="Keep a backup copy of the list somewhere safe.">
        <NavRow
          icon={<RowIcon color="green"><DownloadIcon size={18} /></RowIcon>}
          label="Export All People (CSV)"
          chevron={false}
          onClick={() => downloadFile('/people/export', 'birthdays.csv').catch((err) => toast(err.message, 'error'))}
        />
        <NavRow icon={<RowIcon color="gray"><LockIcon size={17} /></RowIcon>} label="Change Password" onClick={onPassword} />
        <NavRow icon={<RowIcon color="red"><TrashIcon size={18} /></RowIcon>} label={<span className="text-red">Delete All People</span>} chevron={false} onClick={() => setDeleting(true)} />
      </Group>

      {deleting && (
        <Alert
          title="Delete All People?"
          message="This cannot be undone. Export a backup first. The message log is kept. Type DELETE to confirm."
          confirmLabel="Delete"
          destructive
          busy={busy}
          confirmDisabled={typed !== 'DELETE'}
          onConfirm={deleteAll}
          onCancel={() => {
            setDeleting(false);
            setTyped('');
          }}
        >
          <input value={typed} onChange={(e) => setTyped(e.target.value)} autoCapitalize="characters" placeholder="DELETE" aria-label="Type DELETE" />
        </Alert>
      )}
    </>
  );
}

function PasswordSheet({ onClose }) {
  const { replaceToken } = useAuth();
  const toast = useToast();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [repeat, setRepeat] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const ready = current && next.length >= 8 && repeat;

  async function save() {
    if (!ready || busy) return;
    setError('');
    if (next !== repeat) return setError('The two new passwords are not the same.');
    setBusy(true);
    try {
      const data = await api('/auth/change-password', { method: 'POST', body: { currentPassword: current, newPassword: next } });
      replaceToken(data.token);
      toast('Password changed', 'success');
      onClose();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <Sheet title="Change Password" onClose={onClose} doneLabel={busy ? 'Saving…' : 'Save'} onDone={save} doneDisabled={!ready || busy}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <Group footer={error ? <span className="inline-error">{error}</span> : 'At least 8 characters. Other phones will need to log in again.'}>
          <label className="row">
            <input type="password" value={current} onChange={(e) => setCurrent(e.target.value)} placeholder="Current password" autoComplete="current-password" aria-label="Current password" />
          </label>
          <label className="row">
            <input type="password" value={next} onChange={(e) => setNext(e.target.value)} placeholder="New password" autoComplete="new-password" aria-label="New password" />
          </label>
          <label className="row">
            <input type="password" value={repeat} onChange={(e) => setRepeat(e.target.value)} placeholder="Repeat new password" autoComplete="new-password" aria-label="Repeat new password" />
          </label>
        </Group>
        <button type="submit" hidden />
      </form>
    </Sheet>
  );
}
