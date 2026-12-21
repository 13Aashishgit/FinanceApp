"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { paiseToRupees, rupeesToPaise } from "@/lib/money";

interface ExpenseDraft {
  id: number;
  date: string;
  description: string;
  category: string;
  amountPaise: number;
}

function getLocalIsoDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export default function HomePage() {
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [expenses, setExpenses] = useState<ExpenseDraft[]>([]);
  const nextId = useRef(1);

  useEffect(() => {
    setDate((current) => current || getLocalIsoDate());
  }, []);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const trimmedDescription = description.trim();
    const trimmedCategory = category.trim();

    if (!date) {
      setError("Choose a date.");
      return;
    }
    if (!trimmedDescription) {
      setError("Enter a description.");
      return;
    }
    if (!trimmedCategory) {
      setError("Enter a category name.");
      return;
    }

    let amountPaise: number;
    try {
      amountPaise = rupeesToPaise(amount);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Enter a valid amount.");
      return;
    }

    if (amountPaise <= 0) {
      setError("Amount must be greater than zero.");
      return;
    }

    const nextExpense: ExpenseDraft = {
      id: nextId.current++,
      date,
      description: trimmedDescription,
      category: trimmedCategory,
      amountPaise,
    };

    setExpenses((prev) => [nextExpense, ...prev]);
    setAmount("");
    setDescription("");
    setCategory("");
  }

  const totalPaise = expenses.reduce((sum, item) => sum + item.amountPaise, 0);

  return (
    <main>
      <h1>Personal Finance</h1>
      <p>Add an expense (stored in memory only until SQLite is added).</p>

      <form className="expense-form" onSubmit={handleSubmit} noValidate>
        <label className="field">
          <span>Amount (Rs.)</span>
          <input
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
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </label>

        <label className="field">
          <span>Description</span>
          <input
            type="text"
            placeholder="Lunch, groceries, metro..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </label>

        <label className="field">
          <span>Category</span>
          <input
            type="text"
            placeholder="Any name you choose"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          />
        </label>

        {error && (
          <p className="error-text" role="alert">
            {error}
          </p>
        )}

        <button type="submit">Add expense</button>
      </form>

      <section className="expense-list" aria-label="Entered expenses">
        <div className="list-header">
          <h2>In-memory expenses</h2>
          <span>Total: {paiseToRupees(totalPaise)}</span>
        </div>

        {expenses.length === 0 ? (
          <p className="muted">No expenses added yet.</p>
        ) : (
          <ul>
            {expenses.map((item) => (
              <li key={item.id} className="expense-row">
                <div>
                  <strong>{item.description}</strong>
                  <div className="meta">
                    {item.date} · {item.category} ·{" "}
                    <code>{item.amountPaise} paise</code>
                  </div>
                </div>
                <span className="amount">{paiseToRupees(item.amountPaise)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
