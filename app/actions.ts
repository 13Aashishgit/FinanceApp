"use server";

import { revalidatePath } from "next/cache";
import {
  applyCategoryRule,
  correctExpenseCategory,
  learnCategoryRule,
} from "@/lib/categories";
import {
  addAccount,
  addTransaction,
  addTransfer,
  deleteCategoryRule,
  type AccountKind,
  type ImportStatus,
} from "@/lib/ledger";
import { rupeesToPaise } from "@/lib/money";
import {
  importCsvStatement,
  removeStatementImport,
} from "@/lib/statements";

export interface FormActionState {
  error: string | null;
  savedId: number;
}

export interface ImportActionState {
  error: string | null;
  message: string | null;
  status: ImportStatus | null;
  savedId: number;
}

function parsePositivePaise(rawAmount: string): number {
  const amountPaise = rupeesToPaise(rawAmount);
  if (amountPaise <= 0) {
    throw new Error("Amount must be greater than zero.");
  }
  return amountPaise;
}

function parseAccountId(rawId: FormDataEntryValue | null): number | null {
  const parsed = Number(rawId);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

export async function createAccount(
  prevState: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  const name = String(formData.get("name") ?? "").trim();
  const kind = String(formData.get("kind") ?? "") as AccountKind;

  if (!name) {
    return { error: "Enter an account name.", savedId: prevState.savedId };
  }
  if (kind !== "bank" && kind !== "card" && kind !== "cash") {
    return { error: "Choose bank, card, or cash.", savedId: prevState.savedId };
  }

  try {
    addAccount({ name, kind });
    revalidatePath("/");
    return { error: null, savedId: prevState.savedId + 1 };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Could not add account.",
      savedId: prevState.savedId,
    };
  }
}

export async function saveTransaction(
  prevState: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  const type = String(formData.get("type") ?? "expense");
  const accountId = parseAccountId(formData.get("accountId"));
  const amount = String(formData.get("amount") ?? "");
  const date = String(formData.get("date") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const enteredCategory = String(formData.get("category") ?? "").trim();

  if (type !== "expense" && type !== "income") {
    return { error: "Choose expense or income.", savedId: prevState.savedId };
  }
  if (!accountId) {
    return {
      error: "Create and select an account first.",
      savedId: prevState.savedId,
    };
  }
  if (!date) {
    return { error: "Choose a date.", savedId: prevState.savedId };
  }
  if (!description) {
    return { error: "Enter a description.", savedId: prevState.savedId };
  }

  const resolvedCategory =
    type === "expense"
      ? enteredCategory || applyCategoryRule(description) || ""
      : enteredCategory;

  if (type === "expense" && !resolvedCategory) {
    return { error: "Enter a category name.", savedId: prevState.savedId };
  }

  let amountPaise: number;
  try {
    amountPaise = parsePositivePaise(amount);
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Enter a valid amount.",
      savedId: prevState.savedId,
    };
  }

  addTransaction({
    accountId,
    date,
    description,
    category: resolvedCategory,
    amountPaise,
    type,
  });

  if (type === "expense") {
    learnCategoryRule(description, resolvedCategory);
  }

  revalidatePath("/");
  return { error: null, savedId: prevState.savedId + 1 };
}

export async function fixTransactionCategory(
  prevState: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  const transactionId = parseAccountId(formData.get("transactionId"));
  const category = String(formData.get("category") ?? "").trim();

  if (!transactionId) {
    return { error: "Invalid transaction.", savedId: prevState.savedId };
  }

  try {
    correctExpenseCategory(transactionId, category);
    revalidatePath("/");
    return { error: null, savedId: prevState.savedId + 1 };
  } catch (err) {
    return {
      error:
        err instanceof Error ? err.message : "Could not update category.",
      savedId: prevState.savedId,
    };
  }
}

export async function removeCategoryRule(formData: FormData): Promise<void> {
  const ruleId = parseAccountId(formData.get("ruleId"));
  if (!ruleId) {
    return;
  }

  deleteCategoryRule(ruleId);
  revalidatePath("/");
}

export async function saveTransfer(
  prevState: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  const fromAccountId = parseAccountId(formData.get("fromAccountId"));
  const toAccountId = parseAccountId(formData.get("toAccountId"));
  const amount = String(formData.get("amount") ?? "");
  const date = String(formData.get("date") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();

  if (!fromAccountId || !toAccountId) {
    return { error: "Select both accounts.", savedId: prevState.savedId };
  }
  if (fromAccountId === toAccountId) {
    return {
      error: "Choose two different accounts for a transfer.",
      savedId: prevState.savedId,
    };
  }
  if (!date) {
    return { error: "Choose a date.", savedId: prevState.savedId };
  }
  if (!description) {
    return { error: "Enter a description.", savedId: prevState.savedId };
  }

  let amountPaise: number;
  try {
    amountPaise = parsePositivePaise(amount);
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Enter a valid amount.",
      savedId: prevState.savedId,
    };
  }

  addTransfer({
    fromAccountId,
    toAccountId,
    date,
    description,
    amountPaise,
  });

  revalidatePath("/");
  return { error: null, savedId: prevState.savedId + 1 };
}

export async function uploadCsvStatement(
  prevState: ImportActionState,
  formData: FormData,
): Promise<ImportActionState> {
  const accountId = parseAccountId(formData.get("accountId"));
  const file = formData.get("file");

  if (!accountId) {
    return {
      error: "Create and select an account first.",
      message: null,
      status: null,
      savedId: prevState.savedId,
    };
  }
  if (!(file instanceof File) || file.size === 0) {
    return {
      error: "Choose a CSV file to upload.",
      message: null,
      status: null,
      savedId: prevState.savedId,
    };
  }

  try {
    const rawBytes = Buffer.from(await file.arrayBuffer());
    const result = importCsvStatement({
      fileName: file.name,
      rawBytes,
      accountId,
    });

    revalidatePath("/import");
    revalidatePath("/");

    const message = result.matched
      ? `Posted ${result.lineCount} lines to the ledger.`
      : `Held in waiting (${result.mismatches.join("; ")}). Ledger balances were not changed.`;

    return {
      error: null,
      message,
      status: result.status,
      savedId: prevState.savedId + 1,
    };
  } catch (err) {
    return {
      error:
        err instanceof Error ? err.message : "Could not read CSV statement.",
      message: null,
      status: null,
      savedId: prevState.savedId,
    };
  }
}

export async function deleteStatementImportAction(
  formData: FormData,
): Promise<void> {
  const importId = parseAccountId(formData.get("importId"));
  if (!importId) {
    return;
  }

  removeStatementImport(importId);
  revalidatePath("/import");
  revalidatePath("/");
}