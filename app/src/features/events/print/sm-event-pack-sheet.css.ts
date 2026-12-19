// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Shadow DOM & print styles for `<sm-event-pack-sheet>`. */

import { css } from 'lit';

/** Printable Pack Sheet stylesheet (`@page`, fixed table layout, nested & excluded row styles). */
export const packSheetStyles = css`
  :host {
    display: none;
  }
  @media print {
    :host {
      display: block !important;
      color: #000000;
      background: #ffffff;
    }
    :host([hidden]) {
      display: none !important;
    }
  }
  .meta-grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 0.6rem;
    padding: 0.65rem 0;
    border-top: 2px solid #000;
    border-bottom: 1px solid #888;
    margin-bottom: 0.9rem;
    font-size: 0.85rem;
  }
  h2 {
    margin: 0.8rem 0 0.35rem;
    font-size: 0.96rem;
    break-after: avoid;
    page-break-after: avoid;
  }
  table {
    width: 100%;
    table-layout: fixed;
    border-collapse: collapse;
    font-size: 0.84rem;
    margin-bottom: 0.85rem;
  }
  th,
  td {
    border-bottom: 1px solid #ccc;
    padding: 0.34rem 0.45rem;
    text-align: left;
    overflow-wrap: break-word;
  }
  tr {
    break-inside: avoid;
    page-break-inside: avoid;
  }
  th {
    font-size: 0.74rem;
    text-transform: uppercase;
    border-bottom: 1.5px solid #000;
    background: transparent;
    color: #222;
  }
  .chk {
    font-size: 0.96rem;
    text-align: center;
    width: 44px;
  }
  .col-tag {
    width: 96px;
  }
  .col-serial {
    width: 120px;
  }
  .col-qty {
    width: 72px;
    text-align: right;
  }
  .col-track {
    width: 96px;
  }
  .nested-cell {
    padding-left: 1.35rem;
  }
  .excluded-row {
    color: #666;
    text-decoration: line-through;
  }
  .sub {
    color: #444;
    font-size: 0.78rem;
  }
  .footer-bar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.75rem;
    font-size: 0.84rem;
    border-top: 1.5px solid #000;
    padding-top: 0.45rem;
    margin-top: 0.5rem;
  }
  .sheet-head-bar {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    margin-bottom: 0.4rem;
  }
  .sheet-title {
    margin: 0;
    font-size: 1.35rem;
  }
  .sheet-kind-status {
    font-size: 0.82rem;
    text-transform: uppercase;
  }
  .crew-notes-box {
    padding: 0.5rem 0.7rem;
    border: 1px solid #999;
    margin-bottom: 0.85rem;
    font-size: 0.85rem;
  }
`;
