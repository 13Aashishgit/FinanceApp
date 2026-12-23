import { connection } from "next/server";
import { listAccounts, listImports } from "@/lib/ledger";
import { paiseToRupees } from "@/lib/money";
import { deleteStatementImportAction } from "../actions";
import ImportForm from "./import-form";

export default async function ImportPage() {
  await connection();

  const accounts = listAccounts();
  const imports = listImports();

  return (
    <main>
      <h1>Import CSV Statement</h1>
      <p>
        Original bytes stay in <code>data/raw/</code>. Rows post to the ledger
        only when opening, money in, money out, and closing totals agree.
      </p>

      <ImportForm accounts={accounts} />

      <section className="expense-list" aria-label="Uploaded statements">
        <div className="list-header">
          <h2>Statement imports</h2>
          <span>{imports.length} uploads</span>
        </div>

        {imports.length === 0 ? (
          <p className="muted">No CSV statements uploaded yet.</p>
        ) : (
          <ul>
            {imports.map((imp) => (
              <li key={imp.id} className="expense-row">
                <div>
                  <strong>{imp.sourceFile}</strong>{" "}
                  <span
                    className={
                      imp.status === "posted"
                        ? "status-pill status-posted"
                        : "status-pill status-waiting"
                    }
                  >
                    {imp.status}
                  </span>
                  <div className="meta">
                    {imp.accountName ?? "Unknown account"} · {imp.lineCount}{" "}
                    lines
                  </div>
                  <div className="meta">
                    Open {paiseToRupees(imp.openingPaise)} · In{" "}
                    {paiseToRupees(imp.totalInPaise)} · Out{" "}
                    {paiseToRupees(imp.totalOutPaise)} · Close{" "}
                    {paiseToRupees(imp.closingPaise)}
                  </div>
                  {imp.mismatchNote && (
                    <div className="warning-text">{imp.mismatchNote}</div>
                  )}
                </div>

                <form action={deleteStatementImportAction}>
                  <input type="hidden" name="importId" value={imp.id} />
                  <button type="submit" className="link-button">
                    Delete import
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
