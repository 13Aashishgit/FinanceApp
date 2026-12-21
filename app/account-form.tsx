"use client";

import { useActionState, useEffect, useState } from "react";
import { createAccount, type FormActionState } from "./actions";

const initialState: FormActionState = { error: null, savedId: 0 };

export default function AccountForm() {
  const [state, formAction, isPending] = useActionState(
    createAccount,
    initialState,
  );
  const [name, setName] = useState("");
  const [kind, setKind] = useState("bank");

  useEffect(() => {
    if (state.savedId > 0) {
      setName("");
    }
  }, [state.savedId]);

  return (
    <form className="expense-form" action={formAction} noValidate>
      <label className="field">
        <span>Account name</span>
        <input
          name="name"
          type="text"
          placeholder="HDFC Savings, RuPay Card, Cash..."
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </label>

      <label className="field">
        <span>Account type</span>
        <select
          name="kind"
          value={kind}
          onChange={(e) => setKind(e.target.value)}
        >
          <option value="bank">Bank</option>
          <option value="card">Card</option>
          <option value="cash">Cash</option>
        </select>
      </label>

      {state.error && (
        <p className="error-text" role="alert">
          {state.error}
        </p>
      )}

      <button type="submit" disabled={isPending}>
        {isPending ? "Adding..." : "Add account"}
      </button>
    </form>
  );
}