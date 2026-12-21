import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

export interface ExpenseInput {
  date: string;
  description: string;
  category: string;
  amountPaise: number;
}

export interface ExpenseRow {
  id: number;
  date: string;
  description: string;
  category: string;
  amountPaise: number;
}

// A box on Node's global object that stays alive across Next.js dev reloads.
const globalForDb = globalThis as unknown as {
  financeDb?: DatabaseSync;
};

function getDb(): DatabaseSync {
  // 1. If we already opened the database earlier, reuse that same connection.
  if (globalForDb.financeDb) {
    return globalForDb.financeDb;
  }

  // 2. Build the path to <project>/data/finance.sqlite and create "data" if missing.
  const dataDir = path.join(process.cwd(), "data");
  fs.mkdirSync(dataDir, { recursive: true });
  const dbPath = path.join(dataDir, "finance.sqlite");

  // 3. Open the SQLite file (wait up to 5000ms if another query is finishing).
  const db = new DatabaseSync(dbPath, { timeout: 5000 });

  // 4. Turn on safe SQLite settings and create the table if it doesn't exist yet.
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      posted_on TEXT NOT NULL,
      description TEXT NOT NULL,
      category TEXT NOT NULL,
      amount_paise INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  // 5. Remember this open connection for next time, then return it.
  globalForDb.financeDb = db;
  return db;
}

// Function 1: Save one expense row into SQLite.
export function addExpense(input: ExpenseInput): ExpenseRow {
  const db = getDb();
  const stmt = db.prepare(`
    INSERT INTO transactions (posted_on, description, category, amount_paise)
    VALUES (?, ?, ?, ?)
  `);

  const result = stmt.run(
    input.date,
    input.description,
    input.category,
    input.amountPaise,
  );

  return {
    id: Number(result.lastInsertRowid),
    date: input.date,
    description: input.description,
    category: input.category,
    amountPaise: input.amountPaise,
  };
}

// Function 2: Read all saved expenses back from SQLite (newest first).
export function listExpenses(): ExpenseRow[] {
  const db = getDb();
  const stmt = db.prepare(`
    SELECT
      id,
      posted_on AS date,
      description,
      category,
      amount_paise AS amountPaise
    FROM transactions
    ORDER BY posted_on DESC, id DESC
  `);

  return stmt.all() as unknown as ExpenseRow[];
} 