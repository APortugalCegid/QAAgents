// Injectar via browser_evaluate na tab do Azure DevOps (já autenticada)
// Substituir PLAN_ID pelo ID real antes de injectar
// Devolve JSON string com plano completo estruturado

(async function fetchAdoPlan(planId) {

  // Extrair org e project do URL actual (ex: dev.azure.com/organizacao/projeto/...)
  const match = window.location.href.match(/dev\.azure\.com\/([^/]+)\/([^/?#]+)/);
  if (!match) {
    throw new Error('Não está numa tab do Azure DevOps. URL actual: ' + window.location.href);
  }
  const [, org, project] = match;
  const base = `https://dev.azure.com/${org}/${encodeURIComponent(project)}`;

  async function adoGet(url) {
    const r = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!r.ok) {
      const body = await r.text().catch(() => '');
      throw new Error(`ADO ${r.status} em ${url}: ${body.slice(0, 200)}`);
    }
    return r.json();
  }

  function parseStepsXml(xml) {
    if (!xml) return [];
    const doc = new DOMParser().parseFromString(xml, 'text/xml');
    return Array.from(doc.querySelectorAll('step')).map((node, i) => {
      const strings = node.querySelectorAll('parameterizedString');
      // Limpar HTML inline que o ADO por vezes inclui nos steps
      const clean = s => s?.innerHTML?.replace(/<[^>]+>/g, '').trim() || '';
      return {
        index: i + 1,
        type: node.getAttribute('type') || 'ActionStep', // ActionStep | ValidateStep
        action:   clean(strings[0]),
        expected: clean(strings[1])
      };
    });
  }

  // 1. Obter suites do plano
  const suitesRes = await adoGet(
    `${base}/_apis/testplan/plans/${planId}/suites?api-version=7.0`
  );
  const suites = suitesRes.value || [];

  const result = {
    planId,
    org,
    project,
    retrievedAt: new Date().toISOString(),
    suites: []
  };

  // 2. Para cada suite, obter test cases
  for (const suite of suites) {
    const casesRes = await adoGet(
      `${base}/_apis/testplan/Plans/${planId}/Suites/${suite.id}/TestCase?api-version=7.0`
    );
    const cases = casesRes.value || [];
    const parsedCases = [];

    // 3. Para cada test case, obter work item com steps (formato XML)
    for (const tc of cases) {
      const wiRes = await adoGet(
        `${base}/_apis/wit/workitems/${tc.workItem.id}?$expand=all&api-version=7.0`
      );
      const f = wiRes.fields || {};

      parsedCases.push({
        id:       tc.workItem.id,
        title:    f['System.Title'] || tc.workItem.name || '',
        priority: f['Microsoft.VSTS.Common.Priority'] || 3,
        state:    f['System.State'] || '',
        steps:    parseStepsXml(f['Microsoft.VSTS.TCM.Steps'] || '')
      });
    }

    result.suites.push({
      id:    suite.id,
      name:  suite.name,
      cases: parsedCases
    });
  }

  return JSON.stringify(result, null, 2);

})(PLAN_ID);
