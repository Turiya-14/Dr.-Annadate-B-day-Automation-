// People — search, add, edit, delete, and switch wishes on/off per person (Contacts-style list).
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { useDebounced } from '../hooks.js';
import { useToast } from '../toast.jsx';
import PageHeader from '../components/PageHeader.jsx';
import PersonForm from '../components/PersonForm.jsx';
import { Alert } from '../components/Modal.jsx';
import { Avatar, Empty, ErrorGroup, Group, Loading, Segmented, Switch } from '../components/ui.jsx';
import { PersonCropIcon, PlusIcon, SearchIcon } from '../components/Icons.jsx';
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
    // Update the screen at once; undo if the server says no.
    setItems((list) => list.map((p) => (p.id === person.id ? { ...p, opted_in: on ? 1 : 0 } : p)));
    try {
      await api(`/people/${person.id}`, { method: 'PATCH', body: { opted_in: on ? 1 : 0 } });
      toast(on ? `Wishes on for ${person.name}` : `Wishes off for ${person.name}`, 'success');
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
      setEditing(null);
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  const filtered = Boolean(query || status);

  return (
    <>
      <PageHeader
        title="People"
        actions={
          <button type="button" className="nav-btn" onClick={() => setEditing({})} aria-label="Add person">
            <PlusIcon size={22} />
          </button>
        }
      />

      <div className="searchbar">
        <SearchIcon size={16} />
        <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, number or village" aria-label="Search" enterKeyHint="search" />
      </div>

      <Segmented
        label="Filter"
        value={status}
        onChange={setStatus}
        options={[
          ['', 'All'],
          ['opted_in', 'Wishes On'],
          ['opted_out', 'Wishes Off'],
        ]}
      />

      <div className="toolbar">
        <span>{loading && page === 1 ? 'Loading…' : plural(total, 'person', 'people')}</span>
        <select className="menu-select" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort">
          <option value="name">Sort by Name</option>
          <option value="birthday">Sort by Birthday</option>
          <option value="recent">Recently Added</option>
        </select>
      </div>

      {error && <ErrorGroup message={error} onRetry={() => load(1)} />}

      {!error && (
        <Group>
          {loading && items.length === 0 && <Loading />}
          {!loading && items.length === 0 && (
            <Empty icon={<PersonCropIcon size={44} />} title={filtered ? 'No Results' : 'No People Yet'}>
              {filtered ? 'Try a different search.' : 'Tap + to add someone, or upload your Excel file.'}
            </Empty>
          )}
          {items.map((p) => (
            <div
              key={p.id}
              className={`row has-avatar tappable${p.opted_in ? '' : ' is-muted'}`}
              role="button"
              tabIndex={0}
              onClick={() => setEditing(p)}
              onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), setEditing(p))}
              aria-label={`Edit ${p.name}`}
            >
              <Avatar name={p.name} muted={!p.opted_in} />
              <div className="row-main">
                <div className="row-title">{p.name}</div>
                <div className="row-sub">
                  {formatMobile(p.mobile)} · {birthdayText(p)}
                </div>
                {p.notes && <div className="row-note">{p.notes}</div>}
              </div>
              <Switch checked={Boolean(p.opted_in)} onChange={(on) => toggleWishes(p, on)} label={`Birthday wishes for ${p.name}`} />
            </div>
          ))}
          {items.length < total && (
            <button type="button" className="row row-action" onClick={() => load(page + 1)} disabled={loading}>
              {loading ? 'Loading…' : `Load More (${(total - items.length).toLocaleString('en-IN')} left)`}
            </button>
          )}
        </Group>
      )}

      {editing && (
        <PersonForm person={editing.id ? editing : null} onSaved={onSaved} onClose={() => setEditing(null)} onDelete={(p) => setDeleting(p)} />
      )}
      {deleting && (
        <Alert
          title={`Delete ${deleting.name}?`}
          message="They will be removed from the list. Their old messages stay in the log."
          confirmLabel="Delete"
          destructive
          busy={busy}
          onConfirm={confirmDelete}
          onCancel={() => setDeleting(null)}
        />
      )}
    </>
  );
}
