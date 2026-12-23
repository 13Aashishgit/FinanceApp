# Personal Finance App — handoff

Read this file before changing the app. It is the one page that says what we are building, which files exist, how a money line moves, and which rules stay fixed. The diagrams live in the design folders named at the bottom. This file is the working map.

The owner is building an end-to-end app for the first time. They know how to write functions. Explain the next step in order. Do not jump ahead and generate the whole app.

## What we are building

A personal finance app for one person, on their phone and laptop. Same Next.js app in both places.

They add what happened by speaking, typing, uploading a bank or card statement, or later a photo of a bill. The app files each line into a category they named, saves the amount exactly, and every screen reads that same ledger.

Screens to reach: spending and charts, goals, investments, EMI, and net worth.

It stays on their machine. A raw statement is not sent to a cloud model.

## Stack

- Next.js 16.5.3, React 19.3.1, TypeScript
- Run with `npm run dev`, then open http://localhost:3000
- SQLite, on this machine, via Node's built-in `node:sqlite` (`DatabaseSync`) stored in `data/finance.sqlite` (gitignored). `lib/ledger.ts` converts returned rows into plain objects (`Object.prototype`) so Server Components can pass them to Client Components.
- Local model later: Ollama with Qwen3.5 4B. It only picks a category. Llama 3.2 3B is the smaller text-only fallback.
- This Next.js version can differ from older training data. Before using a Next API, read `node_modules/next/dist/docs/` and the Next.js block in `AGENTS.md`.

## Words used in this project

| Word | Meaning |
| --- | --- |
| Raw file | An uploaded statement or a photo, still untrusted. Original bytes stay stored so a bad import can be removed. |
| Clean line | Date, description, amount, and direction after card numbers and account numbers are removed. |
| Base file | `lib/money.ts`. Money math lives here. Screens call these functions. They do not redo the math. |
| Base data | The ledger. Posted transactions in SQLite. Every total is a sum of these rows. |
| Screen | A file in `app/`. It collects input and shows sums. It does not decide category rules or parse a PDF by itself. |

## Files that exist now

```
Personal Finance App/
  PROJECT.md                 this handoff
  README.md                  how to start the dev server, and links to the designs
  AGENTS.md                  Next.js notes for agents, plus a pointer here
  package.json               next, react, react-dom, scripts
  next.config.ts
  tsconfig.json
  app/layout.tsx             wraps every page and renders top navigation (/ and /import)
  app/page.tsx               Server Component; reads accounts, ledger rows, and rules; renders balances, category totals, transactions, and rules
  app/account-form.tsx       Client Component; adds bank, card, or cash accounts
  app/expense-form.tsx       Client Component; records expenses or income and previews matching category rules
  app/transfer-form.tsx      Client Component; records transfers between two accounts
  app/category-fix.tsx       Client Component; inline category correction that updates the transaction and rule
  app/import/page.tsx        Server Component; CSV statement upload screen and past imports review
  app/import/import-form.tsx Client Component; selects account and uploads a CSV file
  app/actions.ts             Server Actions; accounts, transactions, transfers, rule corrections, and CSV imports
  app/globals.css
  lib/money.ts               base file for money math
  lib/ledger.ts              SQLite connection, accounts, transactions, transfers, rules, and statement imports
  lib/categories.ts          category rule normalization, matching, and correction learning
  lib/statements.ts          CSV parser, digit redaction, reconciliation check, and raw file import
  samples/mock-expenses.json           fake expense rows for testing without real data
  samples/mock-statement-valid.csv     fake balanced CSV statement for Step 7 testing
  samples/mock-statement-mismatch.csv  fake mismatched CSV statement to test the unposted gate
  HLD - Personal Finance App/HLD - Personal Finance App.md
  LLD - Personal Finance App/LLD - Personal Finance App.md
```

Generated, do not edit by hand: `node_modules/`, `.next/`, `next-env.d.ts`.

Accounts (`accounts` table), transactions (`transactions` table), category rules (`rules` table), and CSV statement imports (`imports`, `statement_lines`, raw files in `data/raw/`) all work end to end across `/` and `/import`. Balanced CSV statements post atomically to the ledger with learned rules applied; mismatched CSV statements stay in `waiting` without altering balances; deleting an import removes its ledger rows and raw file.

## How the files connect today

```
app/account-form.tsx    ─┐
app/expense-form.tsx    ─┼→  app/actions.ts  →  lib/categories.ts & lib/statements.ts  →  lib/ledger.ts  →  data/finance.sqlite (+ data/raw/)
app/transfer-form.tsx   ─┤                                                                                           ↓
app/category-fix.tsx    ─┤                                                                                           │
app/import/import-form  ─┘                                                                                           │
app/page.tsx & app/import/page.tsx (Server Components)  ←───────────────────────  lib/ledger.ts  ←───────────────────┘
        ↓
lib/money.ts (paiseToRupees)  →  balances, category totals, transactions, rules, and statement imports on screen
```

`app/layout.tsx` wraps `app/page.tsx`. `@/` means the project root (`tsconfig.json` paths).

## How a line will move once saving exists

This path is the design. Steps 1–8 are working today (`app/page.tsx`, `app/import/page.tsx`, `lib/money.ts`, `lib/ledger.ts`, `lib/categories.ts`, `lib/statements.ts`, `data/finance.sqlite`, and `data/raw/`). Add the later files when Steps 9–11 are reached.

```
Voice, typed line, statement file, or photo
        ↓
Raw file kept on disk (data/raw/) for a statement or photo
        ↓
Read rows on this machine. Remove card and account numbers.
        ↓
lib/money.ts turns the amount into paise
        ↓
Category rules. Local model only if no rule matches.
        ↓
Voice or typing: person confirms the amount.
Statement or photo: opening, money in, money out, and closing must match.
        ↓
Base data: one SQLite ledger (data/finance.sqlite)
        ↓
Screens sum that ledger
```

Planned files, not created yet:

| Future file | Job |
| --- | --- |
| `lib/money.ts` | Already has `rupeesToPaise` and `paiseToRupees`; add any other exact money helper here later |
| `lib/ledger.ts` | Already has `accounts`, `transactions`, `rules`, `imports`, and `statement_lines`; expand later for goals, EMIs, and valuations |
| `lib/statements.ts` | Done for Step 7: saves raw CSV to `data/raw/`, strips digits, reconciles 4 totals, posts or holds |
| `lib/categories.ts` | Done for Step 8: strips sensitive digits, matches rules, and saves corrections as rules |
| `data/raw/` | Created on demand (gitignored) to hold original uploaded statement files |
| `data/finance.sqlite` | Created locally on disk (gitignored); stores the ledger |
| `app/page.tsx` | Done for Steps 4–6 & 8: renders account balances, expense-only category totals, transactions with inline category fixes, and learned rules |

`app/page.tsx` may call `lib/ledger.ts`. `lib/ledger.ts` may call `lib/money.ts`. A screen does not write SQL of its own, and a parser does not invent a total.

## Rules

1. Store money as whole paise. `1,250.50` is `125050`. Indian commas are allowed. Two decimal places are the normal case. Sum paise, then format for display.
2. The model never adds, and a screen never trusts a total written by the model. The model returns one of the person's category names.
3. Categories are created by the person. Do not ship a fixed list, and do not add a Miscellaneous bucket for something they already named.
4. A correction becomes a rule. The next line with that description uses the rule and does not call the model.
5. A statement or photo updates the ledger only when its own opening balance, money in, money out, and closing balance agree with the parsed rows. Otherwise those rows stay unposted.
6. Voice and typed lines show the amount and wait for a yes before they are posted. The first voice version is tap the mic, then talk. Audio stays on the device.
7. Card numbers and full account numbers are removed on this machine before a rule or a model sees the text. Do not paste a real statement into a cloud chat. A sample used for parsing must already have those digits removed.
8. A card purchase is one expense. The later bank payment of that card is a transfer between the person's own accounts. Spending is unchanged.
9. A move between the person's own accounts is a transfer. Net worth is unchanged.
10. An EMI payment splits into interest and principal. Interest is spending. Principal reduces what is owed.
11. Naming cash for a goal does not reduce net worth. The goal screen shows that cash against the target.
12. An investment buy moves cash into a holding at cost. Net worth changes later, when a valuation is recorded.
13. Refunds reduce the category they came from.
14. Deleting an import removes the ledger rows that came from that raw file.
15. Charts and totals are sums of the ledger at read time. Do not store a second copy of a total.
16. Build the next step only. The order is below.
17. After every change, update the markdown in the same pass. `PROJECT.md` records what now exists, what the next step is, and any new rule. `HLD - Personal Finance App/HLD - Personal Finance App.md` changes when the product behavior changes. `LLD - Personal Finance App/LLD - Personal Finance App.md` changes when parts, records, or the calculation path change. `README.md` changes when the run command or the folder map changes. Leave a design file untouched when the change does not affect it.

## Next step

The screen and the save grow one slice at a time. A full UI and a full backend both wait.

Steps 1–8 are working: accounts (`bank`, `card`, `cash`), expenses, income, paired transfers, category rules from corrections, and CSV statement import with 4-total reconciliation all persist in SQLite.

The next code is **Step 9 (Local model for unknown descriptions)**: connect local Ollama (`Qwen3.5 4B`, with `Llama 3.2 3B` text-only fallback) so only descriptions that match no existing rule are classified into one of the person's existing categories—never inventing numbers or categories.

## Build order

1. Done. The Next.js skeleton runs, and `lib/money.ts` converts rupees to paise.
2. Done. `lib/money.ts` converts paise back to a formatted rupee string (`paiseToRupees`), and `app/page.tsx` shows the round-trip.
3. Done. `app/page.tsx` has an in-memory expense form (amount, date, description, category) and displays entered rows plus total using `lib/money.ts`.
4. Done. `lib/ledger.ts` and `data/finance.sqlite` save expenses via `app/actions.ts`.
5. Done. `app/page.tsx` loads saved rows on request and shows the list plus category totals.
6. Done. Accounts (`bank`, `card`, `cash`), income, and paired transfers save in SQLite and compute balances without double-counting spending.
7. Done. CSV statement import (`/import`, `data/raw/`, `lib/statements.ts`, 4-total reconciliation, delete import).
8. Done. Category rules from corrections (`rules` table, `lib/categories.ts`, auto-fill + inline fix).
9. Next. Local model for a description that has no rule.
10. Voice: tap, speak, confirm, save through the same ledger.
11. Goals, EMI, investments, and net worth, each as a sum over that ledger.

Step 5 is the first complete loop: type, save, refresh, the row is still there.

## Designs

| Document | Role |
| --- | --- |
| `HLD - Personal Finance App/HLD - Personal Finance App.md` | What the app is, in plain language, with the high-level flow. |
| `LLD - Personal Finance App/LLD - Personal Finance App.md` | Parts, records, and how a rupee becomes a chart. This LLD belongs to that HLD. |

If this file and a design disagree on a rule above, ask before changing the rule. The designs are the longer pictures. This file is the one to follow while writing code.
