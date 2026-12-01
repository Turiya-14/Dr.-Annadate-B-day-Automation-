// ui.jsx — small building blocks in the iPhone style.
import { ChevronRight, CheckCircle, AlertCircle, ClockIcon } from './Icons.jsx';

/** A section of a grouped list: grey caption above, white rounded box, grey note below. */
export function Group({ header, headerRight, footer, children, className = '' }) {
  return (
    <section className={`group ${className}`}>
      {(header || headerRight) && (
        <div className="group-header">
          <span>{header}</span>
          {headerRight && <span>{headerRight}</span>}
        </div>
      )}
      <div className="group-body">{children}</div>
      {footer && <div className="group-footer">{footer}</div>}
    </section>
  );
}

/** Coloured rounded-square icon (like the iPhone Settings app). */
export function RowIcon({ color = 'blue', children }) {
  return <span className={`row-icon icon-${color}`}>{children}</span>;
}

/** A simple "label ........ value" row. */
export function InfoRow({ icon, label, children }) {
  return (
    <div className={`row${icon ? ' has-icon' : ''}`}>
      {icon}
      <span className="row-main">{label}</span>
      <span className="row-detail">{children}</span>
    </div>
  );
}

/** A tappable row that looks like an iOS link: label + optional value + chevron. */
export function NavRow({ icon, label, detail, onClick, chevron = true, disabled }) {
  return (
    <button type="button" className={`row${icon ? ' has-icon' : ''}`} onClick={onClick} disabled={disabled}>
      {icon}
      <span className="row-main">{label}</span>
      {detail !== undefined && <span className="row-detail">{detail}</span>}
      {chevron && <ChevronRight className="row-chevron" />}
    </button>
  );
}

function initials(name) {
  const words = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return '?';
  const first = Array.from(words[0])[0] || '';
  const last = words.length > 1 ? Array.from(words[words.length - 1])[0] || '' : '';
  return (first + last).toUpperCase();
}

/** Grey round initials, like the Contacts app. */
export function Avatar({ name, muted }) {
  return (
    <span className={`avatar${muted ? ' muted' : ''}`} aria-hidden="true">
      {initials(name)}
    </span>
  );
}

/** Status shown on the right of a row: Sent / Failed / Waiting / Off. */
export function MessageStatus({ status, optedIn = true }) {
  if (!optedIn) return <span className="status text-faint">Off</span>;
  if (status === 'sent')
    return (
      <span className="status text-green">
        <CheckCircle size={17} /> Sent
      </span>
    );
  if (status === 'failed')
    return (
      <span className="status text-red">
        <AlertCircle size={17} /> Failed
      </span>
    );
  return (
    <span className="status text-gray">
      <ClockIcon size={16} /> Waiting
    </span>
  );
}

/** The spinning iPhone loading indicator. */
export function Activity() {
  return (
    <span className="activity" role="status" aria-label="Loading">
      {Array.from({ length: 8 }, (_, i) => (
        <span key={i} style={{ transform: `rotate(${i * 45}deg)`, animationDelay: `${(i - 8) * 0.1}s` }} />
      ))}
    </span>
  );
}

export function Loading() {
  return (
    <div className="loading">
      <Activity />
    </div>
  );
}

export function Empty({ icon, title, children }) {
  return (
    <div className="empty">
      {icon}
      {title && <div className="empty-title">{title}</div>}
      {children && <div className="empty-text">{children}</div>}
    </div>
  );
}

export function ErrorGroup({ message, onRetry }) {
  return (
    <Group footer={message}>
      <button type="button" className="row row-action" onClick={onRetry}>
        Try Again
      </button>
    </Group>
  );
}

/** iOS on/off switch. */
export function Switch({ checked, onChange, label, disabled }) {
  return (
    <label className="switch" onClick={(e) => e.stopPropagation()}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} disabled={disabled} aria-label={label} />
      <span className="switch-track" aria-hidden="true">
        <span className="switch-thumb" />
      </span>
    </label>
  );
}

/** iOS segmented control. options = [[value, label], …] */
export function Segmented({ value, onChange, options, label }) {
  return (
    <div className="segmented" role="tablist" aria-label={label}>
      {options.map(([v, text]) => (
        <button key={v || 'all'} type="button" role="tab" aria-selected={value === v} className={value === v ? 'active' : ''} onClick={() => onChange(v)}>
          {text}
        </button>
      ))}
    </div>
  );
}
