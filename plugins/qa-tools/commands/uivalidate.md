---
description: Runs a form validation checklist (ADO, Excel, TXT or PDF source) in the browser and produces a report with evidence
argument-hint: plan=<id> [suite=<name>] | fonte=excel|txt|pdf ficheiro=<path> [url=<url>] | ?
---

# /uivalidate — Form validation by checklist

## Received argument
`$ARGUMENTS`

## Conventions (same as /qa)
- Respond in **English**, direct and professional tone.
- `?` as the only argument → print the help table below and **stop**.
- Tester data folder: `QA_HOME` = `%USERPROFILE%\qa-tools` (created by `setup-qa.ps1`).
- Plugin scripts: `${CLAUDE_PLUGIN_ROOT}/scripts/`. Never use hardcoded `D:\` paths.
- Parameter names are kept as-is (`plan`, `suite`, `fonte`, `ficheiro`, `pasta`, `url`) for compatibility with existing checklists and habits.

### Help (`?`)
```
## /uivalidate — Parameters

| Parameter | Values                   | Notes                                                    |
|-----------|--------------------------|----------------------------------------------------------|
| plan      | numeric ADO ID           | Required if fonte=ado (default)                          |
| suite     | suite name or ID         | Optional — without it, all suites run                    |
| fonte     | ado | excel | txt | pdf  | Default: ado                                             |
| ficheiro  | file path                | Required if fonte ≠ ado                                  |
| url       | URL to validate          | Optional — navigates to the URL before running           |
| pasta     | folder path              | Optional — default: %USERPROFILE%\qa-tools\runs\...      |

Examples:
  /uivalidate plan=1603424
  /uivalidate plan=1603424 suite=Sales
  /uivalidate fonte=excel ficheiro=my-tcs.xlsx url=http://127.0.0.1:5500
```

## Argument parsing
Extract `plan`, `suite`, `fonte`, `ficheiro`, `pasta`, `url`. If the minimum is missing (a `plan`, or `fonte` + `ficheiro`), ask the user only for what is missing.

---

## Workflow

### 0. Prerequisite checks (before anything else)
Fail early with an actionable message:

| Check | How | If it fails |
|---|---|---|
| `QA_HOME` folder exists | `Test-Path $env:USERPROFILE\qa-tools` | *"Run the plugin's `setup-qa.ps1` (see README)."* |
| Debug Chrome is running | `browser_tabs` responds | *"Open the 'Chrome QA (debug)' shortcut and retry."* |
| ADO tab authenticated | a tab on `dev.azure.com` (only if `fonte=ado`) | *"Open Azure DevOps in Chrome QA (debug) and sign in."* |
| Node dependencies (excel/pdf only) | `QA_HOME\node_modules\xlsx` exists | *"Run `setup-qa.ps1` again."* |

### 1. Preparation
1. Timestamp `YYYYMMDD-HHMM`.
2. Run folder: `pasta` if provided; otherwise `%USERPROFILE%\qa-tools\runs\run_{TIMESTAMP}\`. Create it.
3. If `url` is provided → `browser_navigate` (in the existing `about:blank` tab, or a new tab) and wait for the page to load.

### 2. Fetching the test cases

**`fonte=ado` (default)**
1. Read `${CLAUDE_PLUGIN_ROOT}/scripts/ado/fetch-plan.js`, replace `PLAN_ID` with `plan`.
2. Inject it with `browser_evaluate` in the ADO tab.
3. Save `{pasta}\plan.json`; filter by `suite` if provided.
4. Per suite: strip HTML from the steps and save `{suite}-tcs.json`.

**`fonte=excel|txt|pdf`** — set `NODE_PATH=%USERPROFILE%\qa-tools\node_modules` and run:
```
node "${CLAUDE_PLUGIN_ROOT}/scripts/sources/from-excel.js" {ficheiro} > {pasta}\tcs.json
node "${CLAUDE_PLUGIN_ROOT}/scripts/sources/from-text.js"  {ficheiro} > {pasta}\tcs.json
node "${CLAUDE_PLUGIN_ROOT}/scripts/sources/from-pdf.js"   {ficheiro} > {pasta}\tcs.json
```
The TXT format is described in `${CLAUDE_PLUGIN_ROOT}/scripts/sources/templates/formato-guia.txt`.

If the result has 0 test cases → stop and report the error.

### 3. Execution
For **each TC**: record start time; activate the application tab (the one that is not ADO); run the steps:

| Verb in the action | Tool |
|---|---|
| Click / Press button | `browser_click` → fallback `browser_evaluate(.click())` |
| Fill / Type | `browser_fill_form` / `browser_type` |
| Press key (F4, Tab, Enter, Esc) | `browser_press_key` |
| Navigate to URL | `browser_navigate` |
| Verify / Confirm / Validate | `browser_snapshot` + assessment |
| After a verification | `browser_take_screenshot` → `{pasta}\TC-{id}_step{n}.png` |

Classify: **Passed** (all steps OK) · **Failed** (a step failed — record which and why) · **Blocked** (not executable: no data, action not applicable, environment). Record duration in ms.

### 4. Results
`{pasta}\results.json`:
```json
[{ "id": 1001, "title": "...", "outcome": "Passed|Failed|Blocked", "durationMs": 4200, "failedStep": null, "comment": "..." }]
```

### 5. HTML report
`{pasta}\relatorio.html`, self-contained: header (timestamp, URL, source, suite), Passed/Failed/Blocked/Total cards, per-TC table with outcome, duration and links to evidence, technical notes of the run.

### 6. Report to the user
```
✓ Run completed: {pasta}
  Passed : X
  Failed : Y  ← list IDs if Y > 0
  Blocked: Z
  Report : {pasta}\relatorio.html
```
If there are Failed TCs → list each one with the step and the reason.

---

## Error handling

| Situation | Action |
|---|---|
| ADO tab not found (fonte=ado) | Stop — ask the user to open ADO in Chrome QA (debug) |
| ADO fetch 401 | Session expired — ask for a new login and restart |
| Source file not found | Stop with a clear error |
| `browser_click` timeout | Try `browser_evaluate(.click())`; if that fails → mark step Blocked |
| Screenshot timeout | Confirm state with `browser_evaluate`; continue without screenshot |
| Ambiguous step | Screenshot of the current state + Blocked; continue |
| Application tab closes | Stop the run and report the TC where it happened |

## General rules
- **Never publish results to ADO** (`scripts/ado/publish-results.js`, `attach-screenshot.js`) without explicit user confirmation.
- Save a screenshot **after each verification step**, not only at the end.
- `Blocked` (not `Failed`) when the environment lacks data or the action is not applicable.
- The quality decision always belongs to the user — the agent produces evidence, it does not approve.
