# LLD - Personal Finance App

This document is the **LLD** (low-level design).

| | |
| --- | --- |
| LLD name | LLD - Personal Finance App |
| HLD it belongs to | HLD - Personal Finance App |
| What it adds | The parts, the saved records, and how a rupee becomes a chart for that HLD |

The HLD says what the app is. This LLD says how that same app is put together. The statement, the voice, and the totals stay on your machine.

## 1. Parts and where they run

```mermaid
flowchart TD
  subgraph client ["Phone or laptop screen"]
    screens["Next.js screens"]
    mic["Mic button"]
    upload["Statement file or photo"]
    typed["Typed line"]
  end

  subgraph machine ["Next.js server on your machine"]
    speech["On-device speech to text"]
    slots["Read the sentence into fields"]
    extract["Read the file into rows"]
    redact["Remove card and account numbers"]
    paise["Turn the amount into paise"]
    rules["Category rules"]
    model["Ollama, Qwen3.5 4B"]
    confirm["Show the amount and wait"]
    recon["Compare with the statement"]
    hold["Leave the import unposted"]
    post["Write the ledger"]
    read["Sum the ledger for each screen"]
  end

  db[("SQLite on your machine")]

  screens --> mic --> speech --> slots --> paise
  screens --> typed --> slots
  screens --> upload --> extract --> redact --> paise
  paise --> rules
  rules -->|description already learned| route{"Source"}
  rules -->|new description| model --> route
  route -->|voice or typing| confirm --> post
  route -->|statement or photo| recon
  recon -->|opening, in, out, and closing agree| post
  recon -->|they differ| hold
  post --> db
  db --> read --> screens
```

**Next.js screens.** The pages you see: add a line, review an import, spending, goals, investments, EMI, and net worth.

**Mic button.** You tap once and speak. The first version listens for that moment, then stops.

**On-device speech to text.** The phone writes the sentence locally. The audio is not sent to a cloud assistant.

**Typed line.** The same fields, from the keyboard.

**Statement file or photo.** A bank file, a card file, or a picture of a bill.

**Read the file into rows.** CSV is read directly. A PDF is turned into text on your machine. A photo is read on your machine. Dates are taken as the statement printed them, including day-month-year.

**Remove card and account numbers.** Those digits are dropped before a rule or the model sees the row.

**Read the sentence into fields.** From “Spent 450 on lunch from the card” the app fills date, description, amount, money in or out, and account. It can also hear a goal, an EMI, or an investment.

**Turn the amount into paise.** `1250.50` is stored as `125050` paise, a whole number. Indian grouping such as `1,25,000.50` is accepted. A third decimal is kept for that line. Addition uses these whole numbers, so paise do not drift.

**Category rules.** A description you have already filed goes to the group you chose. A correction writes a new rule.

**Ollama, Qwen3.5 4B.** A free local model. It runs only for a new description, and it returns one of your category names. It does not return a total. Llama 3.2 3B is the smaller fallback when the laptop is short on memory. That fallback reads text, so photos wait until the text path is solid.

**Show the amount and wait.** A spoken or typed line is saved after you accept the amount on screen.

**Compare with the statement.** The app adds every parsed row and checks it against the printed opening balance, money in, money out, and closing balance.

**Leave the import unposted.** A mismatch stays in a waiting pile. Spending and net worth do not change.

**Write the ledger.** Matching rows are saved together. If the save fails, none of that batch is kept.

**SQLite on your machine.** The database file lives with the app. Charts read it. They do not keep a separate copy of the totals.

**Sum the ledger for each screen.** Each page runs its own sum over the saved rows.

## 2. Records

```mermaid
erDiagram
  ACCOUNT ||--o{ TRANSACTION : holds
  CATEGORY ||--o{ TRANSACTION : labels
  CATEGORY ||--o{ RULE : remembers
  IMPORT ||--|{ STATEMENT_LINE : contains
  STATEMENT_LINE ||--o| TRANSACTION : posts
  TRANSACTION }o--o| GOAL : assigns
  EMI ||--o{ TRANSACTION : splits
  ACCOUNT ||--o{ EMI : pays_from
  ACCOUNT ||--o{ VALUATION : priced_as
  TRANSACTION }o--o| TRANSFER_PAIR : links

  ACCOUNT {
    string name
    string kind
  }
  TRANSACTION {
    date posted_on
    int amount_paise
    string type
    string direction
  }
  CATEGORY {
    string name
  }
  RULE {
    string pattern
    string category_name
  }
  IMPORT {
    string source_file
    string status
    int opening_paise
    int total_in_paise
    int total_out_paise
    int closing_paise
  }
  STATEMENT_LINE {
    date posted_on
    string description
    int amount_paise
    string status
  }
  GOAL {
    string name
    int target_paise
    date target_on
  }
  EMI {
    string name
    int installment_paise
    int principal_left_paise
  }
  VALUATION {
    date valued_on
    int value_paise
  }
  TRANSFER_PAIR {
    string pair_id
  }
```

**Account.** One bank, one card, cash, or an investment holding. `kind` says which. The balance is the sum of its transactions.

**Category.** A group you create.

**Rule.** A remembered description. Next time that wording appears, the category is already chosen.

**Import.** One uploaded file or photo. It stores the opening and closing balances you are checking against, and a status: waiting, posted, or rejected. Deleting an import removes the rows that came from that file.

**Statement line.** One parsed row before it is trusted. It stays here until the totals agree.

**Transaction.** One posted money movement. `amount_paise` is exact. `direction` is in or out. `type` is expense, income, transfer, EMI interest, EMI principal, goal allocation, or investment movement.

**Goal.** A target amount and a date. Progress is the sum of transactions assigned to it.

**EMI.** The installment, what is still owed, and which account pays it. Each payment becomes two transactions: interest, and principal that reduces what is owed.

**Valuation.** The value of an investment on a date. Net worth uses the latest valuation. The purchase itself is a transaction.

**Transfer pair.** The two legs of one move between your own accounts. They share an id so the move is counted once.

## 3. How a line is posted

```mermaid
flowchart TD
  row["A trusted amount in paise"]
  type{"Line type"}
  expense["Expense on one account"]
  income["Income on one account"]
  transfer["Out of one account and into another"]
  emiSplit["Interest as spending, principal off the loan"]
  goalMove["Cash set aside, still yours"]
  investMove["Cash out, holding in, at cost"]
  value["A later valuation of that holding"]
  ledger["Posted ledger rows"]
  spendSum["Spending sum by category and date"]
  goalSum["Goal sum against the target"]
  emiSum["EMI paid and principal left"]
  worthSum["Assets minus what you owe"]

  row --> type
  type --> expense --> ledger
  type --> income --> ledger
  type --> transfer --> ledger
  type --> emiSplit --> ledger
  type --> goalMove --> ledger
  type --> investMove --> ledger
  investMove --> value --> worthSum
  ledger --> spendSum
  ledger --> goalSum
  ledger --> emiSum
  ledger --> worthSum
```

**Expense.** Money out for something you bought. It counts in that category. A card purchase increases what the card owes. The later bank payment of that card bill is a transfer, so the purchase is counted once.

**Income.** Money in, such as salary. It raises that account.

**Transfer.** Money moved from your savings to your card: savings down, card debt down, spending unchanged, net worth unchanged.

**EMI split.** The installment leaves your bank in full. Interest is spending. Principal reduces the loan. Net worth rises by the principal part, because you owe less.

**Goal.** The amount is still your cash. The goal screen shows it against the target. Net worth stays the same when you only give that cash a goal name.

**Investment.** Buying is cash down and the holding up, at the price you paid. Net worth is unchanged at that moment. A later valuation updates what the holding is worth, and net worth moves by the change in value.

**Spending sum.** Expenses in the dates you pick, grouped by category. Refunds reduce the category they came from.

**Goal sum.** Amounts assigned to the goal, compared with the target and the date.

**EMI sum.** Installments already paid, interest paid, and principal still left.

**Assets minus what you owe.** Cash, bank balances, and the latest investment values, minus card dues and remaining loan principal. That figure is net worth. Each screen recomputes its sum from the ledger when you open the page.
