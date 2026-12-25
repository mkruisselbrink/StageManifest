// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Equipment photo thumbnail (`<sm-thumbnail>`) rendering an authenticated
 * attachment image with a clean monogram fallback when absent or broken.
 */

import {
  DEFAULT_CONNECTOR_TYPES,
  type ConnectorTypeRecord,
  type InterconnectSpec,
} from '@stagemanifest/core';
import { html, LitElement } from 'lit';
import { renderInterconnectThumbnailSvg } from 'stagebus/audio-ui/connector-icons';
import { thumbnailStyles } from './sm-thumbnail.css.js';

/** Equipment image thumbnail component (`<sm-thumbnail>`). */
export class SmThumbnail extends LitElement {
  public static override styles = [thumbnailStyles];

  public static override properties = {
    attachmentId: { type: String, attribute: 'attachment-id' },
    label: { type: String },
    size: { type: String },
    fit: { type: String },
    interconnect: { attribute: false },
    connectorTypes: { attribute: false },
    unitSystem: { type: String, attribute: 'unit-system' },
    failed: { state: true },
  };

  public attachmentId = '';
  public label = '';
  public size: 'sm' | 'md' | 'lg' = 'sm';
  public fit: 'contain' | 'cover' = 'contain';
  public interconnect: InterconnectSpec | undefined = undefined;
  public connectorTypes: readonly ConnectorTypeRecord[] | undefined = undefined;
  public unitSystem: 'imperial' | 'metric' = 'imperial';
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
    const hasInterconnect = Boolean(
      this.interconnect &&
      (this.interconnect.endA.connectors.length > 0 ||
        this.interconnect.endB.connectors.length > 0),
    );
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
            : hasInterconnect && this.interconnect
              ? renderInterconnectThumbnailSvg(
                  this.interconnect,
                  this.connectorTypes ?? DEFAULT_CONNECTOR_TYPES,
                  { size: dim, unitSystem: this.unitSystem },
                )
              : html`<span>${this.initials}</span>`
        }
      </div>
    `;
  }
}
