// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Keyboard-wedge HID barcode scanner and manual asset tag input (`<sm-tag-scanner-input>`)
 * powered by `@stagemanifest/core`'s `parseScannedCode`.
 */

import { parseScannedCode } from '@stagemanifest/core';
import { css, html, LitElement } from 'lit';
import { baseControlStyles } from './base-styles.css.js';

const scannerCss = css`
  .scan-form {
    display: flex;
    gap: 0.5rem;
    align-items: center;
  }
  .scan-form input {
    flex: 1 1 auto;
    min-width: 0;
    text-overflow: ellipsis;
  }
  .scan-form button {
    white-space: nowrap;
    flex-shrink: 0;
  }
  @media (max-width: 420px) {
    .scan-form {
      gap: 0.35rem;
    }
    .scan-form button {
      padding-left: 0.55rem;
      padding-right: 0.55rem;
    }
  }
  dialog.camera-dialog {
    padding: 0;
    border: 1px solid var(--sm-border);
    border-radius: 12px;
    background: var(--sm-surface);
    color: var(--sm-text);
    max-width: min(440px, 94vw);
    width: 100%;
    box-shadow: 0 18px 40px rgba(0, 0, 0, 0.35);
  }
  dialog.camera-dialog::backdrop {
    background: rgba(0, 0, 0, 0.55);
  }
  .cam-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 0.65rem 0.85rem;
    border-bottom: 1px solid var(--sm-border);
  }
  .cam-body {
    padding: 0.75rem;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }
  .cam-video {
    width: 100%;
    border-radius: 8px;
    background: #000;
    aspect-ratio: 4 / 3;
    object-fit: cover;
  }
`;

interface NativeBarcodeDetector {
  detect(source: CanvasImageSource): Promise<Array<{ rawValue?: string }>>;
}

interface BarcodeDetectorCtor {
  new (options?: { formats?: string[] }): NativeBarcodeDetector;
}

function getBarcodeDetectorCtor(): BarcodeDetectorCtor | null {
  if (typeof window === 'undefined') return null;
  const ctor = (window as unknown as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector;
  if (typeof ctor !== 'function') return null;
  if (!navigator.mediaDevices?.getUserMedia) return null;
  return ctor;
}

/** Asset tag & barcode scanner input emitting `sm-scan` with `ParsedScannedCode`. */
export class SmTagScannerInput extends LitElement {
  public static override styles = [baseControlStyles, scannerCss];

  public static override properties = {
    placeholder: { type: String },
    buttonLabel: { type: String, attribute: 'button-label' },
    disabled: { type: Boolean },
    retainFocus: { type: Boolean, attribute: 'retain-focus' },
    cameraOpen: { state: true },
    cameraError: { state: true },
  };

  public placeholder = 'Scan barcode or type asset tag (e.g. 00042) and press Enter…';
  public buttonLabel = 'Scan';
  public disabled = false;
  public retainFocus = false;

  private rawValue = '';
  private cameraOpen = false;
  private cameraError = '';
  private cameraStream: MediaStream | null = null;
  private scanRafId = 0;

  /** Focuses the scanner text input (e.g., after dismissing a modal). */
  public focusInput(): void {
    const input = this.renderRoot.querySelector<HTMLInputElement>('input');
    input?.focus();
  }

  public override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.stopCamera();
  }

  private emitParsed(raw: string): void {
    const trimmed = raw.trim();
    if (!trimmed) return;
    const parsed = parseScannedCode(trimmed);
    this.dispatchEvent(
      new CustomEvent('sm-scan', {
        detail: parsed,
        bubbles: true,
        composed: true,
      }),
    );
  }

  private handleSubmit(e: Event): void {
    e.preventDefault();
    const trimmed = this.rawValue.trim();
    if (!trimmed) return;
    this.rawValue = '';
    const input = this.renderRoot.querySelector('input');
    if (input) input.value = '';
    this.emitParsed(trimmed);
    if (this.retainFocus) {
      requestAnimationFrame(() => this.focusInput());
    }
  }

  private async openCamera(): Promise<void> {
    const Ctor = getBarcodeDetectorCtor();
    if (!Ctor) return;
    this.cameraError = '';
    this.cameraOpen = true;
    await this.updateComplete;
    const dlg = this.renderRoot.querySelector<HTMLDialogElement>('dialog.camera-dialog');
    if (dlg && !dlg.open) dlg.showModal();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      this.cameraStream = stream;
      const video = this.renderRoot.querySelector<HTMLVideoElement>('video.cam-video');
      if (video) {
        video.srcObject = stream;
        await video.play();
      }
      const detector = new Ctor({
        formats: ['qr_code', 'code_128', 'code_39', 'ean_13', 'ean_8', 'upc_a'],
      });
      const tick = async () => {
        if (!this.cameraOpen || !video) return;
        if (video.readyState >= 2) {
          try {
            const codes = await detector.detect(video);
            const first = codes.find((c) => c.rawValue)?.rawValue;
            if (first) {
              this.stopCamera();
              this.emitParsed(first);
              return;
            }
          } catch {
            // Ignore transient frame decode errors
          }
        }
        this.scanRafId = requestAnimationFrame(() => void tick());
      };
      this.scanRafId = requestAnimationFrame(() => void tick());
    } catch (err) {
      this.cameraError =
        err instanceof Error ? err.message : 'Unable to access rear camera for barcode scanning.';
    }
  }

  private stopCamera(): void {
    if (this.scanRafId) {
      cancelAnimationFrame(this.scanRafId);
      this.scanRafId = 0;
    }
    if (this.cameraStream) {
      for (const track of this.cameraStream.getTracks()) track.stop();
      this.cameraStream = null;
    }
    const dlg = this.renderRoot.querySelector<HTMLDialogElement>('dialog.camera-dialog');
    if (dlg?.open) dlg.close();
    this.cameraOpen = false;
  }

  protected override render() {
    const hasNativeCamera = getBarcodeDetectorCtor() !== null;
    return html`
      <form class="scan-form" @submit=${this.handleSubmit}>
        <input
          class="input mono"
          type="search"
          aria-label="Scan barcode or enter asset tag"
          placeholder=${this.placeholder}
          ?disabled=${this.disabled}
          @input=${(e: Event) => {
            this.rawValue = (e.target as HTMLInputElement).value;
          }}
        />
        ${
          hasNativeCamera
            ? html`<button
                type="button"
                class="btn"
                aria-label="Scan barcode with camera"
                title="Scan barcode with camera"
                ?disabled=${this.disabled}
                @click=${() => void this.openCamera()}
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  aria-hidden="true"
                >
                  <path
                    d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"
                  />
                  <circle cx="12" cy="13" r="4" />
                </svg>
              </button>`
            : ''
        }
        <button type="submit" class="btn btn-primary" ?disabled=${this.disabled}>
          ${this.buttonLabel}
        </button>
      </form>
      ${
        hasNativeCamera
          ? html`
              <dialog
                class="camera-dialog"
                aria-label="Camera barcode scanner"
                @close=${() => this.stopCamera()}
              >
                <div class="cam-head">
                  <strong>Camera Barcode Scanner</strong>
                  <button
                    type="button"
                    class="btn btn-sm"
                    aria-label="Close camera scanner"
                    @click=${() => this.stopCamera()}
                  >
                    ✕
                  </button>
                </div>
                <div class="cam-body">
                  ${
                    this.cameraError
                      ? html`<p style="margin:0;color:var(--sm-danger);font-size:0.86rem">
                          ${this.cameraError}
                        </p>`
                      : html`<video class="cam-video" autoplay playsinline muted></video>
                          <p style="margin:0;color:var(--sm-text-muted);font-size:0.82rem">
                            Point the camera at a StageManifest QR or barcode label.
                          </p>`
                  }
                </div>
              </dialog>
            `
          : ''
      }
    `;
  }
}

if (!customElements.get('sm-tag-scanner-input')) {
  customElements.define('sm-tag-scanner-input', SmTagScannerInput);
}
