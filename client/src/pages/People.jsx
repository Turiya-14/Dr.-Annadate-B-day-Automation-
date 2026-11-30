// People — search, add, edit, delete, and switch wishes on/off per person.
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, downloadFile } from '../api.js';
import { useDebounced } from '../hooks.js';
import { useToast } from '../toast.jsx';
import { Avatar, Empty, ErrorBox, Spinner, Switch } from '../components/ui.jsx';
import { ConfirmDialog } from '../components/Modal.jsx';
import PersonForm from '../components/PersonForm.jsx';
import { PlusIcon, SearchIcon, EditIcon, TrashIcon, DownloadIcon } from '../components/Icons.jsx';
import { birthdayText, formatMobile, plural } from '../utils.js';

const PAGE_SIZE = 50;

export default function People() {
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [sort, setSort] = useState('name');
  const query = useDebounced(search.trim(), 300);

  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [editing, setEditing] = useState(null); // {} = new person, {id…} = edit
  const [deleting, setDeleting] = useState(null);
  const [busy, setBusy] = useState(false);

  const requestRef = useRef(0);

  const load = useCallback(
    async (pageToLoad = 1) => {
      const requestId = ++requestRef.current; // ignore answers to older searches
      setLoading(true);
      setError('');
      try {
        const params = new URLSearchParams({ q: query, status, sort, page: String(pageToLoad), pageSize: String(PAGE_SIZE) });
        const data = await api(`/people?${params}`);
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
    [query, status, sort],
  );

  useEffect(() => {
    load(1);
  }, [load]);

  async function toggleWishes(person, on) {
    // Update the screen immediately, undo if the server says no.
    setItems((list) => list.map((p) => (p.id === person.id ? { ...p, opted_in: on ? 1 : 0 } : p)));
    try {
      await api(`/people/${person.id}`, { method: 'PATCH', body: { opted_in: on ? 1 : 0 } });
      toast(on ? `Wishes ON for ${person.name}` : `Wishes OFF for ${person.name}`, 'success');
    } catch (err) {
      setItems((list) => list.map((p) => (p.id === person.id ? person : p)));
      toast(err.message, 'error');
    }
  }

  function onSaved(saved, wasEdit) {
    setEditing(null);
    toast(wasEdit ? 'Saved' : `${saved.name} added`, 'success');
    if (wasEdit) setItems((list) => list.map((p) => (p.id === saved.id ? saved : p)));
    else load(1);
  }

  async function confirmDelete() {
    setBusy(true);
    try {
      await api(`/people/${deleting.id}`, { method: 'DELETE' });
      setItems((list) => list.filter((p) => p.id !== deleting.id));
      setTotal((t) => t - 1);
      toast(`${deleting.name} deleted`, 'success');
      setDeleting(null);
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function exportCsv() {
    try {
      await downloadFile('/people/export', 'birthdays.csv');
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  return (
    <div className="stack">
      <div className="search-box">
        <SearchIcon size={20} />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search name or mobile"
          aria-label="Search name or mobile"
          enterKeyHint="search"
        />
      </div>

      <div className="filters">
        <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter">
          <option value="">Everyone</option>
          <option value="opted_in">Wishes ON</option>
          <option value="opted_out">Wishes OFF</option>
        </select>
        <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort">
          <option value="name">Sort: Name</option>
          <option value="birthday">Sort: Birthday (Jan → Dec)</option>
          <option value="recent">Sort: Recently added</option>
        </select>
      </div>

      <div className="row-between">
        <span className="muted">{loading && page === 1 ? 'Loading…' : plural(total, 'person', 'people')}</span>
        <div className="row-gap">
          <button type="button" className="btn btn-secondary btn-small" onClick={exportCsv} aria-label="Download all as CSV">
            <DownloadIcon size={18} /> CSV
          </button>
          <button type="button" className="btn btn-primary btn-small" onClick={() => setEditing({})}>
            <PlusIcon size={18} /> Add
          </button>
        </div>
      </div>

      {error && <ErrorBox message={error} onRetry={() => load(1)} />}

      {!loading && !error && items.length === 0 && (
        <Empty emoji="👥" title={query || status ? 'Nobody matches' : 'No people yet'}>
          {query || status ? 'Try another search.' : 'Add a person, or upload your Excel/CSV file from the Upload tab.'}
        </Empty>
      )}

      <ul className="list">
        {items.map((p) => (
          <li key={p.id} className={`list-item person${p.opted_in ? '' : ' is-muted'}`}>
            <Avatar name={p.name} muted={!p.opted_in} />
            <div className="list-main">
              <div className="list-title">{p.name}</div>
              <div className="list-sub">{formatMobile(p.mobile)}</div>
              <div className="list-sub">🎂 {birthdayText(p)}</div>
              {p.notes && <div className="list-note">{p.notes}</div>}
              <div className="person-actions">
                <button type="button" className="link-btn" onClick={() => setEditing(p)}>
                  <EditIcon size={16} /> Edit
                </button>
                <button type="button" className="link-btn danger" onClick={() => setDeleting(p)}>
                  <TrashIcon size={16} /> Delete
                </button>
              </div>
            </div>
            <div className="person-toggle">
              <Switch checked={Boolean(p.opted_in)} onChange={(on) => toggleWishes(p, on)} />
              <span className="tiny muted">{p.opted_in ? 'Wishes on' : 'Wishes off'}</span>
            </div>
          </li>
        ))}
      </ul>

      {loading && page === 1 && items.length === 0 && <Spinner />}
      {items.length < total && (
        <button type="button" className="btn btn-secondary btn-block" onClick={() => load(page + 1)} disabled={loading}>
          {loading ? 'Loading…' : `Load more (${total - items.length} left)`}
        </button>
      )}

      {editing && <PersonForm person={editing.id ? editing : null} onSaved={onSaved} onClose={() => setEditing(null)} />}
      {deleting && (
        <ConfirmDialog
          title="Delete this person?"
          message={`${deleting.name} (${formatMobile(deleting.mobile)}) will be removed. Their old messages stay in the log.`}
          confirmLabel="Delete"
          danger
          busy={busy}
          onConfirm={confirmDelete}
          onCancel={() => setDeleting(null)}
        />
      )}
    </div>
  );
}
