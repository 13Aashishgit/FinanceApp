"use client";

import { useActionState, useEffect, useState } from "react";
import type { AccountSummary } from "@/lib/ledger";
import { saveTransfer, type FormActionState } from "./actions";

const initialState: FormActionState = { error: null, savedId: 0 };

function getLocalIsoDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export default function TransferForm({
  accounts,
}: {
  accounts: AccountSummary[];
}) {
  const [state, formAction, isPending] = useActionState(
    saveTransfer,
    initialState,
  );

  const [fromAccountId, setFromAccountId] = useState("");
  const [toAccountId, setToAccountId] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState("");
  const [description, setDescription] = useState("");

  useEffect(() => {
    setDate((current) => current || getLocalIsoDate());
  }, []);

  useEffect(() => {
    if (!fromAccountId && accounts.length > 0) {
      setFromAccountId(String(accounts[0].id));
    }
    if (!toAccountId && accounts.length > 1) {
      setToAccountId(String(accounts[1].id));
    }
  }, [accounts, fromAccountId, toAccountId]);

  useEffect(() => {
    if (state.savedId > 0) {
      setAmount("");
      setDescription("");
    }
  }, [state.savedId]);

  return (
    <form className="expense-form" action={formAction} noValidate>
      <label className="field">
        <span>From account</span>
        <select
          name="fromAccountId"
          value={fromAccountId}
          onChange={(e) => setFromAccountId(e.target.value)}
        >
          {accounts.map((acc) => (
            <option key={acc.id} value={acc.id}>
              {acc.name} ({acc.kind})
            </option>
          ))}
        </select>
      </label>

      <label className="field">
        <span>To account</span>
        <select
          name="toAccountId"
          value={toAccountId}
          onChange={(e) => setToAccountId(e.target.value)}
        >
          {accounts.map((acc) => (
            <option key={acc.id} value={acc.id}>
              {acc.name} ({acc.kind})
            </option>
          ))}
        </select>
      </label>

      <label className="field">
        <span>Amount (Rs.)</span>
        <input
          name="amount"
          type="text"
          inputMode="decimal"
          placeholder="500.00"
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
        <span>Note</span>
        <input
          name="description"
          type="text"
          placeholder="Card bill payment, ATM withdrawal..."
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
      </label>

      {state.error && (
        <p className="error-text" role="alert">
          {state.error}
        </p>
      )}

      <button type="submit" disabled={isPending}>
        {isPending ? "Saving..." : "Record transfer"}
      </button>
    </form>
  );
}