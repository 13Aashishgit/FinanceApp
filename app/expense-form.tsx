"use client";

import { useActionState, useEffect, useState } from "react";
import type { AccountSummary, CategoryRule } from "@/lib/ledger";
import { saveTransaction, type FormActionState } from "./actions";

const initialState: FormActionState = { error: null, savedId: 0 };

function getLocalIsoDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function normalizeDescription(text: string): string {
  return text
    .replace(/\b(?:\d[ -]?){8,}\b/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export default function ExpenseForm({
  accounts,
  rules,
}: {
  accounts: AccountSummary[];
  rules: CategoryRule[];
}) {
  const [state, formAction, isPending] = useActionState(
    saveTransaction,
    initialState,
  );

  const [type, setType] = useState<"expense" | "income">("expense");
  const [accountId, setAccountId] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("");
  const [categoryEditedManually, setCategoryEditedManually] = useState(false);

  const normalizedDescription = normalizeDescription(description);
  const matchedRule =
    type === "expense" && normalizedDescription
      ? rules.find(
          (rule) => rule.pattern.toLowerCase() === normalizedDescription,
        ) ?? null
      : null;

  useEffect(() => {
    setDate((current) => current || getLocalIsoDate());
  }, []);

  useEffect(() => {
    if (!accountId && accounts.length > 0) {
      setAccountId(String(accounts[0].id));
    }
  }, [accounts, accountId]);

  useEffect(() => {
    if (state.savedId > 0) {
      setAmount("");
      setDescription("");
      setCategory("");
      setCategoryEditedManually(false);
    }
  }, [state.savedId]);

  function handleDescriptionChange(nextDescription: string) {
    setDescription(nextDescription);
    if (type !== "expense" || categoryEditedManually) {
      return;
    }

    const pattern = normalizeDescription(nextDescription);
    const match = pattern
      ? rules.find((rule) => rule.pattern.toLowerCase() === pattern)
      : undefined;
    setCategory(match ? match.categoryName : "");
  }

  return (
    <form className="expense-form" action={formAction} noValidate>
      <label className="field">
        <span>Type</span>
        <select
          name="type"
          value={type}
          onChange={(e) => setType(e.target.value as "expense" | "income")}
        >
          <option value="expense">Expense (money out)</option>
          <option value="income">Income (money in)</option>
        </select>
      </label>

      <label className="field">
        <span>Account</span>
        <select
          name="accountId"
          value={accountId}
          onChange={(e) => setAccountId(e.target.value)}
          disabled={accounts.length === 0}
        >
          {accounts.length === 0 ? (
            <option value="">Add an account above first</option>
          ) : (
            accounts.map((acc) => (
              <option key={acc.id} value={acc.id}>
                {acc.name} ({acc.kind})
              </option>
            ))
          )}
        </select>
      </label>

      <label className="field">
        <span>Amount (Rs.)</span>
        <input
          name="amount"
          type="text"
          inputMode="decimal"
          placeholder="1,250.50"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />
      </label>

      <label className="field">
        <span>Date</span>
        <input
          name="date"
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
      </label>

      <label className="field">
        <span>Description</span>
        <input
          name="description"
          type="text"
          placeholder={
            type === "income"
              ? "Salary, interest, refund..."
              : "Lunch, groceries, metro..."
          }
          value={description}
          onChange={(e) => handleDescriptionChange(e.target.value)}
        />
      </label>

      <label className="field">
        <span>
          {type === "income" ? "Source / Note (optional)" : "Category"}
        </span>
        <input
          name="category"
          type="text"
          placeholder={type === "income" ? "Optional" : "Any name you choose"}
          value={category}
          onChange={(e) => {
            setCategoryEditedManually(true);
            setCategory(e.target.value);
          }}
        />
        {matchedRule && (
          <span className="meta">
            Matched rule: <strong>{matchedRule.categoryName}</strong> (edit to
            change the rule)
          </span>
        )}
      </label>

      {state.error && (
        <p className="error-text" role="alert">
          {state.error}
        </p>
      )}

      <button type="submit" disabled={isPending || accounts.length === 0}>
        {isPending
          ? "Saving..."
          : type === "income"
            ? "Add income"
            : "Add expense"}
      </button>
    </form>
  );
}