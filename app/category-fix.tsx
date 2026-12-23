"use client";

import { useActionState, useEffect, useState } from "react";
import { fixTransactionCategory, type FormActionState } from "./actions";

const initialState: FormActionState = { error: null, savedId: 0 };

export default function CategoryFix({
  transactionId,
  currentCategory,
}: {
  transactionId: number;
  currentCategory: string;
}) {
  const [editing, setEditing] = useState(false);
  const [category, setCategory] = useState(currentCategory);
  const [state, formAction, isPending] = useActionState(
    fixTransactionCategory,
    initialState,
  );

  useEffect(() => {
    setCategory(currentCategory);
  }, [currentCategory]);

  useEffect(() => {
    if (state.savedId > 0) {
      setEditing(false);
    }
  }, [state.savedId]);

  if (!editing) {
    return (
      <button
        type="button"
        className="link-button"
        onClick={() => {
          setCategory(currentCategory);
          setEditing(true);
        }}
      >
        Change category
      </button>
    );
  }

  return (
    <form className="inline-fix" action={formAction} noValidate>
      <input type="hidden" name="transactionId" value={transactionId} />
      <input
        name="category"
        type="text"
        aria-label="New category name"
        value={category}
        onChange={(e) => setCategory(e.target.value)}
      />
      <button type="submit" className="small-button" disabled={isPending}>
        {isPending ? "Saving..." : "Save rule"}
      </button>
      <button
        type="button"
        className="link-button"
        onClick={() => setEditing(false)}
      >
        Cancel
      </button>
      {state.error && (
        <span className="error-text" role="alert">
          {state.error}
        </span>
      )}
    </form>
  );
}
