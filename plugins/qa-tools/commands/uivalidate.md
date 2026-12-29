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
**Order matters.** Before asking the user for anything, run the "Machine prepared" check of step 0 (`QA_HOME` exists and `node --version` works), **even when no argument was given**. If it fails, offer the automatic setup first. Never ask for missing parameters while the machine is unprepared.

Then extract `plan`, `suite`, `fonte`, `ficheiro`, `pasta`, `url`. If the minimum is missing (a `plan`, or `fonte` + `ficheiro`), ask the user only for what is missing. The `QA_HOME\node_modules\xlsx` check of step 0 is done as soon as `fonte` is known and is not `ado`.

---

## Workflow

### 0. Prerequisite checks and automatic setup (before anything else)
Check in this order. Stop at the first problem and handle it as described:

| Check | How | If it fails |
|---|---|---|
| Machine prepared | `QA_HOME` exists, `node --version` works and, when `fonte≠ado`, `QA_HOME\node_modules\xlsx` exists. The first two are checked right away, even with no arguments (see "Argument parsing") | **Offer the automatic setup** (below) |
| Browser available | The Claude in Chrome extension is connected, or the debug Chrome answers `browser_tabs` | Use the extension if the user asked for it. Otherwise: *"Open the 'Chrome QA (debug)' shortcut (created by the setup) and retry."* |
| ADO tab authenticated | A tab on `dev.azure.com` (only if `fonte=ado`) | *"Open Azure DevOps in the browser you are using and sign in."* |

If the user chose the Claude in Chrome extension and `fonte=ado`, no setup is needed: skip the "Machine prepared" check.

**Automatic setup (only with explicit confirmation):**
1. Tell the user exactly what is missing and ask: *"The machine is not prepared (missing: …). Can I prepare it now? This may install Node.js LTS with winget (it can ask for administrator permission), install the script dependencies and create the 'Chrome QA (debug)' shortcut."*
2. Only after an explicit yes, run in PowerShell:
   `powershell -NoProfile -ExecutionPolicy Bypass -File "${CLAUDE_PLUGIN_ROOT}/setup/setup-qa.ps1" -Yes`
3. If Node.js was just installed and is still not visible, ask the user to close and reopen PowerShell and Claude Code, then retry the command.
4. If the script fails, show its message and point to the manual steps in the README. Never run the setup without confirmation.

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
