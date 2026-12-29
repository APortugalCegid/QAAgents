---
description: Specialized quality analysis (16 agents: functional, business, security, ... testcases) of a single artifact
argument-hint: [default | all | ? | functional,business,security,wcag,usability,ux,exploratory,performance,load,concurrency,automation,privacy,risk,api,sql,testcases] [,html]
---

# QualityCheck — Specialized Testing System

Agents: `functional` · `business` · `security` · `wcag` · `usability` · `exploratory` · `ux` · `performance` · `load` · `concurrency` · `automation` · `privacy` · `risk` · `api` · `sql` · `testcases` — Pass IDs as arguments (`default` = the list defined under STEP 1; no argument = show a menu). Flags: `,chat` · `,html`

## Received argument
`$ARGUMENTS`

---

## STEP 1 — Parse argument

Parse `$ARGUMENTS` **before** reading any file:

- **`?`**: print the reference table below and stop — do not proceed further.
- **Empty** (no agent given, only flags or nothing): show the **selection menu** described below, wait for the answer, then continue with the chosen agents
- **`default`**: run these agents — `functional`, `business`, `risk`
- **Agent ID** (e.g. `security`): run only that agent
- **Multiple IDs** (e.g. `security,wcag`): run those agents
- **`all`**: run all 16 agents
- **Aliases** (kept for compatibility): `gdpr` → `privacy`, `networking` → `performance`. If an alias and its target are both given, run the agent once.
- **`chat`** or no flag: output in chat (default)
- **`html`**: write HTML file to `%USERPROFILE%\qa-tools\reports\` (create the folder if missing)

### Selection menu (no agent given)

Do **not** analyse anything yet. Ask the user which agents to run, using the interactive question tool (`AskUserQuestion`) with **one multi-select question** and these four presets (the user may select several; "Other" lets them type agent ids, `all` or `?`):

1. **Default** — the agents of the `default` list defined above in STEP 1 (state them to the user in the option description)
2. **ERP & business** — `business`, `functional`, `privacy`, `risk`
3. **UI quality** — `usability`, `ux`, `wcag`, `exploratory`
4. **Technical** — `performance`, `load`, `concurrency`, `api`, `sql`

If the question tool is unavailable or the user's answer is unclear, print the table below plus the presets as plain text and ask them to run `/qa` again with the ids (e.g. `/qa default` or `/qa wcag,ux`). Combine the chosen presets into one list without duplicates, tell the user which agents will run, and proceed. Flags in `$ARGUMENTS` (`html`, `chat`) still apply.

If `$ARGUMENTS` is exactly `?`, respond with this table and stop:

```
## QualityCheck — Available Agents

| ID            | Role                  | Focus                                              |
|---------------|-----------------------|----------------------------------------------------|
| functional    | QA Engineer           | State transitions, boundary values, downstream impact |
| business      | ERP Business Analyst  | Primavera/PHC fiscal, VAT and accounting rules     |
| security      | AppSec Engineer       | OWASP Top 10, injection, access control, audit     |
| wcag          | A11y Specialist       | WCAG 2.2 AA, ARIA, keyboard, contrast              |
| usability     | Usability Expert      | Nielsen heuristics, error recovery, consistency    |
| exploratory   | Exploratory Tester    | SFDIPOT, edge cases, data, platform, time          |
| ux            | UX Designer           | Jobs-to-be-Done, onboarding, emotional design      |
| performance   | Perf & Network Eng.   | Web Vitals, resources, caching, TLS, HTTP/2 |
| load          | Load Engineer         | Pagination, pooling, rate limiting, timeouts       |
| concurrency   | Systems Engineer      | Lost updates, double submit, ACID, idempotency     |
| automation    | SDET                  | Test pyramid, POM, data-testid, CI coverage        |
| privacy       | Privacy & GDPR        | PII, consent, data rights, cookies                |
| risk          | Risk Manager          | FMEA, STRIDE, single points of failure             |
| api           | API QA Specialist     | OpenAPI, status codes, contracts, idempotency      |
| sql           | Database Architect    | Query performance, SARGability, deadlocks, integrity |
| testcases     | TestCase Architect    | Full test suites — default output: chat            |

No args: selection menu · `default` = [replace this bracket with the agent ids of the `default` list in STEP 1] · chat output
Flags: ,chat (default) · ,html (write file to %USERPROFILE%\qa-tools\reports\)
Examples: /qa · /qa default · /qa security,wcag · /qa testcases · /qa all,html · /qa sql
```

---

## STEP 2 — Identify artifact

Analyze a **single artifact** — do not explore the wider project. Use in priority order:
1. Visible web page content (browser/Chrome context)
2. File open in the IDE
3. Active code selection
4. URL or path passed in `$ARGUMENTS`

---

## STEP 3 — Load agent definitions

Each agent is defined in its own file: `${CLAUDE_PLUGIN_ROOT}/agent-definitions/{id}.md` (frontmatter with persona and frameworks, then "What to look for" and "Output per finding").

For **each selected agent only** (never load unselected ones):
1. Read `${CLAUDE_PLUGIN_ROOT}/agent-definitions/{id}.md`.
2. Adopt its persona, frameworks and "What to look for" as the lens for the analysis.
3. If the file cannot be read, report `agent {id}: definition not found` and continue with the others. Do not fall back to improvised definitions.

### Product context (Cegid Primavera / PHC)

Applies to **every selected agent** when the artifact belongs to Cegid Primavera or Cegid PHC (judge from terminology, menus, URL or parameters such as `produto=primavera|phc`). The `business` agent has its own detailed Step 0 and follows that instead.

- Identify the product. If it is ambiguous, say which one you assumed and lower `confidence` by 2 points. Never mix the rules of both products.
- Consult the help center **only when a conclusion depends on a product rule or terminology** — never crawl it. Maximum **5 articles per run**, shared by all agents. Index: https://help.ila.cegid.com/llms.txt (Primavera under `/primavera/docs/`, PHC under `/phc/docs/`; append `.md` to an article URL to read it as text).
- Use what you learn to adjust the output: correct screen/document names, product-specific scenarios (test cases, risks), and cite the article when a finding relies on it.
- If the help cannot be reached or does not cover the rule, continue and label the point **"assumed domain rule"**.
- Skip this block entirely when the artifact is not a Cegid ERP, or when it is irrelevant to the agent's analysis (e.g. TLS headers, load profiles).

The orchestration rules in STEPS 4 and 5 (finding limits, score, output format) override any per-agent output format — **except for `testcases`**, which does not produce findings: it generates test suites in its own format (see its file). For `testcases`, ignore the findings contract, the 5-finding limit, the score and the severity scale; keep only the Product context block and the language rule. If `testcases` runs together with other agents, print its suites after the other agents' sections and leave it out of the score and the Executive Summary counts.


## STEP 4 — Execute analysis

For each selected agent (except `testcases`, see STEP 3), adopt its role and frameworks from STEP 3. Produce:

- **Findings** (common contract — every agent, whatever its own "Output per finding" lists): title · severity (critical/high/medium/low/info) · **evidence** · why (business/security impact) · reproduction · fix (text + code snippet if applicable) · framework reference · confidence 1–10. Fields specific to an agent (e.g. Product, Probability, Trigger) are added on top, never instead.
- **Score**: `max(0, 100 − critical×20 − high×10 − medium×5 − low×2)`
- **Complementary scenarios** and **further exploration** — omit if artifact < 50 lines

### Evidence (mandatory)
Every finding states **what was observed and where**: screen/field, URL, file and line, or quoted text from the artifact. A finding without observable evidence is not a finding.

### Not verifiable
If the artifact does not allow observing something an agent would check (e.g. HTTP headers or TLS from a screenshot, performance without profiling, server-side rules from a UI-only view), do **not** invent a finding. List it under **"Not verifiable"** at the end of that agent's section, with what would be needed to verify it (e.g. "network trace", "source code", "second user session"). Not-verifiable items do not count toward the score.

### Severity scale and agent mapping
Use these anchors for everyone:
- **critical**: data loss or corruption, wrong tax/accounting result, security bypass, legal non-compliance
- **high**: blocks or breaks a main process, or exposes sensitive data
- **medium**: wrong behaviour with a workaround, or a significant weakness
- **low**: minor deviation, cosmetic or hardening
- **info**: observation without impact

Agents that use their own scale are converted before scoring: `risk` Critical/High/Medium/Low (probability × impact) map 1:1; `usability` severity 4 = critical, 3 = high, 2 = medium, 1 = low.

Rules:
- Maximum **5 findings** per agent — most impactful only
- Never list empty fields
- If no real issues: score 90–100 and state it clearly
- Small artifacts (< 50 lines / single function): findings + score only, no extras

---

## STEP 5 — Generate output

**Default: Mode B (chat).** Use Mode A only when `html` is explicitly in `$ARGUMENTS`.

### MODE A — HTML File

Write `qualitycheck-[YYYY-MM-DD].html` to `%USERPROFILE%\qa-tools\reports\` using the Write tool (resolve the real path first; create the folder if missing).

Design: background `#07090f` · cards `#0d1020` · borders `#1e2a45` · text `#e2e8f0`

Structure: fixed sidebar (agent nav) · hero header (artifact, date, agents) · executive summary (stats grid + score bars) · per-agent module (issue cards with severity badge, framework ref, "Confidence X/10", fix code block in `#05080f`/`#7dd3fc`) · recommendations grid · footer "Generated by QualityCheck · [date]"

Severity colors: Critical `#fca5a5` · High `#fdba74` · Medium `#fde047` · Low `#93c5fd`

If Write fails → use Mode B. After writing: report path, issue counts, agent scores.

### MODE B — Chat

```
## [AGENT NAME] — [Role]
Score: [X]/100

| # | Title | Severity | Framework | Confidence |
|---|-------|----------|-----------|------------|

**[#N] Title** *(Severity)*
- **Evidence**: ... (where it was observed)
- **Why**: ...
- **Reproduction**: ...
- **Fix**: ... (+ code if applicable)
```

After each agent's findings, add **Not verifiable** (if any). End with **Executive Summary**: total issues by severity, scores, top 3 actions. If two agents reported the same issue, list it once and name both agents.

---

## Language and tone

Respond in **English**. Direct, professional audit tone — do not soften real problems.
