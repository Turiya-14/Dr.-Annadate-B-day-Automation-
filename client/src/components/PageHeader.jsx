// PageHeader.jsx — iPhone "large title" header.
// The big title scrolls away; a small centred title fades into a frosted bar at the top.
import { createContext, useContext, useEffect, useRef, useState } from 'react';

// Shares app-wide info (e.g. test mode) with every page header.
export const AppInfoContext = createContext({ dryRun: false });

export default function PageHeader({ title, eyebrow, actions }) {
  const { dryRun } = useContext(AppInfoContext);
  const navRef = useRef(null);
  const titleRef = useRef(null);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const check = () => {
      if (!navRef.current || !titleRef.current) return;
      setScrolled(titleRef.current.getBoundingClientRect().bottom <= navRef.current.getBoundingClientRect().bottom);
    };
    check();
    window.addEventListener('scroll', check, { passive: true });
    window.addEventListener('resize', check);
    return () => {
      window.removeEventListener('scroll', check);
      window.removeEventListener('resize', check);
    };
  }, []);

  return (
    <>
      <header ref={navRef} className={`nav${scrolled ? ' scrolled' : ''}`}>
        <div className="nav-inner">
          <span />
          <span className="nav-title">{title}</span>
          <span className="nav-right">{actions}</span>
        </div>
      </header>
      <div className="large-title">
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h1 ref={titleRef}>{title}</h1>
        {dryRun && (
          <span className="capsule capsule-orange" role="note">
            <span className="capsule-dot" /> Test Mode · nothing is sent
          </span>
        )}
      </div>
    </>
  );
}
