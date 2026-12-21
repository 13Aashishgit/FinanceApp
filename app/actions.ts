"use server";

import { revalidatePath } from "next/cache";
import { addExpense } from "@/lib/ledger";
import { rupeesToPaise } from "@/lib/money";

export interface ExpenseFormState {
  error: string | null;
  savedId: number;
}

export async function saveExpense(
  _prevState: ExpenseFormState,
  formData: FormData,
): Promise<ExpenseFormState> {
  const amount = String(formData.get("amount") ?? "");
  const date = String(formData.get("date") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const category = String(formData.get("category") ?? "").trim();

  if (!date) {
    return { error: "Choose a date.", savedId: 0 };
  }
  if (!description) {
    return { error: "Enter a description.", savedId: 0 };
  }
  if (!category) {
    return { error: "Enter a category name.", savedId: 0 };
  }

  let amountPaise: number;
  try {
    amountPaise = rupeesToPaise(amount);
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Enter a valid amount.",
      savedId: 0,
    };
  }

  if (amountPaise <= 0) {
    return { error: "Amount must be greater than zero.", savedId: 0 };
  }

  const saved = addExpense({
    date,
    description,
    category,
    amountPaise,
  });

  // Tell Next.js to re-run app/page.tsx so the new row shows up immediately.
  revalidatePath("/");

  return { error: null, savedId: saved.id };
}