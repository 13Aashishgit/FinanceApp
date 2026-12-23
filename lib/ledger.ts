import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

export type AccountKind = "bank" | "card" | "cash";
export type TransactionType = "expense" | "income" | "transfer";
export type TransactionDirection = "in" | "out";
export type ImportStatus = "waiting" | "posted" | "rejected";

export interface AccountInput {
  name: string;
  kind: AccountKind;
}

export interface AccountSummary {
  id: number;
  name: string;
  kind: AccountKind;
  balancePaise: number;
}

export interface TransactionInput {
  accountId: number;
  date: string;
  description: string;
  category: string;
  amountPaise: number;
  type: "expense" | "income";
}

export interface TransferInput {
  fromAccountId: number;
  toAccountId: number;
  date: string;
  description: string;
  amountPaise: number;
}

export interface TransactionRow {
  id: number;
  date: string;
  description: string;
  category: string;
  amountPaise: number;
  type: TransactionType;
  direction: TransactionDirection;
  accountId: number | null;
  accountName: string | null;
  transferPairId: string | null;
}

export interface CategoryRule {
  id: number;
  pattern: string;
  categoryName: string;
  updatedAt: string;
}

export interface StatementLineInput {
  date: string;
  description: string;
  amountPaise: number;
  direction: TransactionDirection;
  category: string;
}

export interface StatementImportInput {
  sourceFile: string;
  rawPath: string;
  accountId: number;
  openingPaise: number;
  totalInPaise: number;
  totalOutPaise: number;
  closingPaise: number;
  matched: boolean;
  mismatchNote: string | null;
  lines: StatementLineInput[];
}

export interface ImportSummary {
  id: number;
  sourceFile: string;
  rawPath: string;
  accountId: number;
  accountName: string | null;
  status: ImportStatus;
  openingPaise: number;
  totalInPaise: number;
  totalOutPaise: number;
  closingPaise: number;
  mismatchNote: string | null;
  lineCount: number;
  createdAt: string;
}

const SCHEMA_VERSION = 2;

const globalForDb = globalThis as unknown as {
  financeDb?: DatabaseSync;
  financeDbSchemaVersion?: number;
};

function ensureTransactionColumns(db: DatabaseSync): void {
  const columns = db
    .prepare("PRAGMA table_info(transactions)")
    .all() as Array<{ name: string }>;
  const existing = new Set(columns.map((col) => col.name));

  if (!existing.has("account_id")) {
    db.exec(
      "ALTER TABLE transactions ADD COLUMN account_id INTEGER REFERENCES accounts(id);",
    );
  }
  if (!existing.has("type")) {
    db.exec(
      "ALTER TABLE transactions ADD COLUMN type TEXT NOT NULL DEFAULT 'expense';",
    );
  }
  if (!existing.has("direction")) {
    db.exec(
      "ALTER TABLE transactions ADD COLUMN direction TEXT NOT NULL DEFAULT 'out';",
    );
  }
  if (!existing.has("transfer_pair_id")) {
    db.exec("ALTER TABLE transactions ADD COLUMN transfer_pair_id TEXT;");
  }
  if (!existing.has("import_id")) {
    db.exec(
      "ALTER TABLE transactions ADD COLUMN import_id INTEGER REFERENCES imports(id);",
    );
  }
}

function getDb(): DatabaseSync {
  if (
    globalForDb.financeDb &&
    globalForDb.financeDbSchemaVersion === SCHEMA_VERSION
  ) {
    return globalForDb.financeDb;
  }

  let db = globalForDb.financeDb;
  if (!db) {
    const dataDir = path.join(process.cwd(), "data");
    fs.mkdirSync(dataDir, { recursive: true });
    const dbPath = path.join(dataDir, "finance.sqlite");
    db = new DatabaseSync(dbPath, { timeout: 5000 });
  }

  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE COLLATE NOCASE,
      kind TEXT NOT NULL CHECK (kind IN ('bank', 'card', 'cash')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS imports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      source_file TEXT NOT NULL,
      raw_path TEXT NOT NULL,
      account_id INTEGER NOT NULL REFERENCES accounts(id),
      status TEXT NOT NULL CHECK (status IN ('waiting', 'posted', 'rejected')),
      opening_paise INTEGER NOT NULL,
      total_in_paise INTEGER NOT NULL,
      total_out_paise INTEGER NOT NULL,
      closing_paise INTEGER NOT NULL,
      mismatch_note TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      posted_on TEXT NOT NULL,
      description TEXT NOT NULL,
      category TEXT NOT NULL,
      amount_paise INTEGER NOT NULL,
      account_id INTEGER REFERENCES accounts(id),
      type TEXT NOT NULL DEFAULT 'expense',
      direction TEXT NOT NULL DEFAULT 'out',
      transfer_pair_id TEXT,
      import_id INTEGER REFERENCES imports(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS statement_lines (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      import_id INTEGER NOT NULL REFERENCES imports(id) ON DELETE CASCADE,
      posted_on TEXT NOT NULL,
      description TEXT NOT NULL,
      amount_paise INTEGER NOT NULL,
      direction TEXT NOT NULL CHECK (direction IN ('in', 'out')),
      category TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL CHECK (status IN ('waiting', 'posted'))
    );

    CREATE TABLE IF NOT EXISTS rules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      pattern TEXT NOT NULL UNIQUE COLLATE NOCASE,
      category_name TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  ensureTransactionColumns(db);

  globalForDb.financeDb = db;
  globalForDb.financeDbSchemaVersion = SCHEMA_VERSION;
  return db;
}

/**
 * node:sqlite returns rows with a null prototype, which React Server Components
 * cannot serialize as props to Client Components. Spreading copies them into
 * plain objects with Object.prototype.
 */
function toPlainRow<T>(row: unknown): T {
  return { ...(row as Record<string, unknown>) } as T;
}

function toPlainRows<T>(rows: unknown[]): T[] {
  return rows.map((row) => toPlainRow<T>(row));
}

export function addAccount(input: AccountInput): AccountSummary {
  const db = getDb();
  const duplicate = db
    .prepare("SELECT id FROM accounts WHERE lower(name) = lower(?)")
    .get(input.name) as { id: number } | undefined;

  if (duplicate) {
    throw new Error("An account with that name already exists.");
  }

  const result = db
    .prepare("INSERT INTO accounts (name, kind) VALUES (?, ?)")
    .run(input.name, input.kind);

  return {
    id: Number(result.lastInsertRowid),
    name: input.name,
    kind: input.kind,
    balancePaise: 0,
  };
}

export function listAccounts(): AccountSummary[] {
  const db = getDb();
  const stmt = db.prepare(`
    SELECT
      a.id,
      a.name,
      a.kind,
      COALESCE(SUM(
        CASE
          WHEN t.id IS NULL THEN 0
          WHEN t.direction = 'in' THEN t.amount_paise
          ELSE -t.amount_paise
        END
      ), 0) AS balancePaise
    FROM accounts a
    LEFT JOIN transactions t ON t.account_id = a.id
    GROUP BY a.id, a.name, a.kind
    ORDER BY a.id ASC
  `);

  return toPlainRows<AccountSummary>(stmt.all());
}

export function addTransaction(input: TransactionInput): number {
  const db = getDb();
  const direction: TransactionDirection =
    input.type === "income" ? "in" : "out";

  const result = db
    .prepare(`
      INSERT INTO transactions (
        posted_on, description, category, amount_paise, account_id, type, direction
      )
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      input.date,
      input.description,
      input.category,
      input.amountPaise,
      input.accountId,
      input.type,
      direction,
    );

  return Number(result.lastInsertRowid);
}

export function addTransfer(input: TransferInput): string {
  if (input.fromAccountId === input.toAccountId) {
    throw new Error("Choose two different accounts for a transfer.");
  }

  const db = getDb();
  const pairId = crypto.randomUUID();
  const insert = db.prepare(`
    INSERT INTO transactions (
      posted_on, description, category, amount_paise, account_id, type, direction, transfer_pair_id
    )
    VALUES (?, ?, '', ?, ?, 'transfer', ?, ?)
  `);

  db.exec("BEGIN");
  try {
    insert.run(
      input.date,
      input.description,
      input.amountPaise,
      input.fromAccountId,
      "out",
      pairId,
    );
    insert.run(
      input.date,
      input.description,
      input.amountPaise,
      input.toAccountId,
      "in",
      pairId,
    );
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }

  return pairId;
}

export function listTransactions(): TransactionRow[] {
  const db = getDb();
  const stmt = db.prepare(`
    SELECT
      t.id,
      t.posted_on AS date,
      t.description,
      t.category,
      t.amount_paise AS amountPaise,
      t.type,
      t.direction,
      t.account_id AS accountId,
      a.name AS accountName,
      t.transfer_pair_id AS transferPairId
    FROM transactions t
    LEFT JOIN accounts a ON a.id = t.account_id
    ORDER BY t.posted_on DESC, t.id DESC
  `);

  return toPlainRows<TransactionRow>(stmt.all());
}

export function updateTransactionCategory(
  transactionId: number,
  category: string,
): { id: number; description: string; category: string } | null {
  const db = getDb();
  const row = db
    .prepare(
      "SELECT id, description, type FROM transactions WHERE id = ?",
    )
    .get(transactionId) as
    | { id: number; description: string; type: TransactionType }
    | undefined;

  if (!row || row.type !== "expense") {
    return null;
  }

  db.prepare("UPDATE transactions SET category = ? WHERE id = ?").run(
    category,
    transactionId,
  );

  return {
    id: row.id,
    description: row.description,
    category,
  };
}

export function upsertCategoryRule(
  pattern: string,
  categoryName: string,
): CategoryRule {
  const db = getDb();
  db.prepare(`
    INSERT INTO rules (pattern, category_name, updated_at)
    VALUES (?, ?, datetime('now'))
    ON CONFLICT(pattern) DO UPDATE SET
      category_name = excluded.category_name,
      updated_at = datetime('now')
  `).run(pattern, categoryName);

  const saved = db
    .prepare(`
      SELECT
        id,
        pattern,
        category_name AS categoryName,
        updated_at AS updatedAt
      FROM rules
      WHERE lower(pattern) = lower(?)
    `)
    .get(pattern);

  return toPlainRow<CategoryRule>(saved);
}

export function listCategoryRules(): CategoryRule[] {
  const db = getDb();
  const stmt = db.prepare(`
    SELECT
      id,
      pattern,
      category_name AS categoryName,
      updated_at AS updatedAt
    FROM rules
    ORDER BY updated_at DESC, id DESC
  `);

  return toPlainRows<CategoryRule>(stmt.all());
}

export function deleteCategoryRule(ruleId: number): void {
  const db = getDb();
  db.prepare("DELETE FROM rules WHERE id = ?").run(ruleId);
}

export function createStatementImport(
  input: StatementImportInput,
): { importId: number; status: ImportStatus } {
  const db = getDb();
  const status: ImportStatus = input.matched ? "posted" : "waiting";

  const insertImport = db.prepare(`
    INSERT INTO imports (
      source_file,
      raw_path,
      account_id,
      status,
      opening_paise,
      total_in_paise,
      total_out_paise,
      closing_paise,
      mismatch_note
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertLine = db.prepare(`
    INSERT INTO statement_lines (
      import_id, posted_on, description, amount_paise, direction, category, status
    )
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const insertTx = db.prepare(`
    INSERT INTO transactions (
      posted_on, description, category, amount_paise, account_id, type, direction, import_id
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  db.exec("BEGIN");
  try {
    const result = insertImport.run(
      input.sourceFile,
      input.rawPath,
      input.accountId,
      status,
      input.openingPaise,
      input.totalInPaise,
      input.totalOutPaise,
      input.closingPaise,
      input.mismatchNote,
    );
    const importId = Number(result.lastInsertRowid);

    for (const line of input.lines) {
      insertLine.run(
        importId,
        line.date,
        line.description,
        line.amountPaise,
        line.direction,
        line.category,
        status,
      );

      if (input.matched) {
        const txType: TransactionType =
          line.direction === "in" ? "income" : "expense";
        insertTx.run(
          line.date,
          line.description,
          line.category,
          line.amountPaise,
          input.accountId,
          txType,
          line.direction,
          importId,
        );
      }
    }

    db.exec("COMMIT");
    return { importId, status };
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

export function listImports(): ImportSummary[] {
  const db = getDb();
  const stmt = db.prepare(`
    SELECT
      i.id,
      i.source_file AS sourceFile,
      i.raw_path AS rawPath,
      i.account_id AS accountId,
      a.name AS accountName,
      i.status,
      i.opening_paise AS openingPaise,
      i.total_in_paise AS totalInPaise,
      i.total_out_paise AS totalOutPaise,
      i.closing_paise AS closingPaise,
      i.mismatch_note AS mismatchNote,
      COUNT(sl.id) AS lineCount,
      i.created_at AS createdAt
    FROM imports i
    LEFT JOIN accounts a ON a.id = i.account_id
    LEFT JOIN statement_lines sl ON sl.import_id = i.id
    GROUP BY i.id
    ORDER BY i.id DESC
  `);

  return toPlainRows<ImportSummary>(stmt.all());
}

export function deleteImport(importId: number): { rawPath: string } | null {
  const db = getDb();
  const existing = db
    .prepare("SELECT raw_path AS rawPath FROM imports WHERE id = ?")
    .get(importId) as { rawPath: string } | undefined;

  if (!existing) {
    return null;
  }

  db.exec("BEGIN");
  try {
    db.prepare("DELETE FROM transactions WHERE import_id = ?").run(importId);
    db.prepare("DELETE FROM statement_lines WHERE import_id = ?").run(importId);
    db.prepare("DELETE FROM imports WHERE id = ?").run(importId);
    db.exec("COMMIT");
    return toPlainRow<{ rawPath: string }>(existing);
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}