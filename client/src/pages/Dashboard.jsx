// Today — today's birthdays, today's results, "Send now", and the next 7 days.
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { useApi } from '../hooks.js';
import { useToast } from '../toast.jsx';
import PageHeader from '../components/PageHeader.jsx';
import { Alert } from '../components/Modal.jsx';
import { Avatar, Empty, ErrorGroup, Group, Loading, MessageStatus } from '../components/ui.jsx';
import { AlertCircle, CheckCircle, ChevronRight, GiftIcon, SendIcon } from '../components/Icons.jsx';
import { ageText, dayLabel, eyebrowDate, formatDateTime, formatMobile, plural } from '../utils.js';

const TODAY_PREVIEW = 10;

function PersonLine({ p, right }) {
  return (
    <div className={`row has-avatar${p.opted_in ? '' : ' is-muted'}`}>
      <Avatar name={p.name} muted={!p.opted_in} />
      <div className="row-main">
        <div className="row-title">{p.name}</div>
        <div className="row-sub">
          {formatMobile(p.mobile)}
          {p.age !== null && p.age !== undefined && <> · {ageText(p.age)}</>}
        </div>
      </div>
      {right}
    </div>
  );
}

export default function Dashboard() {
  const { data, loading, error, reload } = useApi('/dashboard');
  const toast = useToast();
  const [confirming, setConfirming] = useState(false);
  const [progress, setProgress] = useState(null);
  const [showAllToday, setShowAllToday] = useState(false);
  const [openDay, setOpenDay] = useState(null);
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
        if (last) toast(`${last.sent} sent${last.failed ? `, ${last.failed} failed` : ''}`, last.failed ? 'error' : 'success');
        reload({ quiet: true });
      }
    } catch (err) {
      stopPolling();
      setProgress(null);
      toast(err.message, 'error');
    }
  }, [reload, toast]);

  // A run already going when the screen opened? Show its progress.
  useEffect(() => {
    if (data?.job?.running && !pollRef.current) {
      setProgress(data.job.current);
      pollRef.current = setTimeout(poll, 1500);
    }
  }, [data, poll]);

  // Refresh when the app comes back to the front (like native iPhone apps).
  useEffect(() => {
    const onVisible = () => document.visibilityState === 'visible' && reload({ quiet: true });
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      stopPolling();
    };
  }, [reload]);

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

  if (loading && !data) {
    return (
      <>
        <PageHeader title="Birthdays" />
        <Loading />
      </>
    );
  }
  if (error && !data) {
    return (
      <>
        <PageHeader title="Birthdays" />
        <ErrorGroup message={error} onRetry={() => reload()} />
      </>
    );
  }
  if (!data) return null;

  const { counts, today, upcoming, job } = data;
  const toSend = counts.pending + counts.failed;
  const shownToday = showAllToday ? today : today.slice(0, TODAY_PREVIEW);

  const statusLine =
    counts.today === 0
      ? 'No birthdays today.'
      : toSend === 0
        ? 'Everyone has been wished today.'
        : `${plural(counts.pending, 'person', 'people')} waiting${counts.failed ? `, ${counts.failed} failed (tap to retry)` : ''}.`;

  return (
    <>
      <PageHeader title="Birthdays" eyebrow={eyebrowDate(data.date)} />

      <div className="tiles">
        <div className="tile">
          <div className="tile-label text-orange">
            <GiftIcon size={15} /> Today
          </div>
          <div className="tile-value">{counts.today}</div>
        </div>
        <div className="tile">
          <div className="tile-label text-green">
            <CheckCircle size={15} /> Sent
          </div>
          <div className="tile-value">{counts.sent}</div>
        </div>
        <div className="tile">
          <div className={`tile-label ${counts.failed ? 'text-red' : 'text-gray'}`}>
            <AlertCircle size={15} /> Failed
          </div>
          <div className="tile-value">{counts.failed}</div>
        </div>
      </div>

      <Group
        footer={
          <>
            {statusLine} Wishes go out automatically every day at {data.sendTime} India time
            {data.nextRun ? ` · next ${formatDateTime(data.nextRun)}` : ''}.
            {job?.last && (
              <>
                <br />
                Last run {formatDateTime(job.last.finished_at)}: {job.last.sent} sent, {job.last.failed} failed{job.last.dry_run ? ' (test mode)' : ''}.
              </>
            )}
            {!data.dryRun && !data.turiyaConfigured && (
              <>
                <br />
                <span className="text-red">Turiya settings are missing on the server, so sending will fail.</span>
              </>
            )}
          </>
        }
      >
        {progress ? (
          <div className="row" role="status">
            <div className="row-main">
              <div className="row-title">
                Sending… {progress.done ?? 0} of {progress.total ?? '?'}
              </div>
              <div className="progress">
                <div className="progress-bar" style={{ width: `${progress.total ? Math.round(((progress.done || 0) / progress.total) * 100) : 4}%` }} />
              </div>
            </div>
          </div>
        ) : (
          <button type="button" className="row row-action" onClick={() => setConfirming(true)} disabled={toSend === 0}>
            <SendIcon size={18} /> Send Today's Wishes Now
          </button>
        )}
      </Group>

      <Group header="Today" headerRight={today.length ? plural(today.length, 'person', 'people') : null}>
        {today.length === 0 ? (
          <Empty title="No birthdays today" />
        ) : (
          <>
            {shownToday.map((p) => (
              <PersonLine key={p.id} p={p} right={<MessageStatus status={p.message_status} optedIn={Boolean(p.opted_in)} />} />
            ))}
            {today.length > TODAY_PREVIEW && (
              <button type="button" className="row row-action" onClick={() => setShowAllToday((v) => !v)}>
                {showAllToday ? 'Show Less' : `Show All ${today.length}`}
              </button>
            )}
          </>
        )}
      </Group>

      <Group header="Next 7 Days" footer="Tap a day to see who it is.">
        {upcoming.map((d) => {
          const open = openDay === d.date;
          const hasPeople = d.people.length > 0;
          return (
            <div key={d.date} className="row-wrap">
              <button type="button" className="row" onClick={() => setOpenDay(open ? null : d.date)} disabled={!hasPeople} aria-expanded={open}>
                <span className="row-main">{dayLabel(d.date, data.date)}</span>
                <span className="row-detail">{hasPeople ? plural(d.people.length, 'birthday') : 'None'}</span>
                {hasPeople && <ChevronRight className={`row-chevron${open ? ' open' : ''}`} />}
              </button>
              {open && d.people.map((p) => <PersonLine key={p.id} p={p} right={!p.opted_in ? <span className="status text-faint">Off</span> : null} />)}
            </div>
          );
        })}
      </Group>

      {confirming && (
        <Alert
          title="Send Today's Wishes?"
          message={
            data.dryRun
              ? 'Test mode is on: the messages are only written to the log, nothing is sent on WhatsApp.'
              : `A WhatsApp birthday wish will be sent now to ${plural(toSend, 'person', 'people')}.`
          }
          confirmLabel="Send"
          onConfirm={sendNow}
          onCancel={() => setConfirming(false)}
        />
      )}
    </>
  );
}
