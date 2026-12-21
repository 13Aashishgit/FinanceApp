import { connection } from "next/server";
import { listExpenses } from "@/lib/ledger";
import { paiseToRupees } from "@/lib/money";
import ExpenseForm from "./expense-form";

export default async function HomePage() {
  // Tell Next.js to read SQLite fresh on every page load (not cache at build time).
  await connection();

  const expenses = listExpenses();
  const totalPaise = expenses.reduce((sum, item) => sum + item.amountPaise, 0);

  const categoryTotals = new Map<string, number>();
  for (const item of expenses) {
    categoryTotals.set(
      item.category,
      (categoryTotals.get(item.category) ?? 0) + item.amountPaise,
    );
  }

  return (
    <main>
      <h1>Personal Finance</h1>
      <p>Expenses are saved in SQLite on this machine.</p>

      <ExpenseForm />

      <section className="expense-list" aria-label="Category totals">
        <div className="list-header">
          <h2>Category totals</h2>
          <span>Total: {paiseToRupees(totalPaise)}</span>
        </div>

        {categoryTotals.size === 0 ? (
          <p className="muted">No categories yet.</p>
        ) : (
          <ul>
            {Array.from(categoryTotals.entries()).map(([category, paise]) => (
              <li key={category} className="expense-row">
                <strong>{category}</strong>
                <span className="amount">{paiseToRupees(paise)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="expense-list" aria-label="Saved expenses">
        <div className="list-header">
          <h2>Saved expenses</h2>
          <span>{expenses.length} items</span>
        </div>

        {expenses.length === 0 ? (
          <p className="muted">No expenses saved yet.</p>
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