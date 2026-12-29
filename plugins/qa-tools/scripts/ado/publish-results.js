// Injectar via browser_evaluate na tab do Azure DevOps (já autenticada)
// Substituir PLAN_ID e RESULTS_JSON antes de injectar
//
// RESULTS_JSON é um array de objectos:
// [{ caseId: 12345, outcome: 'Passed'|'Failed'|'Blocked', comment: '...', durationMs: 1500 }]
//
// Devolve { runId, runUrl } com link directo ao run no ADO

(async function publishResults(planId, results) {

  const match = window.location.href.match(/dev\.azure\.com\/([^/]+)\/([^/?#]+)/);
  if (!match) throw new Error('Não está numa tab do Azure DevOps.');
  const [, org, project] = match;
  const base = `https://dev.azure.com/${org}/${encodeURIComponent(project)}`;

  const headers = {
    'Content-Type': 'application/json',
    'Accept':       'application/json'
  };

  async function adoPost(url, body) {
    const r = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body) });
    if (!r.ok) {
      const t = await r.text().catch(() => '');
      throw new Error(`ADO POST ${r.status} em ${url}: ${t.slice(0, 200)}`);
    }
    return r.json();
  }

  async function adoPatch(url, body) {
    const r = await fetch(url, { method: 'PATCH', headers, body: JSON.stringify(body) });
    if (!r.ok) {
      const t = await r.text().catch(() => '');
      throw new Error(`ADO PATCH ${r.status} em ${url}: ${t.slice(0, 200)}`);
    }
    return r.json();
  }

  // 1. Criar test run
  const runName = `Gate Validação — Plano ${planId} — ${new Date().toLocaleString('pt-PT')}`;
  const run = await adoPost(
    `${base}/_apis/test/runs?api-version=7.0`,
    { name: runName, plan: { id: planId }, automated: false, state: 'InProgress' }
  );

  // 2. Publicar resultados individuais
  const resultPayload = results.map(r => ({
    testCase:     { id: r.caseId },
    outcome:      r.outcome,       // 'Passed' | 'Failed' | 'Blocked' | 'NotExecuted'
    comment:      r.comment || '',
    durationInMs: r.durationMs || 0
  }));

  await adoPost(
    `${base}/_apis/test/runs/${run.id}/results?api-version=7.0`,
    resultPayload
  );

  // 3. Fechar o run
  await adoPatch(
    `${base}/_apis/test/runs/${run.id}?api-version=7.0`,
    { state: 'Completed' }
  );

  const runUrl = `https://dev.azure.com/${org}/${encodeURIComponent(project)}/_testManagement/runs?runId=${run.id}`;
  return JSON.stringify({ runId: run.id, runUrl });

})(PLAN_ID, RESULTS_JSON);
