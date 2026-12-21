"use client";

import { useActionState, useEffect, useState } from "react";
import { saveExpense, type ExpenseFormState } from "./actions";

const initialState: ExpenseFormState = {
  error: null,
  savedId: 0,
};

function getLocalIsoDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export default function ExpenseForm() {
  const [state, formAction, isPending] = useActionState(
    saveExpense,
    initialState,
  );

  const [amount, setAmount] = useState("");
  const [date, setDate] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("");

  useEffect(() => {
    setDate((current) => current || getLocalIsoDate());
  }, []);

  // Clear the inputs only after a save succeeds (state.savedId changes).
  useEffect(() => {
    if (state.savedId > 0) {
      setAmount("");
      setDescription("");
      setCategory("");
    }
  }, [state.savedId]);

  return (
    <form className="expense-form" action={formAction} noValidate>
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
          placeholder="Lunch, groceries, metro..."
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
      </label>

      <label className="field">
        <span>Category</span>
        <input
          name="category"
          type="text"
          placeholder="Any name you choose"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
        />
      </label>

      {state.error && (
        <p className="error-text" role="alert">
          {state.error}
        </p>
      )}

      <button type="submit" disabled={isPending}>
        {isPending ? "Saving..." : "Add expense"}
      </button>
    </form>
  );
}