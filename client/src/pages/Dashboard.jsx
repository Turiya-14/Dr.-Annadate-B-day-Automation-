// Dashboard — today's birthdays, today's results, "Send now", and the next 7 days.
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { useApi } from '../hooks.js';
import { useToast } from '../toast.jsx';
import { Avatar, ErrorBox, MessageStatusBadge, Spinner, Stat, Empty, Badge } from '../components/ui.jsx';
import { ConfirmDialog } from '../components/Modal.jsx';
import { SendIcon, RefreshIcon } from '../components/Icons.jsx';
import { ageText, dayLabel, formatDateTime, formatMobile, longDate, plural } from '../utils.js';

export default function Dashboard() {
  const { data, loading, error, reload } = useApi('/dashboard');
  const toast = useToast();
  const [confirming, setConfirming] = useState(false);
  const [progress, setProgress] = useState(null); // the run in progress
  const pollRef = useRef(null);

  const stopPolling = () => {
    clearTimeout(pollRef.current);
    pollRef.current = null;
  };

  // Ask the server every 1.5 s how the run is going, until it is finished.
  const poll = useCallback(async () => {
    try {
      const status = await api('/run-status');
      if (status.running) {
        setProgress(status.current);
        pollRef.current = setTimeout(poll, 1500);
      } else {
        setProgress(null);
        stopPolling();
        const last = status.last;
        if (last) {
          const text = `Done: ${last.sent} sent, ${last.failed} failed${last.skipped ? `, ${last.skipped} already sent earlier` : ''}`;
          toast(text, last.failed ? 'error' : 'success');
        }
        reload({ quiet: true });
      }
    } catch (err) {
      stopPolling();
      setProgress(null);
      toast(err.message, 'error');
    }
  }, [reload, toast]);

  // If a run was already going when the screen opened, show its progress.
  useEffect(() => {
    if (data?.job?.running && !pollRef.current) {
      setProgress(data.job.current);
      pollRef.current = setTimeout(poll, 1500);
    }
  }, [data, poll]);

  useEffect(() => stopPolling, []);

  async function sendNow() {
    setConfirming(false);
    try {
      await api('/run-today-now', { method: 'POST' });
    } catch (err) {
      if (err.status !== 409) return toast(err.message, 'error'); // 409 = already running → just watch it
    }
    setProgress({ total: data?.counts?.today ?? 0, done: 0 });
    poll();
  }

  if (loading && !data) return <Spinner />;
  if (error && !data) return <ErrorBox message={error} onRetry={() => reload()} />;
  if (!data) return null;

  const { counts, today, upcoming, job } = data;
  const nothingToSend = counts.pending === 0 && counts.failed === 0;
  const upcomingCount = upcoming.reduce((n, d) => n + d.people.length, 0);

  return (
    <div className="stack">
      <div className="row-between">
        <p className="muted date-line">{longDate(data.date)}</p>
        <button type="button" className="icon-btn" onClick={() => reload()} aria-label="Refresh">
          <RefreshIcon size={20} />
        </button>
      </div>

      <section className="stats">
        <Stat label="Birthdays today" value={counts.today} />
        <Stat label="Sent" value={counts.sent} tone="green" />
        <Stat label="Failed" value={counts.failed} tone={counts.failed ? 'red' : undefined} />
      </section>

      <section className="card">
        {progress ? (
          <div className="progress-box" role="status">
            <p className="progress-text">
              Sending… {progress.done ?? 0} of {progress.total ?? '?'}
            </p>
            <div className="progress">
              <div className="progress-bar" style={{ width: `${progress.total ? Math.round(((progress.done || 0) / progress.total) * 100) : 5}%` }} />
            </div>
          </div>
        ) : (
          <button type="button" className="btn btn-primary btn-block btn-large" onClick={() => setConfirming(true)} disabled={counts.today === 0 || nothingToSend}>
            <SendIcon size={20} /> Send today's wishes now
          </button>
        )}
        <p className="muted small center mt-8">
          {counts.today === 0
            ? 'No one to wish today.'
            : nothingToSend
              ? 'Everyone has been wished today. 🎉'
              : `${plural(counts.pending, 'person', 'people')} waiting${counts.failed ? `, ${counts.failed} failed (will be retried)` : ''}.`}
          <br />
          Sends automatically every day at {data.sendTime} (India time).
          {data.nextRun && <> Next: {formatDateTime(data.nextRun)}.</>}
        </p>
        {job?.last && (
          <p className="muted small center">
            Last run: {formatDateTime(job.last.finished_at)} · {job.last.sent} sent, {job.last.failed} failed
            {job.last.dry_run ? ' (test mode)' : ''}
          </p>
        )}
        {!data.dryRun && !data.turiyaConfigured && (
          <div className="alert alert-error mt-8">Turiya API settings are missing on the server — messages will fail. See Settings.</div>
        )}
      </section>

      <section>
        <h2 className="section-title">🎂 Today's birthdays</h2>
        {today.length === 0 ? (
          <Empty title="No birthdays today" />
        ) : (
          <ul className="list">
            {today.map((p) => (
              <li key={p.id} className={`list-item${p.opted_in ? '' : ' is-muted'}`}>
                <Avatar name={p.name} muted={!p.opted_in} />
                <div className="list-main">
                  <div className="list-title">{p.name}</div>
                  <div className="list-sub">
                    {formatMobile(p.mobile)}
                    {p.age !== null && p.age !== undefined && <> · {ageText(p.age)}</>}
                  </div>
                </div>
                <MessageStatusBadge status={p.message_status} optedIn={Boolean(p.opted_in)} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="section-title">Next 7 days</h2>
        {upcomingCount === 0 ? (
          <Empty emoji="📅" title="No birthdays in the next 7 days" />
        ) : (
          upcoming
            .filter((d) => d.people.length)
            .map((d) => (
              <div key={d.date} className="day-group">
                <div className="day-label">
                  {dayLabel(d.date, data.date)} <Badge tone="grey">{d.people.length}</Badge>
                </div>
                <ul className="list">
                  {d.people.map((p) => (
                    <li key={p.id} className={`list-item compact${p.opted_in ? '' : ' is-muted'}`}>
                      <Avatar name={p.name} muted={!p.opted_in} />
                      <div className="list-main">
                        <div className="list-title">{p.name}</div>
                        <div className="list-sub">
                          {formatMobile(p.mobile)}
                          {p.age !== null && p.age !== undefined && <> · {ageText(p.age)}</>}
                        </div>
                      </div>
                      {!p.opted_in && <Badge tone="grey">Wishes off</Badge>}
                    </li>
                  ))}
                </ul>
              </div>
            ))
        )}
      </section>

      {confirming && (
        <ConfirmDialog
          title="Send today's wishes?"
          message={
            data.dryRun
              ? 'Test mode is ON: messages will only be written to the log, not sent on WhatsApp.'
              : `WhatsApp birthday wishes will be sent now to everyone with a birthday today who hasn't received one yet (${plural(counts.pending + counts.failed, 'person', 'people')}).`
          }
          confirmLabel="Send now"
          onConfirm={sendNow}
          onCancel={() => setConfirming(false)}
        />
      )}
    </div>
  );
}
