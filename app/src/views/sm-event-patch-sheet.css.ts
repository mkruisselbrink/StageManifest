// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Shadow DOM & `@media print` stylesheet for `<sm-event-patch-sheet>`. */

import { css } from 'lit';

/** Printable Event Patch Sheet & Festival Changeover Matrix stylesheet. */
export const patchSheetStyles = css`
  :host {
    display: none;
  }
  @media print {
    :host([active]) {
      display: block !important;
      color: #000000;
      background: #ffffff;
      print-color-adjust: exact;
      -webkit-print-color-adjust: exact;
    }
  }
  .sheet-header {
    display: flex;
    justify-content: space-between;
    align-items: flex-end;
    gap: 1rem;
    border-bottom: 2px solid #000;
    padding-bottom: 0.5rem;
    margin-bottom: 0.75rem;
  }
  .sheet-header h1 {
    margin: 0;
    font-size: 1.35rem;
  }
  .sheet-meta {
    font-size: 0.82rem;
    color: #333;
    margin-top: 0.2rem;
  }
  .topo-strip {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
    margin-bottom: 0.85rem;
    font-size: 0.78rem;
  }
  .topo-item {
    padding: 0.25rem 0.5rem;
    border: 1px solid #999;
    border-radius: 3px;
    background: #f8f8f8;
    print-color-adjust: exact;
    -webkit-print-color-adjust: exact;
  }
  h2 {
    margin: 0.85rem 0 0.35rem;
    font-size: 0.96rem;
    text-transform: uppercase;
    letter-spacing: 0.03em;
    border-bottom: 1px solid #999;
    padding-bottom: 0.15rem;
    break-after: avoid;
    page-break-after: avoid;
  }
  h3 {
    margin: 0.55rem 0 0.25rem;
    font-size: 0.84rem;
    text-transform: uppercase;
    letter-spacing: 0.03em;
    color: #333;
    break-after: avoid;
    page-break-after: avoid;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.8rem;
    margin-bottom: 0.8rem;
  }
  thead {
    display: table-header-group;
  }
  th,
  td {
    border: 1px solid #bbb;
    padding: 0.28rem 0.38rem;
    text-align: left;
    vertical-align: top;
    overflow-wrap: break-word;
  }
  th {
    background: #f0f0f0;
    font-size: 0.72rem;
    text-transform: uppercase;
    font-weight: 700;
    print-color-adjust: exact;
    -webkit-print-color-adjust: exact;
  }
  tr {
    break-inside: avoid;
    page-break-inside: avoid;
  }
  .col-num {
    width: 36px;
    text-align: center;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }
  .col-48v {
    width: 38px;
    text-align: center;
    font-weight: 700;
  }
  .col-len {
    width: 48px;
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
  .row-unused {
    color: #666;
    background: #fafafa;
    print-color-adjust: exact;
    -webkit-print-color-adjust: exact;
  }
  .unused-text {
    text-decoration: line-through;
    color: #666;
  }
  .cell-changed {
    background: #fff6d6;
    font-weight: 600;
    print-color-adjust: exact;
    -webkit-print-color-adjust: exact;
  }
  .cell-added {
    background: #e8f1ff;
    font-weight: 600;
    print-color-adjust: exact;
    -webkit-print-color-adjust: exact;
  }
  .route-line {
    color: #1d4ed8;
    font-size: 0.72rem;
    margin-top: 0.1rem;
  }
  .sub {
    color: #444;
    font-size: 0.74rem;
  }
  .stand-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
    gap: 0.45rem;
    font-size: 0.8rem;
    margin-bottom: 0.8rem;
  }
  .stand-box {
    border: 1px solid #bbb;
    padding: 0.35rem 0.5rem;
    border-radius: 3px;
  }
  .page-break {
    break-before: page;
    page-break-before: always;
  }
  .footer-bar {
    display: flex;
    justify-content: space-between;
    border-top: 1.5px solid #000;
    padding-top: 0.35rem;
    margin-top: 0.6rem;
    font-size: 0.76rem;
    color: #333;
  }
`;
