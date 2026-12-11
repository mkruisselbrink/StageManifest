// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Interactive SVG acoustic profile visualizer (`<sm-speaker-acoustics-card>`)
 * rendering `.wss-speaker.json` frequency response and horizontal/vertical polar
 * directivity plots with an "Apply Specs to Model" action.
 */

import type { AcousticProfileSummary, PolarSliceCurve } from '@stagemanifest/core';
import { css, html, LitElement, svg } from 'lit';
import { baseControlStyles } from './base-styles.css.js';

const cardCss = css`
  .acoustics-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
    gap: 0.9rem;
    margin-top: 0.75rem;
  }
  .plot-box {
    background: var(--sm-surface-raised);
    border: 1px solid var(--sm-border);
    border-radius: var(--sm-radius-sm);
    padding: 0.6rem;
  }
  .plot-title {
    font-size: 0.78rem;
    font-weight: 600;
    color: var(--sm-text-muted);
    margin: 0 0 0.35rem;
  }
  .polar-legend {
    display: flex;
    flex-wrap: wrap;
    gap: 0.65rem;
    align-items: center;
    font-size: 0.74rem;
    color: var(--sm-text-muted);
    margin-bottom: 0.35rem;
  }
  .legend-item {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
  }
  .legend-swatch {
    width: 16px;
    height: 2px;
    display: inline-block;
  }
  .legend-swatch-h {
    background: var(--sm-accent);
  }
  .legend-swatch-v {
    border-top: 2px dashed var(--sm-warning);
    height: 0;
  }
  .metrics {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    margin-top: 0.4rem;
  }
  svg {
    width: auto;
    max-width: 100%;
    max-height: 210px;
    height: auto;
    display: block;
    margin: 0 auto;
  }
`;

const FR_X_LEFT = 34;
const FR_WIDTH = 234;
const FR_Y_TOP = 14;
const FR_HEIGHT = 102;
const FR_TICKS: readonly { readonly hz: number; readonly label: string }[] = [
  { hz: 50, label: '50 Hz' },
  { hz: 200, label: '200 Hz' },
  { hz: 1000, label: '1 kHz' },
  { hz: 5000, label: '5 kHz' },
  { hz: 20000, label: '20 kHz' },
];

function freqToX(hz: number): number {
  const minLog = Math.log10(20);
  const maxLog = Math.log10(20000);
  const clamped = Math.max(20, Math.min(20000, hz));
  return FR_X_LEFT + ((Math.log10(clamped) - minLog) / (maxLog - minLog)) * FR_WIDTH;
}

function buildFrPolyline(frequenciesHz: readonly number[], magDb: readonly number[]): string {
  const n = Math.min(frequenciesHz.length, magDb.length);
  if (n === 0) return '';
  const maxSpl = Math.max(...magDb.slice(0, n));
  const minSpl = maxSpl - 30;
  const pts: string[] = [];

  for (let i = 0; i < n; i++) {
    const x = freqToX(frequenciesHz[i]);
    const clamped = Math.max(minSpl, Math.min(maxSpl, magDb[i]));
    const y = FR_Y_TOP + FR_HEIGHT - ((clamped - minSpl) / 30) * FR_HEIGHT;
    pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  }
  return pts.join(' ');
}

function buildPolarPolygon(curve: PolarSliceCurve | undefined): string {
  if (!curve) return '';
  const n = Math.min(curve.anglesDeg.length, curve.attenuationDb.length);
  if (n === 0) return '';
  const cx = 88;
  const cy = 82;
  const maxR = 58;
  const pts: string[] = [];
  for (let i = 0; i < n; i++) {
    const norm = Math.max(0, Math.min(1, (curve.attenuationDb[i] + 24) / 24));
    const r = norm * maxR;
    const rad = ((curve.anglesDeg[i] - 90) * Math.PI) / 180;
    const x = cx + r * Math.cos(rad);
    const y = cy + r * Math.sin(rad);
    pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  }
  return pts.join(' ');
}

function humanizeAcousticToken(token: string): string {
  return token.replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

/** Displays parsed `.wss-speaker.json` acoustic specs, FR plot, and H/V polar plots. */
export class SmSpeakerAcousticsCard extends LitElement {
  public static override styles = [baseControlStyles, cardCss];

  public static override properties = {
    summary: { attribute: false },
    canApply: { type: Boolean, attribute: 'can-apply' },
  };

  public summary: AcousticProfileSummary | null = null;
  public canApply = false;

  protected override render() {
    const s = this.summary;
    if (!s) return html``;

    const frPoints = buildFrPolyline(s.onAxis.frequenciesHz, s.onAxis.magDb);
    const hCurve = s.horizontalPolar.find((c) => c.frequencyHz === 2000) ?? s.horizontalPolar[0];
    const vCurve = s.verticalPolar.find((c) => c.frequencyHz === 2000) ?? s.verticalPolar[0];

    return html`
      <div class="card">
        <div
          style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;flex-wrap:wrap"
        >
          <div>
            <strong>${s.name}</strong>
            <span class="badge">${humanizeAcousticToken(s.category)}</span>
            <span class="badge">${humanizeAcousticToken(s.symmetry)}</span>
          </div>
          ${
            this.canApply
              ? html`
                  <button
                    type="button"
                    class="btn btn-primary btn-sm"
                    @click=${() =>
                      this.dispatchEvent(
                        new CustomEvent('sm-apply-specs', {
                          detail: s,
                          bubbles: true,
                          composed: true,
                        }),
                      )}
                  >
                    Apply Specs to Model
                  </button>
                `
              : ''
          }
        </div>

        <div class="metrics tabular">
          <span class="badge">Max SPL: ${s.maxContinuousSpl1mDb} dB</span>
          <span class="badge">Sens: ${s.sensitivity1W1mDbSpl} dB</span>
          <span class="badge">
            Coverage: ${s.nominalDispersionDeg.horizontal}° × ${s.nominalDispersionDeg.vertical}°
          </span>
          <span class="badge">${s.passbandHz.low3dB}–${s.passbandHz.high3dB} Hz</span>
        </div>

        <div class="acoustics-grid">
          <div class="plot-box">
            <p class="plot-title">On-Axis Frequency Response (20 Hz – 20 kHz, normalized dB)</p>
            <svg viewBox="0 0 280 140" role="img" aria-label="On-axis frequency response plot">
              ${svg`
                <rect x="${FR_X_LEFT}" y="${FR_Y_TOP}" width="${FR_WIDTH}" height="${FR_HEIGHT}" fill="none" stroke="currentColor" stroke-opacity="0.22" />
                <line x1="${FR_X_LEFT}" y1="${FR_Y_TOP + FR_HEIGHT / 2}" x2="${FR_X_LEFT + FR_WIDTH}" y2="${FR_Y_TOP + FR_HEIGHT / 2}" stroke="currentColor" stroke-opacity="0.16" stroke-dasharray="3 3" />
                <text x="${FR_X_LEFT - 4}" y="${FR_Y_TOP + 3}" text-anchor="end" font-size="8" fill="currentColor" fill-opacity="0.72">0 dB</text>
                <text x="${FR_X_LEFT - 4}" y="${FR_Y_TOP + FR_HEIGHT / 2 + 3}" text-anchor="end" font-size="8" fill="currentColor" fill-opacity="0.72">-15</text>
                <text x="${FR_X_LEFT - 4}" y="${FR_Y_TOP + FR_HEIGHT + 2}" text-anchor="end" font-size="8" fill="currentColor" fill-opacity="0.72">-30</text>
                ${FR_TICKS.map((t, idx) => {
                  const x = freqToX(t.hz);
                  const anchor = idx === FR_TICKS.length - 1 ? 'end' : 'middle';
                  return svg`
                    <line x1="${x.toFixed(1)}" y1="${FR_Y_TOP}" x2="${x.toFixed(1)}" y2="${FR_Y_TOP + FR_HEIGHT}" stroke="currentColor" stroke-opacity="0.11" />
                    <text x="${x.toFixed(1)}" y="${FR_Y_TOP + FR_HEIGHT + 13}" text-anchor="${anchor}" font-size="8" fill="currentColor" fill-opacity="0.72">${t.label}</text>
                  `;
                })}
                ${frPoints ? svg`<polyline points="${frPoints}" fill="none" stroke="var(--sm-accent)" stroke-width="2" />` : ''}
              `}
            </svg>
          </div>
          <div class="plot-box">
            <p class="plot-title">
              Polar Directivity (${hCurve ? `${hCurve.frequencyHz} Hz` : '2 kHz'})
            </p>
            <div class="polar-legend">
              <span class="legend-item">
                <span class="legend-swatch legend-swatch-h" aria-hidden="true"></span>
                Horizontal (solid)
              </span>
              <span class="legend-item">
                <span class="legend-swatch legend-swatch-v" aria-hidden="true"></span>
                Vertical (dashed)
              </span>
            </div>
            <svg
              viewBox="0 0 176 164"
              role="img"
              aria-label="Horizontal and vertical polar directivity plot"
            >
              ${svg`
                <circle cx="88" cy="82" r="58" fill="none" stroke="currentColor" stroke-opacity="0.22" />
                <circle cx="88" cy="82" r="29" fill="none" stroke="currentColor" stroke-opacity="0.16" stroke-dasharray="2 2" />
                <line x1="88" y1="24" x2="88" y2="140" stroke="currentColor" stroke-opacity="0.15" />
                <line x1="30" y1="82" x2="146" y2="82" stroke="currentColor" stroke-opacity="0.15" />
                <text x="88" y="16" text-anchor="middle" font-size="8" fill="currentColor" fill-opacity="0.72">0°</text>
                <text x="152" y="85" text-anchor="start" font-size="8" fill="currentColor" fill-opacity="0.72">90°</text>
                <text x="88" y="154" text-anchor="middle" font-size="8" fill="currentColor" fill-opacity="0.72">180°</text>
                <text x="24" y="85" text-anchor="end" font-size="8" fill="currentColor" fill-opacity="0.72">-90°</text>
                <text x="91" y="57" text-anchor="start" font-size="7" fill="currentColor" fill-opacity="0.6">-12 dB</text>
                ${hCurve ? svg`<polygon points="${buildPolarPolygon(hCurve)}" fill="var(--sm-accent)" fill-opacity="0.18" stroke="var(--sm-accent)" stroke-width="1.8" />` : ''}
                ${vCurve ? svg`<polygon points="${buildPolarPolygon(vCurve)}" fill="none" stroke="var(--sm-warning)" stroke-width="1.6" stroke-dasharray="4 3" />` : ''}
              `}
            </svg>
          </div>
        </div>
      </div>
    `;
  }
}

if (!customElements.get('sm-speaker-acoustics-card')) {
  customElements.define('sm-speaker-acoustics-card', SmSpeakerAcousticsCard);
}
