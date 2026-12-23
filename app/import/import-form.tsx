"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import type { AccountSummary } from "@/lib/ledger";
import { uploadCsvStatement, type ImportActionState } from "../actions";

const initialState: ImportActionState = {
  error: null,
  message: null,
  status: null,
  savedId: 0,
};

export default function ImportForm({
  accounts,
}: {
  accounts: AccountSummary[];
}) {
  const [state, formAction, isPending] = useActionState(
    uploadCsvStatement,
    initialState,
  );
  const [accountId, setAccountId] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!accountId && accounts.length > 0) {
      setAccountId(String(accounts[0].id));
    }
  }, [accounts, accountId]);

  useEffect(() => {
    if (state.savedId > 0 && fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }, [state.savedId]);

  return (
    <form className="expense-form" action={formAction} noValidate>
      <label className="field">
        <span>Account for this statement</span>
        <select
          name="accountId"
          value={accountId}
          onChange={(e) => setAccountId(e.target.value)}
          disabled={accounts.length === 0}
        >
          {accounts.length === 0 ? (
            <option value="">Add an account on the Ledger page first</option>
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
        <span>CSV statement file</span>
        <input
          ref={fileInputRef}
          name="file"
          type="file"
          accept=".csv,text/csv"
          disabled={accounts.length === 0}
        />
      </label>

      {state.error && (
        <p className="error-text" role="alert">
          {state.error}
        </p>
      )}

      {state.message && (
        <p
          className={
            state.status === "waiting" ? "warning-text" : "success-text"
          }
          role="status"
        >
          {state.message}
        </p>
      )}

      <button type="submit" disabled={isPending || accounts.length === 0}>
        {isPending ? "Checking statement..." : "Upload and check CSV"}
      </button>
    </form>
  );
}
