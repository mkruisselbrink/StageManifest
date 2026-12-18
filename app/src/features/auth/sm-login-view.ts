// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Login view (`<sm-login-view>`) with CLI first-user bootstrap guidance when
 * `hasUsers` is false (no web first-boot setup endpoint).
 */

import { baseControlStyles } from '@stagemanifest/ui/styles';
import { css, html, LitElement } from 'lit';

const loginCss = css`
  .wrap {
    min-height: 100dvh;
    display: grid;
    place-items: center;
    padding: 1.5rem;
  }
  .panel {
    width: 100%;
    max-width: 400px;
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }
  .brand {
    margin: 0;
    font-size: 1.45rem;
    font-weight: 700;
    letter-spacing: -0.02em;
  }
  .sub {
    margin: 0.25rem 0 0;
    color: var(--sm-text-muted);
    font-size: 0.9rem;
  }
  .error {
    padding: 0.65rem 0.8rem;
    border-radius: var(--sm-radius-sm);
    background: var(--sm-danger-bg);
    border: 1px solid var(--sm-danger);
    color: var(--sm-danger);
    font-size: 0.88rem;
  }
  .hint {
    padding: 0.75rem;
    border-radius: var(--sm-radius-sm);
    background: var(--sm-surface-raised);
    border: 1px solid var(--sm-border);
    font-size: 0.84rem;
    color: var(--sm-text-muted);
  }
  pre {
    margin: 0.5rem 0 0;
    padding: 0.55rem 0.65rem;
    background: var(--sm-bg);
    border: 1px solid var(--sm-border);
    border-radius: var(--sm-radius-sm);
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    font-family: var(--sm-font-mono);
    font-size: 0.78rem;
    line-height: 1.45;
    color: var(--sm-text);
  }
  .hint-actions {
    display: flex;
    justify-content: flex-end;
    margin-top: 0.5rem;
  }
`;

const FIRST_USER_CMD =
  'npm run cli -- user create --email you@example.com --name "Admin" --role admin --password "..."';

/** Authentication form view emitting `sm-login` with `{ email, password }`. */
export class SmLoginView extends LitElement {
  public static override styles = [baseControlStyles, loginCss];

  public static override properties = {
    hasUsers: { type: Boolean },
    errorMessage: { type: String },
    submitting: { type: Boolean },
    email: { state: true },
    password: { state: true },
    copiedCmd: { state: true },
  };

  public hasUsers = true;
  public errorMessage = '';
  public submitting = false;
  private email = '';
  private password = '';
  private copiedCmd = false;

  private async copyCommand(): Promise<void> {
    try {
      await navigator.clipboard.writeText(FIRST_USER_CMD);
      this.copiedCmd = true;
      window.setTimeout(() => {
        this.copiedCmd = false;
      }, 2000);
    } catch {
      this.copiedCmd = false;
    }
  }

  private handleSubmit(e: Event): void {
    e.preventDefault();
    if (!this.hasUsers) return;
    this.dispatchEvent(
      new CustomEvent('sm-login', {
        detail: { email: this.email.trim(), password: this.password },
        bubbles: true,
        composed: true,
      }),
    );
  }

  protected override render() {
    return html`
      <main class="wrap">
        <section class="card panel" aria-labelledby="login-heading">
          <div>
            <h1 id="login-heading" class="brand">StageManifest</h1>
            <p class="sub">AV Equipment Inventory, Events &amp; Readiness</p>
          </div>

          ${
            !this.hasUsers
              ? html`
                  <div class="hint">
                    <strong>No users configured yet.</strong> Create your first admin account from
                    the server CLI, then refresh this page to sign in:
                    <pre>${FIRST_USER_CMD}</pre>
                    <div class="hint-actions">
                      <button
                        type="button"
                        class="btn btn-sm"
                        @click=${() => void this.copyCommand()}
                      >
                        ${this.copiedCmd ? '✓ Copied' : 'Copy command'}
                      </button>
                    </div>
                  </div>
                `
              : ''
          }
          ${this.errorMessage ? html`<div class="error" role="alert">${this.errorMessage}</div>` : ''}

          <form style="display:flex;flex-direction:column;gap:0.85rem" @submit=${this.handleSubmit}>
            <div class="field">
              <label for="login-email">Email</label>
              <input
                id="login-email"
                class="input"
                type="email"
                autocomplete="username"
                required
                ?disabled=${!this.hasUsers || this.submitting}
                .value=${this.email}
                @input=${(e: Event) => {
                  this.email = (e.target as HTMLInputElement).value;
                }}
              />
            </div>
            <div class="field">
              <label for="login-password">Password</label>
              <input
                id="login-password"
                class="input"
                type="password"
                autocomplete="current-password"
                required
                ?disabled=${!this.hasUsers || this.submitting}
                .value=${this.password}
                @input=${(e: Event) => {
                  this.password = (e.target as HTMLInputElement).value;
                }}
              />
            </div>
            <button
              type="submit"
              class="btn btn-primary"
              ?disabled=${!this.hasUsers || this.submitting}
            >
              ${this.submitting ? 'Signing in…' : 'Sign in'}
            </button>
          </form>
        </section>
      </main>
    `;
  }
}

if (!customElements.get('sm-login-view')) {
  customElements.define('sm-login-view', SmLoginView);
}
