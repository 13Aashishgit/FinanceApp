import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

export type AccountKind = "bank" | "card" | "cash";
export type TransactionType = "expense" | "income" | "transfer";
export type TransactionDirection = "in" | "out";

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

const globalForDb = globalThis as unknown as {
  financeDb?: DatabaseSync;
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
}

function getDb(): DatabaseSync {
  if (globalForDb.financeDb) {
    return globalForDb.financeDb;
  }

  const dataDir = path.join(process.cwd(), "data");
  fs.mkdirSync(dataDir, { recursive: true });
  const dbPath = path.join(dataDir, "finance.sqlite");

  const db = new DatabaseSync(dbPath, { timeout: 5000 });

  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE COLLATE NOCASE,
      kind TEXT NOT NULL CHECK (kind IN ('bank', 'card', 'cash')),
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
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  ensureTransactionColumns(db);

  globalForDb.financeDb = db;
  return db;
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

  return stmt.all() as unknown as AccountSummary[];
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

  return stmt.all() as unknown as TransactionRow[];
}