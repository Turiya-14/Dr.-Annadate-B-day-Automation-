// Messages — the log of every send attempt (tap one to see Turiya's reply).
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { useDebounced } from '../hooks.js';
import { Badge, Empty, ErrorBox, Spinner } from '../components/ui.jsx';
import { SearchIcon } from '../components/Icons.jsx';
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

  return (
    <div className="stack">
      <div className="segmented" role="tablist" aria-label="Status">
        {[
          ['', 'All'],
          ['sent', 'Sent'],
          ['failed', 'Failed'],
        ].map(([value, label]) => (
          <button key={value || 'all'} type="button" role="tab" aria-selected={status === value} className={status === value ? 'active' : ''} onClick={() => setStatus(value)}>
            {label}
          </button>
        ))}
      </div>

      <div className="filters">
        <select value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Type">
          <option value="">All types</option>
          <option value="birthday">Birthday wishes</option>
          <option value="test">Test messages</option>
        </select>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Date" />
      </div>

      <div className="search-box">
        <SearchIcon size={20} />
        <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name or mobile" aria-label="Search name or mobile" />
      </div>

      <div className="row-between">
        <span className="muted">{loading && page === 1 ? 'Loading…' : plural(total, 'message')}</span>
        {(status || kind || date || search) && (
          <button
            type="button"
            className="link-btn"
            onClick={() => {
              setStatus('');
              setKind('');
              setDate('');
              setSearch('');
            }}
          >
            Clear filters
          </button>
        )}
      </div>

      {error && <ErrorBox message={error} onRetry={() => load(1)} />}
      {!loading && !error && items.length === 0 && <Empty emoji="📭" title="No messages yet">Messages appear here after the first send.</Empty>}

      <ul className="list">
        {items.map((m) => {
          const open = openId === m.id;
          return (
            <li key={m.id} className="list-item log-item">
              <button type="button" className="log-head" onClick={() => setOpenId(open ? null : m.id)} aria-expanded={open}>
                <div className="list-main">
                  <div className="list-title">{m.name || '—'}</div>
                  <div className="list-sub">
                    {formatMobile(m.mobile)} · {formatDateTime(m.sent_at)}
                  </div>
                  <div className="badges">
                    {m.status === 'sent' ? <Badge tone="green">✓ Sent</Badge> : <Badge tone="red">Failed</Badge>}
                    {m.kind === 'test' && <Badge tone="blue">Test message</Badge>}
                    {m.dry_run ? <Badge tone="amber">Dry run</Badge> : null}
                    <Badge tone="grey">{m.template}</Badge>
                  </div>
                </div>
                <span className={`chevron${open ? ' open' : ''}`} aria-hidden="true">
                  ›
                </span>
              </button>
              {open && (
                <div className="log-body">
                  <div className="tiny muted">Sent at {formatDateTime(m.sent_at, { full: true })} · Reply from the API:</div>
                  <pre className="code">{prettyJson(m.api_response)}</pre>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {loading && page === 1 && items.length === 0 && <Spinner />}
      {items.length < total && (
        <button type="button" className="btn btn-secondary btn-block" onClick={() => load(page + 1)} disabled={loading}>
          {loading ? 'Loading…' : `Load more (${total - items.length} left)`}
        </button>
      )}
    </div>
  );
}
