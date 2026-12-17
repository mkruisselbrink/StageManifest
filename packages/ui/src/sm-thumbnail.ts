// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Equipment photo thumbnail (`<sm-thumbnail>`) rendering an authenticated
 * attachment image with a clean monogram fallback when absent or broken.
 */

import { css, html, LitElement } from 'lit';

const thumbCss = css`
  :host {
    display: inline-flex;
    flex-shrink: 0;
  }
  .box {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    overflow: hidden;
    box-sizing: border-box;
    border-radius: var(--sm-radius-sm, 6px);
    border: 1px solid var(--sm-border, #cbd5e1);
    background: var(--sm-surface-raised, #f1f5f9);
    color: var(--sm-text-muted, #64748b);
    font-weight: 700;
    user-select: none;
  }
  .box.has-image {
    background: #ffffff;
  }
  .sm {
    width: 38px;
    height: 38px;
    font-size: 0.72rem;
  }
  .sm.has-image.fit-contain {
    padding: 2px;
  }
  .md {
    width: 60px;
    height: 60px;
    font-size: 0.9rem;
  }
  .md.has-image.fit-contain {
    padding: 3px;
  }
  .lg {
    width: 112px;
    height: 112px;
    font-size: 1.25rem;
    border-radius: var(--sm-radius, 10px);
  }
  .lg.has-image.fit-contain {
    padding: 4px;
  }
  img {
    width: 100%;
    height: 100%;
    object-fit: contain;
    display: block;
  }
  .fit-cover img {
    object-fit: cover;
  }
`;

/** Equipment image thumbnail component (`<sm-thumbnail>`). */
export class SmThumbnail extends LitElement {
  public static override styles = [thumbCss];

  public static override properties = {
    attachmentId: { type: String, attribute: 'attachment-id' },
    label: { type: String },
    size: { type: String },
    fit: { type: String },
    failed: { state: true },
  };

  public attachmentId = '';
  public label = '';
  public size: 'sm' | 'md' | 'lg' = 'sm';
  public fit: 'contain' | 'cover' = 'contain';
  private failed = false;

  protected override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has('attachmentId')) {
      this.failed = false;
    }
  }

  private get initials(): string {
    const words = this.label
      .trim()
      .split(/\s+/)
      .filter((w) => /[A-Za-z0-9]/.test(w));
    if (words.length === 0) return 'AV';
    if (words.length === 1)
      return (
        words[0]
          .replace(/[^A-Za-z0-9]/g, '')
          .slice(0, 2)
          .toUpperCase() || 'AV'
      );
    const a = words[0].replace(/[^A-Za-z0-9]/g, '')[0] ?? words[0][0];
    const b = words[1].replace(/[^A-Za-z0-9]/g, '')[0] ?? words[1][0];
    return `${a}${b}`.toUpperCase();
  }

  protected override render() {
    const dim = this.size === 'lg' ? 112 : this.size === 'md' ? 60 : 38;
    const url = this.attachmentId
      ? `/api/attachments/${encodeURIComponent(this.attachmentId)}/thumbnail?size=${this.size}`
      : '';
    const showImage = Boolean(url && !this.failed);
    const fitClass = this.fit === 'cover' ? 'fit-cover' : 'fit-contain';
    return html`
      <div class="box ${this.size} ${showImage ? 'has-image' : ''} ${fitClass}" title=${this.label}>
        ${
          showImage
            ? html`<img
                src=${url}
                alt=${this.label}
                width=${dim}
                height=${dim}
                loading="lazy"
                decoding="async"
                @error=${() => {
                  this.failed = true;
                }}
              />`
            : html`<span>${this.initials}</span>`
        }
      </div>
    `;
  }
}

if (!customElements.get('sm-thumbnail')) {
  customElements.define('sm-thumbnail', SmThumbnail);
}
