// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure-TypeScript synchronous Drizzle ORM driver for Node 26 built-in `node:sqlite`
 * (`DatabaseSync`), supporting typed `.get()`/`.all()`/`.run()`, savepoint-backed
 * nested transactions, and `drizzle-orm` SQL migration execution with zero native addons.
 *
 * Follow-up: Stable `drizzle-orm@0.45.x` does not yet ship `drizzle-orm/node-sqlite`.
 * Replace this shim with the official upstream driver in `adapter.ts` once Drizzle v1.0
 * ships stable (tracked in `docs/design/server-stack.md` and `docs/design/roadmap.md`).
 */

import type { DatabaseSync, SQLInputValue, StatementSync } from 'node:sqlite';
import { Column } from 'drizzle-orm/column';
import { entityKind, is } from 'drizzle-orm/entity';
import { DefaultLogger, NoopLogger, type Logger } from 'drizzle-orm/logger';
import { readMigrationFiles, type MigrationConfig } from 'drizzle-orm/migrator';
import {
  createTableRelationsHelpers,
  extractTablesRelationalConfig,
  type ExtractTablesWithRelations,
  type RelationalSchemaConfig,
  type TablesRelationalConfig,
} from 'drizzle-orm/relations';
import { fillPlaceholders, SQL, sql, type DriverValueDecoder, type Query } from 'drizzle-orm/sql';
import {
  BaseSQLiteDatabase,
  SQLitePreparedQuery,
  SQLiteSession,
  SQLiteSyncDialect,
  SQLiteTransaction,
  type PreparedQueryConfig as PreparedQueryConfigBase,
  type SelectedFieldsOrdered,
  type SQLiteExecuteMethod,
  type SQLiteTransactionConfig,
} from 'drizzle-orm/sqlite-core';
import { Subquery } from 'drizzle-orm/subquery';
import { getTableName } from 'drizzle-orm/table';

/** Normalized write result returned by synchronous `node:sqlite` statements. */
export interface NodeSqliteRunResult {
  readonly changes: number;
  readonly lastInsertRowid: number | bigint;
}

type PreparedQueryConfig = Omit<PreparedQueryConfigBase, 'statement' | 'run'>;

function toSqlParams(params: unknown[]): SQLInputValue[] {
  return params.map((v) => {
    if (v === undefined) return null;
    if (typeof v === 'boolean') return v ? 1 : 0;
    return v as SQLInputValue;
  });
}

function mapResultRow(
  columns: SelectedFieldsOrdered,
  row: unknown[],
  joinsNotNullableMap: Record<string, boolean> | undefined,
): Record<string, unknown> {
  const nullifyMap: Record<string, string | false> = {};
  const result: Record<string, unknown> = {};

  for (let columnIndex = 0; columnIndex < columns.length; columnIndex++) {
    const { path, field } = columns[columnIndex]!;
    let decoder: DriverValueDecoder<unknown, unknown>;
    if (is(field, Column)) {
      decoder = field;
    } else if (is(field, SQL)) {
      decoder = (field as unknown as { decoder: DriverValueDecoder<unknown, unknown> }).decoder;
    } else if (is(field, Subquery)) {
      decoder = (
        field as unknown as { _: { sql: { decoder: DriverValueDecoder<unknown, unknown> } } }
      )._.sql.decoder;
    } else {
      decoder = (field as unknown as { sql: { decoder: DriverValueDecoder<unknown, unknown> } }).sql
        .decoder;
    }

    let node = result;
    for (let i = 0; i < path.length; i++) {
      const chunk = path[i]!;
      if (i < path.length - 1) {
        if (!(chunk in node)) {
          node[chunk] = {};
        }
        node = node[chunk] as Record<string, unknown>;
      } else {
        const rawValue = row[columnIndex];
        const value = rawValue === null ? null : decoder.mapFromDriverValue(rawValue);
        node[chunk] = value;
        if (joinsNotNullableMap && is(field, Column) && path.length === 2) {
          const objectName = path[0]!;
          if (!(objectName in nullifyMap)) {
            nullifyMap[objectName] = value === null ? getTableName(field.table) : false;
          } else if (
            typeof nullifyMap[objectName] === 'string' &&
            nullifyMap[objectName] !== getTableName(field.table)
          ) {
            nullifyMap[objectName] = false;
          }
        }
      }
    }
  }

  if (joinsNotNullableMap) {
    for (const [objectName, tableName] of Object.entries(nullifyMap)) {
      if (typeof tableName === 'string' && !joinsNotNullableMap[tableName]) {
        result[objectName] = null;
      }
    }
  }
  return result;
}

/** Prepared synchronous query backed by a Node 26 `node:sqlite` `StatementSync`. */
export class NodeSqlitePreparedQuery<
  T extends PreparedQueryConfig = PreparedQueryConfig,
> extends SQLitePreparedQuery<{
  type: 'sync';
  run: NodeSqliteRunResult;
  all: T['all'];
  get: T['get'];
  values: T['values'];
  execute: T['execute'];
}> {
  public static override readonly [entityKind]: string = 'NodeSqlitePreparedQuery';
  declare public joinsNotNullableMap?: Record<string, boolean>;

  private readonly stmt: StatementSync;
  private readonly logger: Logger;
  private readonly fields: SelectedFieldsOrdered | undefined;
  private readonly arrayMode: boolean;
  private readonly customResultMapper?: (rows: unknown[][]) => unknown;

  constructor(
    stmt: StatementSync,
    query: Query,
    logger: Logger,
    fields: SelectedFieldsOrdered | undefined,
    executeMethod: SQLiteExecuteMethod,
    isResponseInArrayMode: boolean,
    customResultMapper?: (rows: unknown[][]) => unknown,
  ) {
    super('sync', executeMethod, query);
    this.stmt = stmt;
    this.logger = logger;
    this.fields = fields;
    this.arrayMode = isResponseInArrayMode;
    this.customResultMapper = customResultMapper;
  }

  public run(placeholderValues?: Record<string, unknown>): NodeSqliteRunResult {
    const params = toSqlParams(fillPlaceholders(this.query.params, placeholderValues ?? {}));
    this.logger.logQuery(this.query.sql, params);
    const res = this.stmt.run(...params);
    return { changes: Number(res.changes), lastInsertRowid: res.lastInsertRowid };
  }

  public all(placeholderValues?: Record<string, unknown>): T['all'] {
    const { fields, joinsNotNullableMap, query, logger, stmt, customResultMapper } = this;
    if (!fields && !customResultMapper) {
      const params = toSqlParams(fillPlaceholders(query.params, placeholderValues ?? {}));
      logger.logQuery(query.sql, params);
      stmt.setReturnArrays(false);
      return stmt.all(...params) as T['all'];
    }
    const rows = this.values(placeholderValues) as unknown[][];
    if (customResultMapper) {
      return customResultMapper(rows) as T['all'];
    }
    return rows.map((row) => mapResultRow(fields!, row, joinsNotNullableMap)) as T['all'];
  }

  public get(placeholderValues?: Record<string, unknown>): T['get'] {
    const params = toSqlParams(fillPlaceholders(this.query.params, placeholderValues ?? {}));
    this.logger.logQuery(this.query.sql, params);
    const { fields, stmt, joinsNotNullableMap, customResultMapper } = this;
    if (!fields && !customResultMapper) {
      stmt.setReturnArrays(false);
      return stmt.get(...params) as T['get'];
    }
    stmt.setReturnArrays(true);
    const row = stmt.get(...params) as unknown[] | undefined;
    if (!row) {
      return undefined as T['get'];
    }
    if (customResultMapper) {
      return customResultMapper([row]) as T['get'];
    }
    return mapResultRow(fields!, row, joinsNotNullableMap) as T['get'];
  }

  public values(placeholderValues?: Record<string, unknown>): T['values'] {
    const params = toSqlParams(fillPlaceholders(this.query.params, placeholderValues ?? {}));
    this.logger.logQuery(this.query.sql, params);
    this.stmt.setReturnArrays(true);
    return this.stmt.all(...params) as T['values'];
  }

  /** @internal */
  public isResponseInArrayMode(): boolean {
    return this.arrayMode;
  }
}

/** Synchronous Drizzle transaction supporting nested SQLite `SAVEPOINT`s. */
export class NodeSqliteTransaction<
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig,
> extends SQLiteTransaction<'sync', NodeSqliteRunResult, TFullSchema, TSchema> {
  public static override readonly [entityKind]: string = 'NodeSqliteTransaction';

  private readonly txDialect: SQLiteSyncDialect;
  private readonly txSession: NodeSqliteSession<TFullSchema, TSchema>;

  constructor(
    dialect: SQLiteSyncDialect,
    session: NodeSqliteSession<TFullSchema, TSchema>,
    schema: RelationalSchemaConfig<TSchema> | undefined,
    nestedIndex: number,
  ) {
    super('sync', dialect, session, schema, nestedIndex);
    this.txDialect = dialect;
    this.txSession = session;
  }

  public override transaction<T>(
    transaction: (tx: NodeSqliteTransaction<TFullSchema, TSchema>) => T,
  ): T {
    const savepointName = `sp_orm_${this.nestedIndex}`;
    const tx = new NodeSqliteTransaction<TFullSchema, TSchema>(
      this.txDialect,
      this.txSession,
      this.schema,
      this.nestedIndex + 1,
    );
    this.txSession.run(sql.raw(`SAVEPOINT ${savepointName}`));
    try {
      const result = transaction(tx);
      this.txSession.run(sql.raw(`RELEASE SAVEPOINT ${savepointName}`));
      return result;
    } catch (err) {
      this.txSession.run(sql.raw(`ROLLBACK TO SAVEPOINT ${savepointName}`));
      throw err;
    }
  }
}

/** Shared mutable transaction depth counter coordinating raw adapter and Drizzle ORM transactions. */
export interface SharedTxDepth {
  depth: number;
}

/** Synchronous Drizzle session bound to a Node 26 `DatabaseSync` connection. */
export class NodeSqliteSession<
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig,
> extends SQLiteSession<'sync', NodeSqliteRunResult, TFullSchema, TSchema> {
  public static override readonly [entityKind]: string = 'NodeSqliteSession';

  private readonly client: DatabaseSync;
  private readonly sessionDialect: SQLiteSyncDialect;
  private readonly schema: RelationalSchemaConfig<TSchema> | undefined;
  private readonly logger: Logger;
  private readonly txCounter: SharedTxDepth;

  constructor(
    client: DatabaseSync,
    dialect: SQLiteSyncDialect,
    schema: RelationalSchemaConfig<TSchema> | undefined,
    options: { readonly logger?: Logger; readonly txCounter?: SharedTxDepth } = {},
  ) {
    super(dialect);
    this.client = client;
    this.sessionDialect = dialect;
    this.schema = schema;
    this.logger = options.logger ?? new NoopLogger();
    this.txCounter = options.txCounter ?? { depth: 0 };
  }

  public override prepareQuery<T extends Omit<PreparedQueryConfig, 'run'>>(
    query: Query,
    fields: SelectedFieldsOrdered | undefined,
    executeMethod: SQLiteExecuteMethod,
    isResponseInArrayMode: boolean,
    customResultMapper?: (rows: unknown[][]) => unknown,
  ): NodeSqlitePreparedQuery<T> {
    const stmt = this.client.prepare(query.sql);
    return new NodeSqlitePreparedQuery<T>(
      stmt,
      query,
      this.logger,
      fields,
      executeMethod,
      isResponseInArrayMode,
      customResultMapper,
    );
  }

  public override transaction<T>(
    transaction: (tx: NodeSqliteTransaction<TFullSchema, TSchema>) => T,
    config: SQLiteTransactionConfig = {},
  ): T {
    const isOuter = this.txCounter.depth === 0;
    const savepointName = `sp_${this.txCounter.depth}`;
    const beginSql = isOuter
      ? `BEGIN ${(config.behavior ?? 'immediate').toUpperCase()}`
      : `SAVEPOINT ${savepointName}`;
    const tx = new NodeSqliteTransaction<TFullSchema, TSchema>(
      this.sessionDialect,
      this,
      this.schema,
      this.txCounter.depth + 1,
    );
    this.client.exec(beginSql);
    this.txCounter.depth++;
    try {
      const result = transaction(tx);
      this.txCounter.depth--;
      this.client.exec(isOuter ? 'COMMIT' : `RELEASE SAVEPOINT ${savepointName}`);
      return result;
    } catch (err) {
      this.txCounter.depth--;
      this.client.exec(isOuter ? 'ROLLBACK' : `ROLLBACK TO SAVEPOINT ${savepointName}`);
      throw err;
    }
  }
}

/** Synchronous Drizzle ORM database class bound to Node 26 `DatabaseSync`. */
export class NodeSqliteDatabase<
  TSchema extends Record<string, unknown> = Record<string, never>,
> extends BaseSQLiteDatabase<'sync', NodeSqliteRunResult, TSchema> {
  public static override readonly [entityKind]: string = 'NodeSqliteDatabase';
  public readonly $client: DatabaseSync;

  constructor(
    client: DatabaseSync,
    dialect: SQLiteSyncDialect,
    session: NodeSqliteSession<TSchema, ExtractTablesWithRelations<TSchema>>,
    schema: RelationalSchemaConfig<ExtractTablesWithRelations<TSchema>> | undefined,
  ) {
    super('sync', dialect, session, schema);
    this.$client = client;
  }
}

/** Creates a typed synchronous Drizzle ORM instance over a Node 26 `DatabaseSync`. */
export function createNodeSqliteDrizzle<
  TSchema extends Record<string, unknown> = Record<string, never>,
>(
  client: DatabaseSync,
  options: {
    readonly schema?: TSchema;
    readonly logger?: boolean | Logger;
    readonly txCounter?: SharedTxDepth;
  } = {},
): NodeSqliteDatabase<TSchema> {
  const dialect = new SQLiteSyncDialect();
  const logger =
    options.logger === true
      ? new DefaultLogger()
      : options.logger === false
        ? undefined
        : options.logger;

  let schema: RelationalSchemaConfig<ExtractTablesWithRelations<TSchema>> | undefined;
  if (options.schema) {
    const tablesConfig = extractTablesRelationalConfig(options.schema, createTableRelationsHelpers);
    schema = {
      fullSchema: options.schema,
      schema: tablesConfig.tables as ExtractTablesWithRelations<TSchema>,
      tableNamesMap: tablesConfig.tableNamesMap,
    };
  }

  const session = new NodeSqliteSession<TSchema, ExtractTablesWithRelations<TSchema>>(
    client,
    dialect,
    schema,
    { logger, txCounter: options.txCounter },
  );
  return new NodeSqliteDatabase<TSchema>(client, dialect, session, schema);
}

/** Applies pending SQL migrations from `config.migrationsFolder` and returns newly applied hashes. */
export function migrateNodeSqlite<TSchema extends Record<string, unknown>>(
  db: NodeSqliteDatabase<TSchema>,
  config: MigrationConfig,
): string[] {
  const migrations = readMigrationFiles(config);
  const table =
    typeof config === 'string'
      ? '__drizzle_migrations'
      : (config.migrationsTable ?? '__drizzle_migrations');

  const internalDb = db as unknown as {
    dialect: SQLiteSyncDialect;
    session: NodeSqliteSession<TSchema, ExtractTablesWithRelations<TSchema>>;
  };

  let beforeCount = 0;
  try {
    const rows = internalDb.session.values(
      sql`SELECT COUNT(*) FROM ${sql.identifier(table)}`,
    ) as unknown[][];
    beforeCount = Number(rows[0]?.[0] ?? 0);
  } catch {
    // Migrations table does not exist yet on a fresh database
  }

  internalDb.dialect.migrate(
    migrations,
    internalDb.session as unknown as Parameters<SQLiteSyncDialect['migrate']>[1],
    config,
  );

  const afterRows = internalDb.session.values(
    sql`SELECT hash FROM ${sql.identifier(table)} ORDER BY id ASC`,
  ) as unknown[][];
  return afterRows.slice(beforeCount).map((r) => String(r[0]));
}
