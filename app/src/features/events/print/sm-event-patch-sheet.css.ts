// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Shadow DOM & `@media print` stylesheet for `<sm-event-patch-sheet>`. */

import { css } from 'lit';

/** Printable Event Patch Sheet & Festival Changeover Matrix stylesheet (Portrait & Landscape safe). */
export const patchSheetStyles = css`
  :host {
    display: none;
    box-sizing: border-box;
  }
  @media print {
    :host([active]) {
      display: block !important;
      width: 100%;
      box-sizing: border-box;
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
    gap: 0.75rem;
    border-bottom: 2px solid #000;
    padding-bottom: 0.42rem;
    margin-bottom: 0.7rem;
  }
  .sheet-header-main {
    min-width: 0;
  }
  .sheet-header-stats {
    text-align: right;
    font-size: 0.76rem;
    white-space: nowrap;
    flex-shrink: 0;
  }
  .sheet-header h1 {
    margin: 0;
    font-size: 1.25rem;
    line-height: 1.2;
  }
  .sheet-meta {
    font-size: 0.78rem;
    color: #333;
    margin-top: 0.18rem;
    line-height: 1.3;
  }
  .topo-strip {
    display: flex;
    flex-wrap: wrap;
    gap: 0.38rem;
    margin-bottom: 0.75rem;
    font-size: 0.75rem;
  }
  .topo-item {
    padding: 0.22rem 0.48rem;
    border: 1px solid #999;
    border-radius: 3px;
    background: #f8f8f8;
    print-color-adjust: exact;
    -webkit-print-color-adjust: exact;
  }
  h2 {
    margin: 0.8rem 0 0.32rem;
    font-size: 0.88rem;
    text-transform: uppercase;
    letter-spacing: 0.03em;
    border-bottom: 1px solid #999;
    padding-bottom: 0.14rem;
    break-after: avoid;
    page-break-after: avoid;
  }
  h3 {
    margin: 0.5rem 0 0.22rem;
    font-size: 0.8rem;
    text-transform: uppercase;
    letter-spacing: 0.03em;
    color: #333;
    break-after: avoid;
    page-break-after: avoid;
  }

  /* Box-safe separated borders prevent Chrome print from clipping outer right/left edges */
  table {
    width: 100%;
    table-layout: fixed;
    border-collapse: separate;
    border-spacing: 0;
    box-sizing: border-box;
    border: 1px solid #999;
    border-radius: 3px;
    font-size: 0.73rem;
    line-height: 1.32;
    margin-bottom: 0.75rem;
  }
  thead {
    display: table-header-group;
  }
  th,
  td {
    box-sizing: border-box;
    border-right: 1px solid #c5c5c5;
    border-bottom: 1px solid #c5c5c5;
    padding: 0.24rem 0.32rem;
    text-align: left;
    vertical-align: top;
    overflow-wrap: break-word;
    word-break: break-word;
  }
  th:last-child,
  td:last-child {
    border-right: none;
  }
  tbody tr:last-child td {
    border-bottom: none;
  }
  th {
    background: #f0f2f5;
    border-bottom: 1.5px solid #777;
    font-size: 0.68rem;
    text-transform: uppercase;
    letter-spacing: 0.02em;
    font-weight: 700;
    white-space: nowrap;
    print-color-adjust: exact;
    -webkit-print-color-adjust: exact;
  }
  tr {
    break-inside: avoid;
    page-break-inside: avoid;
  }
  .col-num {
    width: 34px;
    text-align: center;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    padding-left: 0.2rem;
    padding-right: 0.2rem;
  }
  .col-48v {
    width: 34px;
    text-align: center;
    font-weight: 700;
    padding-left: 0.18rem;
    padding-right: 0.18rem;
  }
  .col-len {
    width: 44px;
    text-align: center;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
    padding-left: 0.2rem;
    padding-right: 0.2rem;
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
    font-size: 0.7rem;
    margin-top: 0.1rem;
  }
  .sub {
    color: #444;
    font-size: 0.71rem;
    margin-top: 0.08rem;
  }
  .stand-group-label {
    font-size: 0.72rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.03em;
    color: #333;
    margin: 0.35rem 0 0.22rem;
    break-after: avoid;
    page-break-after: avoid;
  }
  .stand-grid {
    display: flex;
    flex-wrap: wrap;
    gap: 0.42rem;
    font-size: 0.76rem;
    margin-bottom: 0.5rem;
  }
  .stand-box {
    flex: 0 1 auto;
    min-width: 155px;
    border: 1px solid #bbb;
    padding: 0.28rem 0.52rem;
    border-radius: 3px;
    background: #fafafa;
    print-color-adjust: exact;
    -webkit-print-color-adjust: exact;
  }
  .stand-box-external {
    border-style: dashed;
    background: #ffffff;
  }
  .page-break {
    break-before: page;
    page-break-before: always;
  }
  .footer-bar {
    display: flex;
    justify-content: space-between;
    margin-top: 0.85rem;
    border-top: 1px solid #cbd5e1;
    padding-top: 0.45rem;
    margin-top: 0.55rem;
    font-size: 0.74rem;
    color: #333;
  }
  .in-col-source {
    width: 16.5%;
  }
  .notes-present .in-col-source {
    width: 15.5%;
  }
  .in-col-mic {
    width: 18.5%;
  }
  .notes-present .in-col-mic {
    width: 16.5%;
  }
  .in-col-stand {
    width: 18.5%;
  }
  .notes-present .in-col-stand {
    width: 17.5%;
  }
  .in-col-chain {
    width: 23%;
  }
  .notes-present .in-col-chain {
    width: 21%;
  }
  .out-col-bus {
    width: 15%;
  }
  .notes-present .out-col-bus {
    width: 14%;
  }
  .out-col-console {
    width: 13%;
  }
  .out-col-chain {
    width: 26%;
  }
  .notes-present .out-col-chain {
    width: 23%;
  }
  .out-col-dest {
    width: 23%;
  }
  .notes-present .out-col-dest {
    width: 21%;
  }
`;
