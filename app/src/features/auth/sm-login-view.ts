// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Login view (`<sm-login-view>`) with CLI first-user bootstrap guidance when
 * `hasUsers` is false (no web first-boot setup endpoint).
 */

import { baseControlStyles } from '@stagemanifest/ui/styles';
import { html, LitElement } from 'lit';
import { loginViewStyles } from './sm-login-view.css.js';

const FIRST_USER_CMD =
  'npm run cli -- user create --email you@example.com --name "Admin" --role admin --password "..."';

/** Authentication form view emitting `sm-login` with `{ email, password }`. */
export class SmLoginView extends LitElement {
  public static override styles = [baseControlStyles, loginViewStyles];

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

          <form class="login-form" @submit=${this.handleSubmit}>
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
