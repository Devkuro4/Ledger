import React, { useEffect, useId, useState } from 'react';
import { X } from 'lucide-react';
import type { Mindset } from '../behavioral-ledger';
import './emotional-checkin.css';

import CHECKIN_IMAGE from '../assets/images/emotional_checkin_calm_1796648602220.jpg';

type Preset = {
  id: string;
  label: string;
  stress: number;
  energy: number;
  confidence: number;
  glyph: 'calm' | 'sharp' | 'wired' | 'drained' | 'tilted';
};

const PRESETS: Preset[] = [
  { id: 'grounded', label: 'Grounded', stress: 2, energy: 7, confidence: 7, glyph: 'calm' },
  { id: 'sharp', label: 'Sharp', stress: 3, energy: 9, confidence: 8, glyph: 'sharp' },
  { id: 'wired', label: 'Restless', stress: 7, energy: 8, confidence: 6, glyph: 'wired' },
  { id: 'drained', label: 'Drained', stress: 6, energy: 2, confidence: 4, glyph: 'drained' },
  { id: 'tilted', label: 'Pressured', stress: 9, energy: 5, confidence: 3, glyph: 'tilted' },
];

function PresetGlyph({ kind }: { kind: Preset['glyph'] }) {
  switch (kind) {
    case 'calm':
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
          <circle cx="12" cy="12" r="8" opacity="0.35" />
          <circle cx="12" cy="12" r="3" />
        </svg>
      );
    case 'sharp':
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
          <polygon points="12,3 20,12 12,21 4,12" />
          <circle cx="12" cy="12" r="2" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'wired':
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <polyline points="3,13 7,7 11,16 15,6 19,14 21,11" />
        </svg>
      );
    case 'drained':
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
          <path d="M5 11c2.5 3 11.5 3 14 0" />
          <line x1="7" y1="17" x2="17" y2="17" opacity="0.45" />
        </svg>
      );
    case 'tilted':
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
          <line x1="4" y1="16" x2="20" y2="8" />
          <circle cx="12" cy="12" r="2.2" />
        </svg>
      );
  }
}

export function EmotionalCheckInModal({
  open,
  displayName,
  todayCount,
  onClose,
  onSubmit,
}: {
  open: boolean;
  displayName?: string;
  todayCount: number;
  onClose: () => void;
  onSubmit: (value: Mindset) => Promise<void>;
}) {
  const titleId = useId();
  const [mindset, setMindset] = useState<Mindset>({
    stress: 2,
    energy: 7,
    confidence: 7,
    note: '',
  });
  const [selectedPreset, setSelectedPreset] = useState<string>('grounded');
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape' && !saving) onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, saving, onClose]);

  if (!open) return null;

  const applyPreset = (p: Preset) => {
    setSelectedPreset(p.id);
    setMindset((prev) => ({
      ...prev,
      stress: p.stress,
      energy: p.energy,
      confidence: p.confidence,
    }));
    setErr('');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setErr('');
    try {
      await onSubmit(mindset);
    } catch (error) {
      setErr(error instanceof Error ? error.message : String(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="checkin-backdrop"
      data-ledger-modal="true"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <section
        className="checkin-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className="checkin-hero-media">
          {!imgFailed && (
            <img
              src={CHECKIN_IMAGE}
              alt="Balanced basalt stones beside calm reflective water"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
            />
          )}
          <div className="checkin-hero-scrim">
            <span className="checkin-hero-kicker">
              {displayName ? `Hi ${displayName}` : 'Quick check-in'}
              {todayCount > 0 ? ` · ${todayCount} logged today` : ''}
            </span>
            <h2 id={titleId} className="checkin-hero-title">How are you feeling right now?</h2>
          </div>
          <button
            type="button"
            className="checkin-close"
            aria-label="Close emotional check-in"
            disabled={saving}
            onClick={onClose}
          >
            <X size={15} />
          </button>
        </div>

        <form className="checkin-form-col" onSubmit={handleSave}>
          <div className="checkin-presets" role="group" aria-label="Quick mood">
            {PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                className="checkin-preset-btn"
                aria-pressed={selectedPreset === p.id}
                onClick={() => applyPreset(p)}
              >
                <PresetGlyph kind={p.glyph} />
                <span>{p.label}</span>
              </button>
            ))}
          </div>

          <div className="checkin-sliders">
            {(
              [
                { key: 'stress', label: 'Stress' },
                { key: 'energy', label: 'Energy' },
                { key: 'confidence', label: 'Confidence' },
              ] as const
            ).map(({ key, label }) => (
              <label key={key} className="checkin-slider-row">
                <div className="checkin-slider-top">
                  <strong>{label}</strong>
                  <span className="checkin-slider-val">{mindset[key]} / 10</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={10}
                  step={1}
                  value={mindset[key]}
                  onChange={(e) => {
                    setSelectedPreset('');
                    setMindset({ ...mindset, [key]: Number(e.target.value) });
                  }}
                />
              </label>
            ))}
          </div>

          <label className="checkin-note">
            <input
              type="text"
              className="cx-input"
              maxLength={300}
              value={mindset.note}
              onChange={(e) => setMindset({ ...mindset, note: e.target.value })}
              placeholder="Optional note (e.g., calm, sticking to my plan)"
              aria-label="Optional reflection note"
            />
          </label>

          {err && (
            <p role="status" className="text-xs text-[var(--fin-down)] m-0">
              {err}
            </p>
          )}

          <div className="checkin-footer">
            <button type="button" className="checkin-skip" disabled={saving} onClick={onClose}>
              Skip
            </button>
            <button type="submit" className="checkin-save" disabled={saving}>
              {saving ? 'Saving…' : 'Save check-in'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
