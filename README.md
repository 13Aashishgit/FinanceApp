# Personal Finance App

Designs for the personal finance app: one app on your phone and laptop. You say what happened, or you hand it a statement. It files each line, saves the amount exactly, and every screen reads the same record.

| Design | What it is | Where it lives |
| --- | --- | --- |
| HLD - Personal Finance App | High-level design. What the app is, and what each part does, in plain language. | `HLD - Personal Finance App/HLD - Personal Finance App.md` |
| LLD - Personal Finance App | Low-level design of that same HLD. The parts, the saved records, and how a rupee becomes a chart. | `LLD - Personal Finance App/LLD - Personal Finance App.md` |

The LLD belongs to the HLD. Both describe the same app.

`PROJECT.md` is the single handoff for a later session: file structure, how a line moves, and the rules.

## The app

The code in this folder is the running app. Start it with:

```bash
npm install
npm run dev
```

Then open http://localhost:3000. The home page calls `rupeesToPaise` in `lib/money.ts`. That is the first function. Later steps add a typed expense, then the database.
