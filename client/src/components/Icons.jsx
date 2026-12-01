// Icons drawn in the style of Apple's SF Symbols.
// Tab-bar icons are solid ("fill") shapes, like in Apple's own apps.

function Svg({ size = 24, children, ...props }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" {...props}>
      {children}
    </svg>
  );
}

function Line({ size, children, width = 2, ...props }) {
  return (
    <Svg size={size} fill="none" stroke="currentColor" strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" {...props}>
      {children}
    </Svg>
  );
}

function Solid({ size, children, ...props }) {
  return (
    <Svg size={size} fill="currentColor" fillRule="evenodd" clipRule="evenodd" {...props}>
      {children}
    </Svg>
  );
}

// A gear outline with a round hole, computed once.
const GEAR = (() => {
  const cx = 12;
  const cy = 12;
  const teeth = 8;
  const rOut = 10.6;
  const rIn = 8.2;
  const pts = [];
  for (let i = 0; i < teeth; i++) {
    const base = (i * 2 * Math.PI) / teeth;
    for (const [r, da] of [[rIn, -0.33], [rOut, -0.17], [rOut, 0.17], [rIn, 0.33]]) {
      pts.push(`${(cx + r * Math.cos(base + da)).toFixed(2)} ${(cy + r * Math.sin(base + da)).toFixed(2)}`);
    }
  }
  const hole = 3.4;
  return `M${pts.join('L')}Z M${cx + hole} ${cy}a${hole} ${hole} 0 1 0 ${-2 * hole} 0a${hole} ${hole} 0 1 0 ${2 * hole} 0Z`;
})();

/* ---------------- tab bar ---------------- */

export const HomeIcon = (p) => (
  <Solid {...p}>
    <path d="M12 2.6 2.4 10.4c-.5.4-.2 1.1.4 1.1H4.5v8.1c0 .8.6 1.4 1.4 1.4h3.6v-6h5v6h3.6c.8 0 1.4-.6 1.4-1.4v-8.1h1.7c.6 0 .9-.7.4-1.1z" />
  </Solid>
);

export const PeopleIcon = (p) => (
  <Solid {...p}>
    <circle cx="9" cy="7.6" r="3.8" />
    <path d="M1.8 19.4c0-3.9 3.2-6.6 7.2-6.6s7.2 2.7 7.2 6.6c0 .6-.4 1-1 1H2.8c-.6 0-1-.4-1-1z" />
    <circle cx="17.3" cy="8.6" r="3" />
    <path d="M17.6 13.3c2.8.2 4.6 2.2 4.6 5.3 0 .5-.4.9-.9.9h-3.5c0-2.4-.8-4.5-2.3-6 .6-.2 1.3-.2 2.1-.2z" />
  </Solid>
);

export const UploadIcon = (p) => (
  <Solid {...p}>
    <path d="M6.4 2h7.3c.4 0 .8.2 1.1.5l4.7 4.7c.3.3.5.7.5 1.1v11.3c0 1.3-1.1 2.4-2.4 2.4H6.4C5.1 22 4 20.9 4 19.6V4.4C4 3.1 5.1 2 6.4 2zM12 9.2l-4 4.2h2.6v4.1h2.8v-4.1H16z" />
  </Solid>
);

export const LogIcon = (p) => (
  <Solid {...p}>
    <path d="M5 3h14a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3zM7 6.8a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4zm3.2.5v1.4H18V7.3zM7 10.8a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4zm3.2.5v1.4H18v-1.4zM7 14.8a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4zm3.2.5v1.4H16v-1.4z" />
  </Solid>
);

export const GearIcon = (p) => (
  <Solid {...p}>
    <path d={GEAR} />
  </Solid>
);

/* ---------------- everyday icons ---------------- */

export const PlusIcon = (p) => (
  <Line width={2.2} {...p}>
    <path d="M12 4.5v15M4.5 12h15" />
  </Line>
);

export const SearchIcon = (p) => (
  <Line width={2.2} {...p}>
    <circle cx="10.5" cy="10.5" r="6.5" />
    <path d="m15.5 15.5 5 5" />
  </Line>
);

export const ChevronRight = ({ size = 14, ...p }) => (
  <Line width={2.6} size={size} {...p}>
    <path d="m9 4.5 7.5 7.5L9 19.5" />
  </Line>
);

export const CheckCircle = (p) => (
  <Solid {...p}>
    <path d="M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zm4.6 6.3a1 1 0 0 0-1.4.1l-4.4 5.3-2-2a1 1 0 1 0-1.4 1.4l2.8 2.8a1 1 0 0 0 1.5-.1l5.1-6.1a1 1 0 0 0-.2-1.4z" />
  </Solid>
);

export const AlertCircle = (p) => (
  <Solid {...p}>
    <path d="M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zm0 4.8a1.1 1.1 0 0 0-1.1 1.2l.3 5.4a.8.8 0 0 0 1.6 0l.3-5.4A1.1 1.1 0 0 0 12 6.8zm0 8.6a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4z" />
  </Solid>
);

export const ClockIcon = (p) => (
  <Line {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3.2 2" />
  </Line>
);

export const SendIcon = (p) => (
  <Solid {...p}>
    <path d="M21.4 2.6c.5.5.6 1.2.3 1.8l-7.6 16.4c-.5 1.1-2.1 1-2.5-.1l-1.9-5.6-5.6-1.9c-1.2-.4-1.2-2-.1-2.5L20.4 3c.4-.3 .7-.4 1-.4z" />
  </Solid>
);

export const DownloadIcon = (p) => (
  <Line {...p}>
    <path d="M12 3.5v11m0 0-4.5-4.5m4.5 4.5 4.5-4.5M4.5 15.5v2.5a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-2.5" />
  </Line>
);

export const CalendarIcon = (p) => (
  <Line {...p}>
    <rect x="3.5" y="5" width="17" height="15" rx="2.5" />
    <path d="M3.5 10h17M8 3v4M16 3v4" />
  </Line>
);

export const KeyIcon = (p) => (
  <Line {...p}>
    <circle cx="8" cy="15" r="4.5" />
    <path d="m11.3 11.7 8.2-8.2M16.5 6.5l2.5 2.5M14 9l2 2" />
  </Line>
);

export const PhoneIcon = (p) => (
  <Solid {...p}>
    <path d="M6.6 2.9c.6-.3 1.3-.1 1.6.5l1.9 3.7c.3.5.2 1.2-.3 1.6L8.3 9.9c.9 2.2 3.2 4.7 5.8 5.8l1.2-1.5c.4-.5 1.1-.6 1.6-.3l3.7 1.9c.6.3.8 1 .5 1.6l-1 2.2c-.5 1.1-1.7 1.7-2.9 1.4C10.8 19.6 4.4 13.2 3 6.8c-.3-1.2.3-2.4 1.4-2.9z" />
  </Solid>
);

export const GlobeIcon = (p) => (
  <Line width={1.8} {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z" />
  </Line>
);

export const LockIcon = (p) => (
  <Solid {...p}>
    <path d="M12 2.5a5 5 0 0 1 5 5V10h.5c1.1 0 2 .9 2 2v7.5c0 1.1-.9 2-2 2h-11c-1.1 0-2-.9-2-2V12c0-1.1.9-2 2-2H7V7.5a5 5 0 0 1 5-5zm0 2.2a2.8 2.8 0 0 0-2.8 2.8V10h5.6V7.5A2.8 2.8 0 0 0 12 4.7z" />
  </Solid>
);

export const TrashIcon = (p) => (
  <Line {...p}>
    <path d="M4 6.5h16M9.5 6.5V4.5h5v2M6.5 6.5l.9 12.6a1.5 1.5 0 0 0 1.5 1.4h6.2a1.5 1.5 0 0 0 1.5-1.4l.9-12.6" />
  </Line>
);

export const DocIcon = (p) => (
  <Line {...p}>
    <path d="M13.5 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8.5z" />
    <path d="M13.5 3v5.5H19M8.5 13h7M8.5 16.5h5" />
  </Line>
);

export const ModeIcon = (p) => (
  <Line {...p}>
    <path d="M5 12a7 7 0 0 1 12-4.9M19 12a7 7 0 0 1-12 4.9" />
    <path d="M17.5 3.5v4h-4M6.5 20.5v-4h4" />
  </Line>
);

export const InstallIcon = (p) => (
  <Line {...p}>
    <rect x="6" y="2.5" width="12" height="19" rx="3" />
    <path d="M12 7.5v7m0 0-3-3m3 3 3-3" />
  </Line>
);

export const LogoutIcon = (p) => (
  <Line {...p}>
    <path d="M14 4.5H7a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h7M10.5 12H20m0 0-3.5-3.5M20 12l-3.5 3.5" />
  </Line>
);

export const PersonCropIcon = (p) => (
  <Solid {...p}>
    <path d="M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zm0 4.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zm0 9c-2.6 0-4.8 1.3-5.9 3.2A8 8 0 0 0 12 20a8 8 0 0 0 5.9-1.3c-1.1-1.9-3.3-3.2-5.9-3.2z" />
  </Solid>
);

export const GiftIcon = (p) => (
  <Solid {...p}>
    <path d="M8.3 2.5c1.4 0 2.6.9 3.7 2.6 1.1-1.7 2.3-2.6 3.7-2.6a2.8 2.8 0 0 1 2.4 4.2H20a1 1 0 0 1 1 1v2.6a1 1 0 0 1-1 1h-7.1V6.7h-1.8v4.6H4a1 1 0 0 1-1-1V7.7a1 1 0 0 1 1-1h1.9a2.8 2.8 0 0 1 2.4-4.2zm0 2a.8.8 0 0 0 0 1.6l2.3.6c-.8-1.5-1.6-2.2-2.3-2.2zm7.4 0c-.7 0-1.5.7-2.3 2.2l2.3-.6a.8.8 0 0 0 0-1.6zM4.5 13.2h6.6V21H6a1.5 1.5 0 0 1-1.5-1.5zm8.4 0h6.6v6.3A1.5 1.5 0 0 1 18 21h-5.1z" />
  </Solid>
);
