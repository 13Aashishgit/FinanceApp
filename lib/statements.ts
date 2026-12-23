import fs from "node:fs";
import path from "node:path";
import { applyCategoryRule, stripSensitiveDigits } from "@/lib/categories";
import {
  createStatementImport,
  deleteImport,
  type ImportStatus,
  type StatementLineInput,
  type TransactionDirection,
} from "@/lib/ledger";
import { paiseToRupees, rupeesToPaise } from "@/lib/money";

export interface StatementTotals {
  openingPaise: number;
  moneyInPaise: number;
  moneyOutPaise: number;
  closingPaise: number;
}

export interface ParsedStatementLine {
  date: string;
  description: string;
  amountPaise: number;
  direction: TransactionDirection;
}

export interface ParsedStatement {
  printed: StatementTotals;
  parsed: StatementTotals;
  matched: boolean;
  mismatches: string[];
  lines: ParsedStatementLine[];
}

export interface ImportResult {
  importId: number;
  status: ImportStatus;
  matched: boolean;
  mismatches: string[];
  lineCount: number;
  rawPath: string;
}

/**
 * Splits a single CSV line into cells while preserving commas inside quotes
 * and unescaping doubled quotes ("").
 */
export function parseCsvRow(line: string): string[] {
  const cells: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];

    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      cells.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }

  cells.push(current.trim());
  return cells;
}

/**
 * Parses DD-MM-YYYY, DD/MM/YYYY, or YYYY-MM-DD into YYYY-MM-DD and validates
 * that the calendar date actually exists.
 */
export function parseStatementDate(rawDate: string): string {
  const trimmed = rawDate.trim();
  let year: number;
  let month: number;
  let day: number;

  const dmy = /^(\d{2})[-/](\d{2})[-/](\d{4})$/.exec(trimmed);
  const ymd = /^(\d{4})[-/](\d{2})[-/](\d{2})$/.exec(trimmed);

  if (dmy) {
    day = Number(dmy[1]);
    month = Number(dmy[2]);
    year = Number(dmy[3]);
  } else if (ymd) {
    year = Number(ymd[1]);
    month = Number(ymd[2]);
    day = Number(ymd[3]);
  } else {
    throw new Error(`Invalid statement date "${rawDate}". Use DD-MM-YYYY.`);
  }

  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    throw new Error(`Invalid calendar date "${rawDate}".`);
  }

  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function findColumnIndex(headers: string[], candidates: string[]): number {
  const normalized = headers.map((h) => h.toLowerCase().trim());
  return normalized.findIndex((h) => candidates.includes(h));
}

function parseOptionalPaise(rawCell: string | undefined): number {
  const trimmed = (rawCell ?? "").trim();
  if (!trimmed) {
    return 0;
  }
  return rupeesToPaise(trimmed);
}

/**
 * Parses a CSV bank or card statement, strips sensitive digits locally, and
 * verifies printed opening, money in, money out, and closing balances against
 * the parsed rows.
 */
export function parseCsvStatement(
  csvText: string,
  printedOverride?: Partial<StatementTotals>,
): ParsedStatement {
  const cleanText = csvText.replace(/^\uFEFF/, "");
  const rawLines = cleanText.split(/\r?\n/);

  const summary: Partial<StatementTotals> = {};
  let headerRowIndex = -1;
  let headers: string[] = [];

  for (let i = 0; i < rawLines.length; i++) {
    const line = rawLines[i].trim();
    if (!line) {
      continue;
    }

    const cells = parseCsvRow(line);
    const label = (cells[0] ?? "").toLowerCase();

    if (label === "opening balance" && cells[1]) {
      summary.openingPaise = rupeesToPaise(cells[1]);
      continue;
    }
    if (label === "money in" && cells[1]) {
      summary.moneyInPaise = rupeesToPaise(cells[1]);
      continue;
    }
    if (label === "money out" && cells[1]) {
      summary.moneyOutPaise = rupeesToPaise(cells[1]);
      continue;
    }
    if (label === "closing balance" && cells[1]) {
      summary.closingPaise = rupeesToPaise(cells[1]);
      continue;
    }

    const hasDate =
      findColumnIndex(cells, ["date", "posted on", "txn date", "transaction date"]) >= 0;
    const hasDesc =
      findColumnIndex(cells, ["description", "narration", "particulars", "details"]) >= 0;

    if (hasDate && hasDesc) {
      headerRowIndex = i;
      headers = cells;
      break;
    }
  }

  if (headerRowIndex < 0) {
    throw new Error(
      "Could not find a CSV header row with Date and Description columns.",
    );
  }

  const printed: StatementTotals = {
    openingPaise:
      printedOverride?.openingPaise ??
      summary.openingPaise ??
      (() => {
        throw new Error("Missing printed Opening Balance.");
      })(),
    moneyInPaise:
      printedOverride?.moneyInPaise ??
      summary.moneyInPaise ??
      (() => {
        throw new Error("Missing printed Money In total.");
      })(),
    moneyOutPaise:
      printedOverride?.moneyOutPaise ??
      summary.moneyOutPaise ??
      (() => {
        throw new Error("Missing printed Money Out total.");
      })(),
    closingPaise:
      printedOverride?.closingPaise ??
      summary.closingPaise ??
      (() => {
        throw new Error("Missing printed Closing Balance.");
      })(),
  };

  const dateCol = findColumnIndex(headers, [
    "date",
    "posted on",
    "txn date",
    "transaction date",
  ]);
  const descCol = findColumnIndex(headers, [
    "description",
    "narration",
    "particulars",
    "details",
  ]);
  const outCol = findColumnIndex(headers, [
    "debit",
    "money out",
    "withdrawal",
    "withdrawals",
  ]);
  const inCol = findColumnIndex(headers, [
    "credit",
    "money in",
    "deposit",
    "deposits",
  ]);

  if (outCol < 0 || inCol < 0) {
    throw new Error(
      "CSV header must include Debit/Money Out and Credit/Money In columns.",
    );
  }

  const parsedLines: ParsedStatementLine[] = [];
  let parsedInPaise = 0;
  let parsedOutPaise = 0;

  for (let i = headerRowIndex + 1; i < rawLines.length; i++) {
    const rawLine = rawLines[i].trim();
    if (!rawLine) {
      continue;
    }

    const cells = parseCsvRow(rawLine);
    const date = parseStatementDate(cells[dateCol] ?? "");
    const cleanDescription = stripSensitiveDigits(cells[descCol] ?? "")
      .replace(/\s+/g, " ")
      .trim();

    if (!cleanDescription) {
      throw new Error(`Row ${i + 1} is missing a description.`);
    }

    const outPaise = parseOptionalPaise(cells[outCol]);
    const inPaise = parseOptionalPaise(cells[inCol]);

    if (outPaise < 0 || inPaise < 0) {
      throw new Error(`Row ${i + 1} has a negative Debit or Credit value.`);
    }
    if ((outPaise > 0 && inPaise > 0) || (outPaise === 0 && inPaise === 0)) {
      throw new Error(
        `Row ${i + 1} must have a positive amount in either Debit or Credit.`,
      );
    }

    if (inPaise > 0) {
      parsedInPaise += inPaise;
      parsedLines.push({
        date,
        description: cleanDescription,
        amountPaise: inPaise,
        direction: "in",
      });
    } else {
      parsedOutPaise += outPaise;
      parsedLines.push({
        date,
        description: cleanDescription,
        amountPaise: outPaise,
        direction: "out",
      });
    }
  }

  if (parsedLines.length === 0) {
    throw new Error("CSV statement contains no transaction rows.");
  }

  const expectedClosingPaise =
    printed.openingPaise + parsedInPaise - parsedOutPaise;

  const mismatches: string[] = [];
  if (parsedInPaise !== printed.moneyInPaise) {
    mismatches.push(
      `Money In differs: printed ${paiseToRupees(printed.moneyInPaise)} vs parsed ${paiseToRupees(parsedInPaise)}`,
    );
  }
  if (parsedOutPaise !== printed.moneyOutPaise) {
    mismatches.push(
      `Money Out differs: printed ${paiseToRupees(printed.moneyOutPaise)} vs parsed ${paiseToRupees(parsedOutPaise)}`,
    );
  }
  if (expectedClosingPaise !== printed.closingPaise) {
    mismatches.push(
      `Closing Balance differs: printed ${paiseToRupees(printed.closingPaise)} vs parsed ${paiseToRupees(expectedClosingPaise)}`,
    );
  }

  return {
    printed,
    parsed: {
      openingPaise: printed.openingPaise,
      moneyInPaise: parsedInPaise,
      moneyOutPaise: parsedOutPaise,
      closingPaise: expectedClosingPaise,
    },
    matched: mismatches.length === 0,
    mismatches,
    lines: parsedLines,
  };
}

function sanitizeFileName(fileName: string): string {
  const base = path.basename(fileName).replace(/[^a-zA-Z0-9._-]/g, "_");
  return base || "statement.csv";
}

/**
 * Stores raw uploaded bytes in data/raw/, parses and reconciles the CSV, and
 * posts rows to the ledger only when all 4 printed totals match.
 */
export function importCsvStatement(input: {
  fileName: string;
  rawBytes: Buffer;
  accountId: number;
  printedOverride?: Partial<StatementTotals>;
}): ImportResult {
  const csvText = input.rawBytes.toString("utf8");
  const parsed = parseCsvStatement(csvText, input.printedOverride);

  const rawDir = path.join(process.cwd(), "data", "raw");
  fs.mkdirSync(rawDir, { recursive: true });
  const storedName = `${Date.now()}-${sanitizeFileName(input.fileName)}`;
  const rawPath = path.join(rawDir, storedName);
  fs.writeFileSync(rawPath, input.rawBytes);

  const statementLines: StatementLineInput[] = parsed.lines.map((line) => ({
    date: line.date,
    description: line.description,
    amountPaise: line.amountPaise,
    direction: line.direction,
    category:
      line.direction === "out"
        ? applyCategoryRule(line.description) ?? ""
        : "",
  }));

  try {
    const saved = createStatementImport({
      sourceFile: path.basename(input.fileName),
      rawPath,
      accountId: input.accountId,
      openingPaise: parsed.printed.openingPaise,
      totalInPaise: parsed.printed.moneyInPaise,
      totalOutPaise: parsed.printed.moneyOutPaise,
      closingPaise: parsed.printed.closingPaise,
      matched: parsed.matched,
      mismatchNote:
        parsed.mismatches.length > 0 ? parsed.mismatches.join(" | ") : null,
      lines: statementLines,
    });

    return {
      importId: saved.importId,
      status: saved.status,
      matched: parsed.matched,
      mismatches: parsed.mismatches,
      lineCount: statementLines.length,
      rawPath,
    };
  } catch (err) {
    fs.rmSync(rawPath, { force: true });
    throw err;
  }
}

/**
 * Deletes an import, any posted ledger rows created from it, and its raw file.
 */
export function removeStatementImport(importId: number): boolean {
  const deleted = deleteImport(importId);
  if (!deleted) {
    return false;
  }

  fs.rmSync(deleted.rawPath, { force: true });
  return true;
}
