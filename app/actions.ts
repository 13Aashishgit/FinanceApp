"use server";

import { revalidatePath } from "next/cache";
import {
  addAccount,
  addTransaction,
  addTransfer,
  type AccountKind,
} from "@/lib/ledger";
import { rupeesToPaise } from "@/lib/money";

export interface FormActionState {
  error: string | null;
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
  _prevState: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  const name = String(formData.get("name") ?? "").trim();
  const kind = String(formData.get("kind") ?? "") as AccountKind;

  if (!name) {
    return { error: "Enter an account name.", savedId: 0 };
  }
  if (kind !== "bank" && kind !== "card" && kind !== "cash") {
    return { error: "Choose bank, card, or cash.", savedId: 0 };
  }

  try {
    const account = addAccount({ name, kind });
    revalidatePath("/");
    return { error: null, savedId: account.id };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Could not add account.",
      savedId: 0,
    };
  }
}

export async function saveTransaction(
  _prevState: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  const type = String(formData.get("type") ?? "expense");
  const accountId = parseAccountId(formData.get("accountId"));
  const amount = String(formData.get("amount") ?? "");
  const date = String(formData.get("date") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const category = String(formData.get("category") ?? "").trim();

  if (type !== "expense" && type !== "income") {
    return { error: "Choose expense or income.", savedId: 0 };
  }
  if (!accountId) {
    return { error: "Create and select an account first.", savedId: 0 };
  }
  if (!date) {
    return { error: "Choose a date.", savedId: 0 };
  }
  if (!description) {
    return { error: "Enter a description.", savedId: 0 };
  }
  if (type === "expense" && !category) {
    return { error: "Enter a category name.", savedId: 0 };
  }

  let amountPaise: number;
  try {
    amountPaise = parsePositivePaise(amount);
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Enter a valid amount.",
      savedId: 0,
    };
  }

  const savedId = addTransaction({
    accountId,
    date,
    description,
    category,
    amountPaise,
    type,
  });

  revalidatePath("/");
  return { error: null, savedId };
}

export async function saveTransfer(
  _prevState: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  const fromAccountId = parseAccountId(formData.get("fromAccountId"));
  const toAccountId = parseAccountId(formData.get("toAccountId"));
  const amount = String(formData.get("amount") ?? "");
  const date = String(formData.get("date") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();

  if (!fromAccountId || !toAccountId) {
    return { error: "Select both accounts.", savedId: 0 };
  }
  if (fromAccountId === toAccountId) {
    return {
      error: "Choose two different accounts for a transfer.",
      savedId: 0,
    };
  }
  if (!date) {
    return { error: "Choose a date.", savedId: 0 };
  }
  if (!description) {
    return { error: "Enter a description.", savedId: 0 };
  }

  let amountPaise: number;
  try {
    amountPaise = parsePositivePaise(amount);
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Enter a valid amount.",
      savedId: 0,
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
  return { error: null, savedId: Date.now() };
}