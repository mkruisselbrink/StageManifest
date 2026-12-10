// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Deterministic state-machine parser for `mysqldump` SQL files.
 * Extracts `CREATE TABLE` column order and decodes multi-row `INSERT INTO` tuples
 * with full MySQL escape-sequence support.
 */

/** Parsed SQL cell value (`string | number | null`). */
export type SqlCellValue = string | number | null;

/** Parsed table record holding ordered column names and row objects. */
export interface ParsedSqlTable {
  readonly name: string;
  readonly columns: readonly string[];
  readonly rows: readonly Readonly<Record<string, SqlCellValue>>[];
}

function unescapeMysqlString(raw: string): string {
  let out = '';
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (ch === '\\' && i + 1 < raw.length) {
      const next = raw[++i];
      switch (next) {
        case '0':
          out += '\0';
          break;
        case 'b':
          out += '\b';
          break;
        case 'n':
          out += '\n';
          break;
        case 'r':
          out += '\r';
          break;
        case 't':
          out += '\t';
          break;
        case 'Z':
          out += '\x1a';
          break;
        case "'":
        case '"':
        case '\\':
        case '%':
        case '_':
          out += next;
          break;
        default:
          out += next;
          break;
      }
    } else {
      out += ch;
    }
  }
  return out;
}

function splitTopLevelCommas(body: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let inQuote = false;
  let start = 0;

  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (inQuote) {
      if (ch === '\\' && i + 1 < body.length) {
        i++;
      } else if (ch === "'") {
        inQuote = false;
      }
      continue;
    }
    if (ch === "'") {
      inQuote = true;
    } else if (ch === '(') {
      depth++;
    } else if (ch === ')') {
      depth = Math.max(0, depth - 1);
    } else if (ch === ',' && depth === 0) {
      parts.push(body.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(body.slice(start));
  return parts;
}

function extractCreateTableColumns(sql: string): Map<string, string[]> {
  const result = new Map<string, string[]>();
  const createStartRegex = /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?`([^`]+)`\s*\(/gi;
  let match: RegExpExecArray | null;

  while ((match = createStartRegex.exec(sql)) !== null) {
    const tableName = match[1];
    const openParenIdx = createStartRegex.lastIndex - 1;

    // Walk forward with balanced parentheses & quote tracking to find the exact matching ')'.
    let depth = 0;
    let inQuote = false;
    let closeParenIdx = -1;
    for (let i = openParenIdx; i < sql.length; i++) {
      const ch = sql[i];
      if (inQuote) {
        if (ch === '\\' && i + 1 < sql.length) {
          i++;
        } else if (ch === "'") {
          inQuote = false;
        }
        continue;
      }
      if (ch === "'") {
        inQuote = true;
      } else if (ch === '(') {
        depth++;
      } else if (ch === ')') {
        depth--;
        if (depth === 0) {
          closeParenIdx = i;
          break;
        }
      }
    }

    if (closeParenIdx === -1) break;
    createStartRegex.lastIndex = closeParenIdx + 1;

    const body = sql.slice(openParenIdx + 1, closeParenIdx);
    const columns: string[] = [];
    for (const part of splitTopLevelCommas(body)) {
      const trimmed = part.trim();
      if (!trimmed.startsWith('`')) continue;
      const colMatch = /^`([^`]+)`\s+/.exec(trimmed);
      if (colMatch) {
        columns.push(colMatch[1]);
      }
    }
    if (columns.length > 0) {
      result.set(tableName, columns);
    }
  }
  return result;
}

function parseValueTuples(
  sql: string,
  startIndex: number,
): {
  readonly tuples: SqlCellValue[][];
  readonly endIndex: number;
} {
  const tuples: SqlCellValue[][] = [];
  const len = sql.length;
  let i = startIndex;

  while (i < len) {
    // Skip whitespace & commas between tuples
    while (
      i < len &&
      (sql[i] === ' ' || sql[i] === '\t' || sql[i] === '\r' || sql[i] === '\n' || sql[i] === ',')
    ) {
      i++;
    }
    if (i >= len || sql[i] === ';') {
      return { tuples, endIndex: i + 1 };
    }
    if (sql[i] !== '(') {
      // Unexpected token; advance to semicolon
      const semi = sql.indexOf(';', i);
      return { tuples, endIndex: semi === -1 ? len : semi + 1 };
    }
    i++; // consume '('

    const row: SqlCellValue[] = [];
    while (i < len) {
      while (i < len && (sql[i] === ' ' || sql[i] === '\t' || sql[i] === '\r' || sql[i] === '\n')) {
        i++;
      }
      if (i >= len) break;
      if (sql[i] === ')') {
        i++;
        break;
      }

      if (sql[i] === "'") {
        // Quoted string literal
        i++;
        let raw = '';
        while (i < len) {
          const ch = sql[i];
          if (ch === '\\' && i + 1 < len) {
            raw += ch + sql[i + 1];
            i += 2;
          } else if (ch === "'") {
            if (i + 1 < len && sql[i + 1] === "'") {
              raw += "\\'";
              i += 2;
            } else {
              i++;
              break;
            }
          } else {
            raw += ch;
            i++;
          }
        }
        row.push(unescapeMysqlString(raw));
      } else {
        // Unquoted token: NULL, number, hex, boolean
        let token = '';
        while (i < len && sql[i] !== ',' && sql[i] !== ')') {
          token += sql[i++];
        }
        const trimmed = token.trim();
        if (trimmed.toUpperCase() === 'NULL' || trimmed === '') {
          row.push(null);
        } else if (/^-?\d+(?:\.\d+)?$/.test(trimmed)) {
          const num = Number(trimmed);
          row.push(Number.isSafeInteger(num) ? num : trimmed);
        } else {
          row.push(trimmed);
        }
      }

      while (i < len && (sql[i] === ' ' || sql[i] === '\t' || sql[i] === '\r' || sql[i] === '\n')) {
        i++;
      }
      if (sql[i] === ',') {
        i++;
      } else if (sql[i] === ')') {
        i++;
        break;
      }
    }

    tuples.push(row);
  }

  return { tuples, endIndex: len };
}

/**
 * Parses a MySQL SQL dump string into a map of table name -> `{ columns, rows }`.
 */
export function parseMysqlDump(sql: string): Map<string, ParsedSqlTable> {
  const tableColumns = extractCreateTableColumns(sql);
  const rowsByTable = new Map<string, Record<string, SqlCellValue>[]>();

  for (const tableName of tableColumns.keys()) {
    rowsByTable.set(tableName, []);
  }

  const insertRegex = /INSERT\s+(?:IGNORE\s+)?INTO\s+`([^`]+)`(?:\s*\(([^)]+)\))?\s*VALUES\s*/gi;

  let match: RegExpExecArray | null;
  while ((match = insertRegex.exec(sql)) !== null) {
    const tableName = match[1];
    const explicitCols = match[2]
      ? match[2]
          .split(',')
          .map((c) => c.trim().replace(/^`|`$/g, ''))
          .filter(Boolean)
      : null;

    const cols = explicitCols ?? tableColumns.get(tableName) ?? [];
    if (cols.length > 0 && !tableColumns.has(tableName)) {
      tableColumns.set(tableName, cols);
    }

    const { tuples, endIndex } = parseValueTuples(sql, insertRegex.lastIndex);
    insertRegex.lastIndex = endIndex;

    let list = rowsByTable.get(tableName);
    if (!list) {
      list = [];
      rowsByTable.set(tableName, list);
    }

    for (const tuple of tuples) {
      const obj: Record<string, SqlCellValue> = {};
      for (let idx = 0; idx < tuple.length; idx++) {
        const colName = cols[idx] ?? `col_${idx}`;
        obj[colName] = tuple[idx];
      }
      list.push(obj);
    }
  }

  const out = new Map<string, ParsedSqlTable>();
  for (const [name, rows] of rowsByTable.entries()) {
    out.set(name, {
      name,
      columns: tableColumns.get(name) ?? [],
      rows,
    });
  }
  return out;
}
