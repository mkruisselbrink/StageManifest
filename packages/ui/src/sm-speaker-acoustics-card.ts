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
    margin: 0 0 0.4rem;
  }
  .metrics {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    margin-top: 0.4rem;
  }
  svg {
    width: 100%;
    height: auto;
    display: block;
  }
`;

function buildFrPolyline(frequenciesHz: readonly number[], magDb: readonly number[]): string {
  const n = Math.min(frequenciesHz.length, magDb.length);
  if (n === 0) return '';
  const minLog = Math.log10(20);
  const maxLog = Math.log10(20000);
  const maxSpl = Math.max(...magDb.slice(0, n));
  const minSpl = maxSpl - 30;
  const pts: string[] = [];

  for (let i = 0; i < n; i++) {
    const f = Math.max(20, Math.min(20000, frequenciesHz[i]));
    const x = 16 + ((Math.log10(f) - minLog) / (maxLog - minLog)) * 228;
    const clamped = Math.max(minSpl, Math.min(maxSpl, magDb[i]));
    const y = 112 - ((clamped - minSpl) / 30) * 96;
    pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  }
  return pts.join(' ');
}

function buildPolarPolygon(curve: PolarSliceCurve | undefined): string {
  if (!curve) return '';
  const n = Math.min(curve.anglesDeg.length, curve.attenuationDb.length);
  if (n === 0) return '';
  const cx = 75;
  const cy = 75;
  const maxR = 60;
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
            <span class="badge">${s.category}</span>
            <span class="badge">${s.symmetry}</span>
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
            <p class="plot-title">On-Axis Frequency Response (20 Hz – 20 kHz)</p>
            <svg viewBox="0 0 260 128" role="img" aria-label="On-axis frequency response plot">
              ${svg`
                <rect x="16" y="16" width="228" height="96" fill="none" stroke="currentColor" stroke-opacity="0.2" />
                <line x1="16" y1="64" x2="244" y2="64" stroke="currentColor" stroke-opacity="0.15" stroke-dasharray="3 3" />
                ${frPoints ? svg`<polyline points="${frPoints}" fill="none" stroke="var(--sm-accent)" stroke-width="2" />` : ''}
              `}
            </svg>
          </div>
          <div class="plot-box">
            <p class="plot-title">Polar Directivity (H: solid, V: dashed)</p>
            <svg
              viewBox="0 0 150 150"
              role="img"
              aria-label="Horizontal and vertical polar directivity plot"
            >
              ${svg`
                <circle cx="75" cy="75" r="60" fill="none" stroke="currentColor" stroke-opacity="0.2" />
                <circle cx="75" cy="75" r="30" fill="none" stroke="currentColor" stroke-opacity="0.15" stroke-dasharray="2 2" />
                <line x1="75" y1="15" x2="75" y2="135" stroke="currentColor" stroke-opacity="0.15" />
                <line x1="15" y1="75" x2="135" y2="75" stroke="currentColor" stroke-opacity="0.15" />
                ${hCurve ? svg`<polygon points="${buildPolarPolygon(hCurve)}" fill="var(--sm-accent)" fill-opacity="0.18" stroke="var(--sm-accent)" stroke-width="1.8" />` : ''}
                ${vCurve ? svg`<polygon points="${buildPolarPolygon(vCurve)}" fill="none" stroke="var(--sm-warning)" stroke-width="1.5" stroke-dasharray="4 3" />` : ''}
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
