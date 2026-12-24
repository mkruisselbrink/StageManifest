// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Printable `@media print` styles for `<sm-event-advancing-packet>`. */

import { css } from 'lit';

/** Multi-page `@media print` packet layout and table styles for `<sm-event-advancing-packet>`. */
export const eventAdvancingPacketStyles = css`
  :host {
    display: none;
  }
  @media print {
    :host([active]) {
      display: block;
      color: #0f172a;
      background: #ffffff;
      font-family:
        system-ui,
        -apple-system,
        sans-serif;
    }
    .packet-page {
      page-break-after: always;
      break-after: page;
    }
    .packet-page + .packet-page {
      margin-top: 1.5rem;
    }
    .packet-page:last-child {
      page-break-after: auto;
      break-after: auto;
    }
    .badge {
      display: inline-block;
      padding: 0.08rem 0.4rem;
      border-radius: 999px;
      border: 1px solid #64748b;
      background: #f8fafc;
      color: #0f172a;
      font-size: 0.68rem;
      font-weight: 700;
      white-space: nowrap;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .badge-warn {
      border-color: #b45309;
      background: #fef3c7;
      color: #78350f;
    }
    .badge-danger {
      border-color: #b91c1c;
      background: #fee2e2;
      color: #7f1d1d;
    }
    .packet-header {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: 1rem;
      border-bottom: 2px solid #0f172a;
      padding-bottom: 0.35rem;
      margin-bottom: 0.65rem;
    }
    .packet-header h1 {
      margin: 0;
      font-size: 0.98rem;
      line-height: 1.25;
      flex: 1 1 auto;
      min-width: 0;
      overflow-wrap: break-word;
    }
    .packet-meta {
      font-size: 0.78rem;
      color: #475569;
      text-align: right;
      white-space: nowrap;
      flex-shrink: 0;
    }
    .svg-frame {
      border: 1px solid #cbd5e1;
      border-radius: 4px;
      padding: 0.35rem;
      margin-bottom: 0.75rem;
    }
    .svg-frame svg,
    .svg-frame .embedded-svg-img {
      width: 100%;
      height: auto;
      max-height: 6.5in;
      display: block;
    }
    table {
      width: 100%;
      border-collapse: separate;
      border-spacing: 0;
      border: 1px solid #94a3b8;
      font-size: 0.76rem;
      font-variant-numeric: tabular-nums;
    }
    th,
    td {
      padding: 0.3rem 0.45rem;
      border-bottom: 1px solid #cbd5e1;
      border-right: 1px solid #cbd5e1;
      text-align: left;
    }
    th:last-child,
    td:last-child {
      border-right: none;
    }
    tr:last-child td {
      border-bottom: none;
    }
    th {
      background: #f1f5f9;
      font-weight: 700;
      text-transform: uppercase;
      font-size: 0.68rem;
    }
    h2 {
      margin: 0.65rem 0 0.3rem;
      font-size: 0.9rem;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    .footer-bar {
      display: flex;
      justify-content: space-between;
      margin-top: 0.85rem;
      padding-top: 0.45rem;
      border-top: 1px solid #94a3b8;
      font-size: 0.75rem;
      color: #475569;
    }
    .packet-circuit-label {
      font-size: 0.7rem;
      color: #475569;
    }
    .packet-load-cell {
      white-space: nowrap;
    }
    .mobile-scroll-hint {
      display: none !important;
    }
  }
`;
