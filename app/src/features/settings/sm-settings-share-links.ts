// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Admin Shareable Read-Only Links management card (`<sm-settings-share-links>`)
 * inside `/settings`: lists all links with status badges, human hit counts,
 * expandable recent access logs (Human vs Bot), Copy URL, and confirmed Revoke.
 */

import type { ShareLinkAccessLogRecord, ShareLinkRecord } from '@stagemanifest/core';
import { ApiError, type AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui/styles';
import { html, LitElement } from 'lit';
import '@stagemanifest/ui/define/sm-confirm-dialog';

function formatKind(k: ShareLinkRecord['targetKind']): string {
  if (k === 'event_advancing') return 'Event Advancing';
  if (k === 'filtered_assets') return 'Assets List';
  return 'Catalog List';
}

function summarizeUserAgent(ua: string, isBot: boolean): string {
  if (!ua) return 'Unknown client';
  if (isBot) {
    const botMatch = ua.match(
      /(Slackbot|Discordbot|Twitterbot|WhatsApp|LinkedInBot|TelegramBot|Googlebot|Bingbot|Applebot|facebookexternalhit)/i,
    );
    return botMatch ? `${botMatch[1]} preview` : 'Link preview bot';
  }
  const browser = /Edg\//i.test(ua)
    ? 'Edge'
    : /Chrome\//i.test(ua)
      ? 'Chrome'
      : /Firefox\//i.test(ua)
        ? 'Firefox'
        : /Safari\//i.test(ua)
          ? 'Safari'
          : 'Browser';
  const os = /iPhone|iPad/i.test(ua)
    ? 'iOS'
    : /Android/i.test(ua)
      ? 'Android'
      : /Mac OS X/i.test(ua)
        ? 'macOS'
        : /Windows/i.test(ua)
          ? 'Windows'
          : /Linux/i.test(ua)
            ? 'Linux'
            : '';
  return os ? `${browser} · ${os}` : browser;
}

function summarizeLinkMeta(link: ShareLinkRecord): string {
  const parts: string[] = [];
  if (link.targetKind === 'event_advancing') {
    parts.push(link.actId ? 'Single Act' : 'Full Event');
  } else if (link.scope.detailLevel === 'units') {
    parts.push('Unit List');
  } else {
    parts.push('Model Summary');
  }
  const exposed: string[] = [];
  if (link.scope.includeCosts) exposed.push('Costs');
  if (link.scope.includeSerials) exposed.push('Serials');
  if (link.scope.includeNotes) exposed.push('Notes');
  if (exposed.length > 0) parts.push(`Shows ${exposed.join(', ')}`);
  if (link.expiresAt) parts.push(`Expires ${new Date(link.expiresAt).toLocaleDateString()}`);
  else parts.push('No expiry');
  return parts.join(' · ');
}

/** Settings card for auditing, copying, and revoking shareable read-only links. */
export class SmSettingsShareLinks extends LitElement {
  public static override styles = [baseControlStyles];

  public static override properties = {
    store: { attribute: false },
    links: { state: true },
    loading: { state: true },
    expandedLinkId: { state: true },
    loadingLogsId: { state: true },
    showAllLogsFor: { state: true },
    logsByLinkId: { state: true },
    confirmRevoke: { state: true },
    confirmDelete: { state: true },
  };

  public store!: AppStateStore;
  private links: readonly ShareLinkRecord[] = [];
  private loading = true;
  private expandedLinkId: string | null = null;
  private loadingLogsId: string | null = null;
  private showAllLogsFor: string | null = null;
  private logsByLinkId: Record<string, readonly ShareLinkAccessLogRecord[]> = {};
  private confirmRevoke: ShareLinkRecord | null = null;
  private confirmDelete: ShareLinkRecord | null = null;

  public override connectedCallback(): void {
    super.connectedCallback();
    void this.load();
  }

  private async load(): Promise<void> {
    this.loading = true;
    try {
      const res = await this.store.client.shares.listShareLinks();
      this.links = res.shareLinks;
    } catch {
      this.links = [];
    } finally {
      this.loading = false;
    }
  }

  private async toggleLogs(linkId: string): Promise<void> {
    if (this.expandedLinkId === linkId) {
      this.expandedLinkId = null;
      return;
    }
    this.expandedLinkId = linkId;
    this.showAllLogsFor = null;
    this.loadingLogsId = linkId;
    try {
      const res = await this.store.client.shares.getShareLinkLogs(linkId);
      this.logsByLinkId = { ...this.logsByLinkId, [linkId]: res.logs };
    } catch {
      this.logsByLinkId = { ...this.logsByLinkId, [linkId]: [] };
    } finally {
      if (this.loadingLogsId === linkId) this.loadingLogsId = null;
    }
  }

  private async copyUrl(token: string): Promise<void> {
    const url = `${window.location.origin}/share/${encodeURIComponent(token)}`;
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(url);
      this.dispatchEvent(
        new CustomEvent('sm-toast', {
          detail: { message: 'Copied share link URL.', variant: 'success' },
          bubbles: true,
          composed: true,
        }),
      );
    } catch {
      this.dispatchEvent(
        new CustomEvent('sm-toast', {
          detail: { message: url, variant: 'info' },
          bubbles: true,
          composed: true,
        }),
      );
    }
  }

  private async executeRevoke(link: ShareLinkRecord): Promise<void> {
    try {
      await this.store.client.shares.revokeShareLink(link.id);
      await this.load();
      this.dispatchEvent(
        new CustomEvent('sm-toast', {
          detail: { message: `Revoked "${link.label}".`, variant: 'info' },
          bubbles: true,
          composed: true,
        }),
      );
    } catch (err) {
      this.dispatchEvent(
        new CustomEvent('sm-toast', {
          detail: {
            message: err instanceof ApiError ? err.message : String(err),
            variant: 'error',
          },
          bubbles: true,
          composed: true,
        }),
      );
    }
  }

  private async executeDelete(link: ShareLinkRecord): Promise<void> {
    try {
      await this.store.client.shares.deleteShareLink(link.id);
      if (this.expandedLinkId === link.id) this.expandedLinkId = null;
      await this.load();
      this.dispatchEvent(
        new CustomEvent('sm-toast', {
          detail: { message: `Deleted "${link.label}".`, variant: 'info' },
          bubbles: true,
          composed: true,
        }),
      );
    } catch (err) {
      this.dispatchEvent(
        new CustomEvent('sm-toast', {
          detail: {
            message: err instanceof ApiError ? err.message : String(err),
            variant: 'error',
          },
          bubbles: true,
          composed: true,
        }),
      );
    }
  }

  protected override render() {
    return html`
      <section class="card" style="display:grid;gap:0.75rem">
        <div
          style="display:flex;justify-content:space-between;align-items:flex-start;gap:0.75rem;flex-wrap:wrap"
        >
          <div>
            <h2 style="margin:0;font-size:1.05rem">Shareable Read-Only Links</h2>
            <p style="margin:0.25rem 0 0;font-size:0.84rem;color:var(--sm-text-muted)">
              Live, unauthenticated read-only links created from Events, Catalog, or Assets.
              Responses bypass proxy caching and exclude preview bots from human view counts.
            </p>
          </div>
          <button
            type="button"
            class="btn btn-sm"
            ?disabled=${this.loading}
            @click=${() => void this.load()}
          >
            Refresh
          </button>
        </div>

        ${
          this.loading
            ? html`<div style="font-size:0.86rem;color:var(--sm-text-muted)">
                Loading share links…
              </div>`
            : this.links.length === 0
              ? html`<div style="font-size:0.86rem;color:var(--sm-text-muted)">
                  No share links created yet. Click <strong>Share Link</strong> in any Event,
                  Catalog, or Assets view to generate one.
                </div>`
              : html`
                  <div
                    class="table-wrap"
                    tabindex="0"
                    role="region"
                    aria-label="Shareable read-only links"
                  >
                    <table>
                      <thead>
                        <tr>
                          <th>Label</th>
                          <th>Type</th>
                          <th>Status</th>
                          <th style="text-align:center">Views</th>
                          <th>Last Opened</th>
                          <th>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        ${this.links.map((link) => {
                          const badgeCls =
                            link.status === 'active'
                              ? 'badge-success'
                              : link.status === 'revoked'
                                ? 'badge-danger'
                                : 'badge-warn';
                          const expanded = this.expandedLinkId === link.id;
                          const loadingLogs = this.loadingLogsId === link.id;
                          const logs = this.logsByLinkId[link.id] ?? [];
                          const visibleLogs =
                            this.showAllLogsFor === link.id ? logs : logs.slice(0, 10);
                          return html`
                            <tr>
                              <td>
                                <strong>${link.label}</strong>
                                <div style="font-size:0.76rem;color:var(--sm-text-muted)">
                                  ${summarizeLinkMeta(link)}
                                </div>
                              </td>
                              <td><span class="badge">${formatKind(link.targetKind)}</span></td>
                              <td>
                                <span class="badge ${badgeCls}">
                                  ${link.status[0]!.toUpperCase() + link.status.slice(1)}
                                </span>
                              </td>
                              <td class="tabular" style="text-align:center">${link.accessCount}</td>
                              <td style="font-size:0.82rem;color:var(--sm-text-muted)">
                                ${
                                  link.lastAccessedAt
                                    ? new Date(link.lastAccessedAt).toLocaleString()
                                    : 'Never'
                                }
                              </td>
                              <td>
                                <div style="display:flex;gap:0.35rem;flex-wrap:wrap">
                                  ${
                                    link.status === 'active'
                                      ? html`<button
                                          type="button"
                                          class="btn btn-sm"
                                          @click=${() => void this.copyUrl(link.token)}
                                        >
                                          Copy URL
                                        </button>`
                                      : ''
                                  }
                                  <button
                                    type="button"
                                    class="btn btn-sm"
                                    aria-expanded=${expanded ? 'true' : 'false'}
                                    @click=${() => void this.toggleLogs(link.id)}
                                  >
                                    ${expanded ? 'Hide Log' : 'Access Log'}
                                  </button>
                                  ${
                                    link.status === 'active'
                                      ? html`<button
                                          type="button"
                                          class="btn btn-danger btn-sm"
                                          @click=${() => (this.confirmRevoke = link)}
                                        >
                                          Revoke
                                        </button>`
                                      : html`<button
                                          type="button"
                                          class="btn btn-danger btn-sm"
                                          @click=${() => (this.confirmDelete = link)}
                                        >
                                          Delete
                                        </button>`
                                  }
                                </div>
                              </td>
                            </tr>
                            ${
                              expanded
                                ? html`
                                    <tr>
                                      <td
                                        colspan="6"
                                        style="background:var(--sm-surface-raised);padding:0.65rem 0.65rem 0.65rem 0.9rem;border-left:3px solid var(--sm-accent)"
                                      >
                                        ${
                                          loadingLogs
                                            ? html`<span
                                                style="font-size:0.82rem;color:var(--sm-text-muted)"
                                              >
                                                Loading access log…
                                              </span>`
                                            : logs.length === 0
                                              ? html`<span
                                                  style="font-size:0.82rem;color:var(--sm-text-muted)"
                                                >
                                                  No access log entries recorded yet.
                                                </span>`
                                              : html`<div
                                                  style="display:grid;gap:0.35rem;font-size:0.8rem"
                                                >
                                                  ${visibleLogs.map(
                                                    (log) => html`
                                                      <div
                                                        style="display:flex;gap:0.5rem;align-items:center;min-width:0"
                                                      >
                                                        <span
                                                          class="tabular"
                                                          style="color:var(--sm-text-muted);flex-shrink:0"
                                                        >
                                                          ${new Date(
                                                            log.accessedAt,
                                                          ).toLocaleString()}
                                                        </span>
                                                        <span
                                                          class="badge ${log.isBot ? 'badge-warn' : ''}"
                                                          style="flex-shrink:0;min-width:3.6rem;text-align:center"
                                                        >
                                                          ${log.isBot ? 'Bot' : 'Human'}
                                                        </span>
                                                        <strong style="flex-shrink:0">
                                                          ${summarizeUserAgent(
                                                            log.userAgent,
                                                            log.isBot,
                                                          )}
                                                        </strong>
                                                        <span
                                                          title=${log.userAgent}
                                                          style="color:var(--sm-text-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1;min-width:0"
                                                        >
                                                          ${log.userAgent || ''}
                                                        </span>
                                                      </div>
                                                    `,
                                                  )}
                                                  ${
                                                    logs.length > 10 &&
                                                    this.showAllLogsFor !== link.id
                                                      ? html`<div>
                                                          <button
                                                            type="button"
                                                            class="btn btn-sm"
                                                            @click=${() =>
                                                              (this.showAllLogsFor = link.id)}
                                                          >
                                                            Show all ${logs.length} entries
                                                          </button>
                                                        </div>`
                                                      : ''
                                                  }
                                                </div>`
                                        }
                                      </td>
                                    </tr>
                                  `
                                : ''
                            }
                          `;
                        })}
                      </tbody>
                    </table>
                  </div>
                `
        }

        <sm-confirm-dialog
          heading="Revoke Share Link?"
          message=${
            this.confirmRevoke
              ? `Revoke "${this.confirmRevoke.label}"? Anyone opening the link will immediately see a 410 Unavailable notice.`
              : ''
          }
          confirm-label="Revoke"
          danger
          ?open=${this.confirmRevoke !== null}
          @sm-cancel=${() => (this.confirmRevoke = null)}
          @sm-confirm=${() => {
            const target = this.confirmRevoke;
            this.confirmRevoke = null;
            if (target) void this.executeRevoke(target);
          }}
        ></sm-confirm-dialog>

        <sm-confirm-dialog
          heading="Delete Share Link?"
          message=${
            this.confirmDelete
              ? `Permanently delete "${this.confirmDelete.label}" and its access logs?`
              : ''
          }
          confirm-label="Delete"
          danger
          ?open=${this.confirmDelete !== null}
          @sm-cancel=${() => (this.confirmDelete = null)}
          @sm-confirm=${() => {
            const target = this.confirmDelete;
            this.confirmDelete = null;
            if (target) void this.executeDelete(target);
          }}
        ></sm-confirm-dialog>
      </section>
    `;
  }
}

if (!customElements.get('sm-settings-share-links')) {
  customElements.define('sm-settings-share-links', SmSettingsShareLinks);
}
