# Market risk

The hedge side of the SmallFishMacro tools: what to do now, how risky the market is, how to hedge, and how well the rules did. Six pages built around charts, with little text. Vite and React 18, deployed by Vercel on every push. `npm run dev`, `npm run build`.

## Where the figures come from

Research, forecast and decision live in the repository `market-dashboard`. This site only shows them; the browser calculates contract sizes and nothing else.

| File in `market-dashboard/data/datasets` | Written by (nightly) | Used by |
|---|---|---|
| `market_risk_model.json` | `compute_market_risk_model_json.py` | scores, past hedges, similar days, tests |
| `drawdown_probabilities.json` | `compute_drawdown_probabilities_json.py` | chances of a fall, option prices |
| `market_risk_center.json` | `compute_market_risk_center_json.py`, decisions in `market_risk_strategy.py` | Command center, instruments, indicators, scenarios |
| `market_risk_parts.json` | the same script | page Model: every reading, signal and model size for each session since 2000 |
| `market_risk_evidence.json` | the same script | backtests, any day in the past, indicator history |
| `short_the_rally.json` | `compute_short_the_rally_json.py` | the rally hedge of version 2.0. The three scripts above read it, the tab Short the Rally (`src/center/ShortTheRally.jsx`) compares 2.0 with 1.0 |
| `vixy.json`, `risk_regime.json`, `/api/data` | unchanged | Earlier models, header |

`compute_short_the_rally_json.py` runs first, then the others in this order. Since 27 December 2026 every page follows version 2.0. Version 1.0 is the same without the rally hedge (`M.signals` without its third argument) and stays in the comparisons. Files come from `main`. A Vercel preview reads the branch of the same name in `market-dashboard` first (`vite.config.js`, `src/center/data.js`) and then `main`.

## Code

- `src/App.jsx`: tabs, addresses (`#hedges`, `#evidence/time`), loading. A tab reads only its own files, and a missing file affects only its tab.
- `src/simple/`: the six pages, `Today`, `Model` (the four signals on any day, `day.js` holds the rules, and the models compared), `Risk`, `Health` (Trend Health and its backtest), `Hedge` and `Results`, and their small charts (`visuals.jsx`).
- `src/center/`: the detailed pages behind the footer link "All details and earlier models" (`#details`, an index): `CommandCenter`, `Strategies` (with the calculator), `Playbook`, `Scenarios`, `Evidence`, `Indicators`. `calc.js` holds the arithmetic of the calculator on both levels, `handbook.js` the texts of the strategies and the glossary.
- `src/HedgeView.jsx`, `src/DrawdownView.jsx`: the parts for scores, past hedges, tests and chances.
- `src/taillight/`: the design system.

## Limits

- The rules were written after looking at 1966 to 2026. The backtests flatter them. Forecasts are walk-forward. The live record starts with the date `frozen` in `market_risk_center.json` and stays empty for the first 21 sessions.
- Chances for two and three months are hardly better than the plain historical frequency.
- Prices are closing prices. Option premiums are live quotes only if Yahoo delivers them during the nightly run; otherwise they are estimated from the VIX and marked as such. Margin is not shown, because no free source is reliable.
- Scenarios show how the formulas react to a move. They are not forecasts, and they leave out the correlation alert.
- After more than two trading days without an update the page says so and advises not to act.
