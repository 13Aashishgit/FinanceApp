# HLD - Personal Finance App

This document is the **HLD** (high-level design).

| | |
| --- | --- |
| HLD name | HLD - Personal Finance App |
| Matching LLD | LLD - Personal Finance App |
| What it describes | A personal finance app for one person, on phone and laptop |

## What the app is

You say what happened, or you hand it a bank or card statement. It files each line into a group you named, saves the amount exactly, and every screen reads that same record.

Categories are yours to name. A sample such as a vehicle expense was only an example of how a description gets a group. The app does not ship with a fixed category for that example.

```mermaid
flowchart TD
  you["You, on your phone or laptop"]

  subgraph entry ["What you add"]
    voice["Say a sentence"]
    type["Type a line"]
    statement["Bank or card statement"]
    photo["Photo of a bill"]
  end

  subgraph prep ["On your device"]
    speech["Speech becomes text"]
    hide["Card numbers removed"]
    line["One money line"]
  end

  subgraph sort ["Put it in a group"]
    categories["Categories you named"]
    model["Local model"]
  end

  gate{"Where it came from"}

  subgraph keep ["Keep it exact"]
    confirm["Confirm the amount"]
    check["Match the statement"]
    hold["Wait"]
    ledger["The ledger"]
  end

  subgraph show ["What updates"]
    spending["Spending and charts"]
    goals["Goals"]
    investments["Investments"]
    emi["EMI"]
    networth["Net worth"]
  end

  you --> voice
  you --> type
  you --> statement
  you --> photo
  voice --> speech --> line
  type --> line
  statement --> hide --> line
  photo --> hide
  line --> categories
  categories -->|already known| gate
  categories -->|new description| model
  model --> gate
  gate -->|voice or typing| confirm
  gate -->|statement or photo| check
  confirm --> ledger
  check -->|totals agree| ledger
  check -->|totals differ| hold
  ledger --> spending
  ledger --> goals
  ledger --> investments
  ledger --> emi
  ledger --> networth
```

## What each part does

**You, on your phone or laptop.** One app, two screens. You add a line, or you look at the result.

**Say a sentence.** You tap the mic and talk. “Spent 450 on lunch from the card.” “Salary credited today.” “Paid the home EMI.” “Set 5,000 toward the trip.” You do not fill a form.

**Type a line.** The same facts, typed, when you would rather not speak.

**Bank or card statement.** A file from the bank or the card. Many lines at once, each with the date the bank printed.

**Photo of a bill.** A picture of a statement, read on your device. Same treatment as the file.

**Speech becomes text.** The phone writes down what you said. The audio stays on the phone.

**Card numbers removed.** A statement or a photo is cleaned on your machine before anything else reads it. Account numbers go too. What remains is the money line.

**One money line.** The fields one sentence or one statement row can carry:

- Date
- What it was
- Amount, kept to the paise
- Money in or money out
- Which account: which bank, which card, or cash
- A category, a goal, an EMI, or an investment, when the line is about that

**Categories you named.** The groups are yours. A description the app has already learned goes straight into that group. When you move a line to a different group, it remembers.

**Local model.** Only a description the app has never seen reaches this box. It chooses one of your groups. It does not add the money. It runs on your laptop, at no charge. The first model is Qwen3.5 4B through Ollama. If the laptop is short on memory, Llama 3.2 3B is the smaller text-only fallback.

**Where it came from.** Everyday lines and statement lines take different doors into the ledger.

**Confirm the amount.** For something you said or typed, the app shows the amount it heard. You agree, and it is saved. A misheard number stops here.

**Match the statement.** For a file or a photo, the app adds the rows itself and compares opening balance, money out, money in, and closing balance with the statement.

**Wait.** If those totals differ, the rows stay out. The charts do not move.

**The ledger.** The one set of numbers the app trusts. Every screen below reads only this.

**Spending and charts.** Where the money went, by the groups you named, over the days you choose.

**Goals.** What you are saving for, what is already set aside, and what is still left.

**Investments.** Money you have put to work, counted on the “what you own” side.

**EMI.** Each installment: what left the account, how much was interest, and how much the loan shrank.

**Net worth.** What you own, including investments, minus what you still owe, including the card and the remaining loan.

## Choices this HLD already includes

- The app is a Next.js web app, so the same screens open on a laptop and on a phone.
- Statements and the model stay on your machine. A raw credit-card statement is not sent to a cloud model.
- The model files a new description. Your own rules file the ones you have already corrected. The app itself adds the money.
- The first voice version is tap, then talk. The phone listens for that moment.
