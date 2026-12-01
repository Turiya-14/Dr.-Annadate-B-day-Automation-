// Message Log — every send attempt; tap one to see Turiya's reply.
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { useDebounced } from '../hooks.js';
import PageHeader from '../components/PageHeader.jsx';
import { Empty, ErrorGroup, Group, Loading, Segmented } from '../components/ui.jsx';
import { AlertCircle, CheckCircle, ChevronRight, LogIcon, SearchIcon } from '../components/Icons.jsx';
import { formatDateTime, formatMobile, plural, prettyJson } from '../utils.js';

const PAGE_SIZE = 50;

export default function Messages() {
  const [status, setStatus] = useState('');
  const [kind, setKind] = useState('');
  const [date, setDate] = useState('');
  const [search, setSearch] = useState('');
  const query = useDebounced(search.trim(), 300);

  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [openId, setOpenId] = useState(null);
  const requestRef = useRef(0);

  const load = useCallback(
    async (pageToLoad = 1) => {
      const requestId = ++requestRef.current;
      setLoading(true);
      setError('');
      try {
        const params = new URLSearchParams({ status, kind, date, q: query, page: String(pageToLoad), pageSize: String(PAGE_SIZE) });
        const data = await api(`/messages?${params}`);
        if (requestId !== requestRef.current) return;
        setItems((old) => (pageToLoad === 1 ? data.items : [...old, ...data.items]));
        setTotal(data.total);
        setPage(pageToLoad);
      } catch (err) {
        if (requestId === requestRef.current) setError(err.message);
      } finally {
        if (requestId === requestRef.current) setLoading(false);
      }
    },
    [status, kind, date, query],
  );

  useEffect(() => {
    load(1);
  }, [load]);

  const filtered = Boolean(status || kind || date || search);

  return (
    <>
      <PageHeader title="Message Log" />

      <div className="searchbar">
        <SearchIcon size={16} />
        <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name or number" aria-label="Search" />
      </div>

      <Segmented
        label="Status"
        value={status}
        onChange={setStatus}
        options={[
          ['', 'All'],
          ['sent', 'Sent'],
          ['failed', 'Failed'],
        ]}
      />

      <Group>
        <label className="row">
          <span className="row-main">Type</span>
          <select className="menu-select" value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Type">
            <option value="">All</option>
            <option value="birthday">Birthday Wishes</option>
            <option value="test">Test Messages</option>
          </select>
        </label>
        <label className="row">
          <span className="row-main">Date</span>
          <input type="date" className="date-input" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Date" />
        </label>
        {filtered && (
          <button
            type="button"
            className="row row-action"
            onClick={() => {
              setStatus('');
              setKind('');
              setDate('');
              setSearch('');
            }}
          >
            Clear Filters
          </button>
        )}
      </Group>

      <div className="toolbar">
        <span>{loading && page === 1 ? 'Loading…' : plural(total, 'message')}</span>
      </div>

      {error && <ErrorGroup message={error} onRetry={() => load(1)} />}

      {!error && (
        <Group>
          {loading && items.length === 0 && <Loading />}
          {!loading && items.length === 0 && (
            <Empty icon={<LogIcon size={40} />} title="No Messages">
              Messages appear here after the first send.
            </Empty>
          )}
          {items.map((m) => {
            const open = openId === m.id;
            return (
              <div key={m.id} className="row-wrap">
                <button type="button" className="row" onClick={() => setOpenId(open ? null : m.id)} aria-expanded={open}>
                  <div className="row-main">
                    <div className="row-title">{m.name || '—'}</div>
                    <div className="row-sub">
                      {formatMobile(m.mobile)} · {formatDateTime(m.sent_at)}
                    </div>
                    {(m.dry_run || m.kind === 'test') && (
                      <div className="tags">
                        {m.kind === 'test' && <span className="tag tag-blue">Test message</span>}
                        {m.dry_run ? <span className="tag tag-orange">Test mode</span> : null}
                      </div>
                    )}
                  </div>
                  {m.status === 'sent' ? (
                    <span className="status text-green">
                      <CheckCircle size={17} /> Sent
                    </span>
                  ) : (
                    <span className="status text-red">
                      <AlertCircle size={17} /> Failed
                    </span>
                  )}
                  <ChevronRight className={`row-chevron${open ? ' open' : ''}`} />
                </button>
                {open && (
                  <div style={{ padding: '0 16px 14px' }}>
                    <div className="row-note">
                      {formatDateTime(m.sent_at, { full: true })} · template {m.template} · reply from the API:
                    </div>
                    <pre className="code">{prettyJson(m.api_response)}</pre>
                  </div>
                )}
              </div>
            );
          })}
          {items.length < total && (
            <button type="button" className="row row-action" onClick={() => load(page + 1)} disabled={loading}>
              {loading ? 'Loading…' : `Load More (${(total - items.length).toLocaleString('en-IN')} left)`}
            </button>
          )}
        </Group>
      )}
    </>
  );
}
