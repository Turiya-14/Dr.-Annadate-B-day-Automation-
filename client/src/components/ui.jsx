// ui.jsx — small building blocks used on many screens.

const AVATAR_COLORS = ['#FDBA74', '#FCA5A5', '#F9A8D4', '#C4B5FD', '#93C5FD', '#86EFAC', '#FDE68A', '#A5F3FC'];

/** Round badge with the person's first letter. */
export function Avatar({ name, muted }) {
  const text = String(name || '?').trim();
  const letter = Array.from(text)[0]?.toUpperCase() || '?';
  let hash = 0;
  for (const ch of text) hash = (hash * 31 + ch.codePointAt(0)) >>> 0;
  return (
    <span className={`avatar${muted ? ' avatar-muted' : ''}`} style={{ background: AVATAR_COLORS[hash % AVATAR_COLORS.length] }} aria-hidden="true">
      {letter}
    </span>
  );
}

/** Coloured label: Sent / Failed / Waiting / Wishes off … */
export function Badge({ tone = 'grey', children }) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}

export function MessageStatusBadge({ status, optedIn = true }) {
  if (!optedIn) return <Badge tone="grey">Wishes off</Badge>;
  if (status === 'sent') return <Badge tone="green">✓ Sent</Badge>;
  if (status === 'failed') return <Badge tone="red">Failed</Badge>;
  return <Badge tone="amber">Waiting</Badge>;
}

export function Spinner({ label = 'Loading…' }) {
  return (
    <div className="spinner-wrap" role="status">
      <span className="spinner" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}

export function Empty({ emoji = '🎂', title, children }) {
  return (
    <div className="empty">
      <div className="empty-emoji" aria-hidden="true">
        {emoji}
      </div>
      <p className="empty-title">{title}</p>
      {children && <p className="muted">{children}</p>}
    </div>
  );
}

export function ErrorBox({ message, onRetry }) {
  return (
    <div className="alert alert-error" role="alert">
      <span>{message}</span>
      {onRetry && (
        <button type="button" className="btn btn-small btn-secondary" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}

export function Stat({ label, value, tone }) {
  return (
    <div className={`stat${tone ? ` stat-${tone}` : ''}`}>
      <div className="stat-value">{value}</div>
      <div className="stat-label">{label}</div>
    </div>
  );
}

/** On/off switch (looks like a phone settings toggle). */
export function Switch({ checked, onChange, label, disabled }) {
  return (
    <label className="switch">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} disabled={disabled} />
      <span className="switch-track" aria-hidden="true">
        <span className="switch-thumb" />
      </span>
      {label && <span className="switch-label">{label}</span>}
    </label>
  );
}
