import { connection } from "next/server";
import {
  listAccounts,
  listCategoryRules,
  listTransactions,
} from "@/lib/ledger";
import { paiseToRupees } from "@/lib/money";
import AccountForm from "./account-form";
import { removeCategoryRule } from "./actions";
import CategoryFix from "./category-fix";
import ExpenseForm from "./expense-form";
import TransferForm from "./transfer-form";

export default async function HomePage() {
  await connection();

  const accounts = listAccounts();
  const transactions = listTransactions();
  const rules = listCategoryRules();

  const expensesOnly = transactions.filter((item) => item.type === "expense");
  const totalSpendingPaise = expensesOnly.reduce(
    (sum, item) => sum + item.amountPaise,
    0,
  );

  const categoryTotals = new Map<string, number>();
  for (const item of expensesOnly) {
    const label = item.category || "Needs category";
    categoryTotals.set(
      label,
      (categoryTotals.get(label) ?? 0) + item.amountPaise,
    );
  }

  return (
    <main>
      <h1>Personal Finance</h1>
      <p>Accounts, expenses, income, and transfers saved in SQLite.</p>

      <section className="expense-list" aria-label="Accounts">
        <div className="list-header">
          <h2>Accounts</h2>
          <span>{accounts.length} total</span>
        </div>

        {accounts.length === 0 ? (
          <p className="muted">No accounts yet. Add your bank, card, or cash below.</p>
        ) : (
          <ul>
            {accounts.map((acc) => (
              <li key={acc.id} className="expense-row">
                <div>
                  <strong>{acc.name}</strong>
                  <div className="meta">{acc.kind}</div>
                </div>
                <span className="amount">
                  {paiseToRupees(acc.balancePaise)}
                </span>
              </li>
            ))}
          </ul>
        )}

        <AccountForm />
      </section>

      <section className="expense-list" aria-label="Add transaction">
        <div className="list-header">
          <h2>Add expense or income</h2>
        </div>
        <ExpenseForm accounts={accounts} rules={rules} />
      </section>

      {accounts.length >= 2 && (
        <section className="expense-list" aria-label="Transfer between accounts">
          <div className="list-header">
            <h2>Transfer between accounts</h2>
          </div>
          <TransferForm accounts={accounts} />
        </section>
      )}

      <section className="expense-list" aria-label="Category totals">
        <div className="list-header">
          <h2>Spending by category</h2>
          <span>Total: {paiseToRupees(totalSpendingPaise)}</span>
        </div>

        {categoryTotals.size === 0 ? (
          <p className="muted">No expenses yet.</p>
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

      <section className="expense-list" aria-label="Ledger">
        <div className="list-header">
          <h2>Transactions</h2>
          <span>{transactions.length} rows</span>
        </div>

        {transactions.length === 0 ? (
          <p className="muted">No transactions saved yet.</p>
        ) : (
          <ul>
            {transactions.map((item) => {
              const signedPaise =
                item.direction === "in" ? item.amountPaise : -item.amountPaise;

              return (
                <li key={item.id} className="expense-row">
                  <div>
                    <strong>{item.description}</strong>
                    <div className="meta">
                      {item.date} · {item.type}
                      {item.category
                        ? ` · ${item.category}`
                        : item.type === "expense"
                          ? " · Needs category"
                          : ""}{" "}
                      · {item.accountName ?? "Unassigned"}
                    </div>
                    {item.type === "expense" && (
                      <CategoryFix
                        transactionId={item.id}
                        currentCategory={item.category}
                      />
                    )}
                  </div>
                  <span className="amount">{paiseToRupees(signedPaise)}</span>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="expense-list" aria-label="Category rules">
        <div className="list-header">
          <h2>Category rules</h2>
          <span>{rules.length} learned</span>
        </div>

        {rules.length === 0 ? (
          <p className="muted">
            No rules yet. Adding or changing an expense category saves a rule.
          </p>
        ) : (
          <ul>
            {rules.map((rule) => (
              <li key={rule.id} className="expense-row">
                <div>
                  <strong>{rule.pattern}</strong>
                  <div className="meta">→ {rule.categoryName}</div>
                </div>
                <form action={removeCategoryRule}>
                  <input type="hidden" name="ruleId" value={rule.id} />
                  <button type="submit" className="link-button">
                    Remove
                  </button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}