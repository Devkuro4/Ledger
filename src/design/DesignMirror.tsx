import React, { useEffect, useState } from 'react';
import { applyTheme, getStoredTheme, type ThemeMode } from '../components/ThemeToggle';
import './design-screens.css';

const CHECKS = [
  { label: 'Entry', value: '150.12', sub: 'Plan 150.00 · +0.08%', tone: 'hi' },
  { label: 'Size', value: '1.00', sub: 'Plan 1.00 · exact', tone: 'mid' },
  { label: 'Leverage', value: '3×', sub: 'Plan 3× · on plan', tone: 'lo' },
  {
    label: 'Exit',
    value: '148.60',
    sub: 'Manual close. Plan stop 147.00. Unverified',
    tone: 'dim',
  },
] as const;

const NAV = ['Overview', 'Trade', 'Commit', 'Mirror', 'Replay', 'Lantern', 'Eclipse'];

// Ring geometry from the artboard: r=150, circumference ≈ 942.5
const R = 150;
const C = 2 * Math.PI * R;
const SEGS = [
  { color: '#ffffff', len: 200, off: 0 },
  { color: '#d4d4d8', len: 200, off: 235.6 },
  { color: '#a1a1aa', len: 200, off: 471.2 },
  { color: '#71717a', len: 90, off: 706.9 },
];

export default function DesignMirror() {
  const [theme, setTheme] = useState<ThemeMode>(getStoredTheme);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const next = theme === 'light' ? 'dark' : 'light';

  return (
    <div className="ds-root" data-screen="mirror">
      <div className="ds-stage">
        <nav className="ds-nav">
          <b>LEDGER</b>
          {NAV.map((n) => (
            <span key={n} className={n === 'Mirror' ? 'on' : undefined}>
              {n}
            </span>
          ))}
        </nav>

        <div className="ds-theme">
          <button
            type="button"
            onClick={() => setTheme(next)}
            aria-label={`Switch to ${next} mode`}
          >
            {theme === 'light' ? 'Dark' : 'Light'}
          </button>
        </div>

        <header className="ds-head">
          <div className="k">Mirror · You vs. You</div>
          <h1 className="ds-title">You followed 3 of 4 commitments</h1>
        </header>

        <svg
          className="ds-ring pu"
          viewBox="0 0 380 380"
          role="img"
          aria-label="Four checks, three passed, one insufficient"
        >
          <defs>
            <filter id="ds-blur" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="9" />
            </filter>
          </defs>
          <circle cx="190" cy="190" r={R} className="track" strokeWidth="16" />
          <g filter="url(#ds-blur)" opacity=".8">
            {SEGS.slice(0, 3).map((s) => (
              <circle
                key={`g${s.color}`}
                cx="190"
                cy="190"
                r={R}
                fill="none"
                stroke={s.color}
                strokeWidth="16"
                strokeLinecap="round"
                strokeDasharray={`${s.len} ${C - s.len}`}
                strokeDashoffset={-s.off}
                transform="rotate(-90 190 190)"
              />
            ))}
          </g>
          {SEGS.map((s) => (
            <circle
              key={s.color}
              cx="190"
              cy="190"
              r={R}
              fill="none"
              stroke={s.color}
              strokeWidth="16"
              strokeLinecap="round"
              strokeDasharray={`${s.len} ${C - s.len}`}
              strokeDashoffset={-s.off}
              transform="rotate(-90 190 190)"
            />
          ))}
        </svg>

        <div className="ds-score">
          <div className="ds-score-num t">75</div>
          <div className="k">Provisional · 3 of 4</div>
        </div>

        <div className="ds-cards">
          {CHECKS.map((c) => (
            <div key={c.label} className={`g ds-card ds-card-${c.label.toLowerCase()}`}>
              <div className="k">{c.label}</div>
              <div className="m ds-card-val">{c.value}</div>
              <div className="ds-card-sub">{c.sub}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
