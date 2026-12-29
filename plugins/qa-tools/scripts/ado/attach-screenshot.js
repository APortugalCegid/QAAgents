// Injectar via browser_evaluate na tab do Azure DevOps (já autenticada)
// Substituir RUN_ID, RESULT_ID e SCREENSHOT_BASE64 antes de injectar
// Anexa um screenshot PNG ao resultado de um test case no ADO

(async function attachScreenshot(runId, resultId, screenshotBase64, filename) {

  const match = window.location.href.match(/dev\.azure\.com\/([^/]+)\/([^/?#]+)/);
  if (!match) throw new Error('Não está numa tab do Azure DevOps.');
  const [, org, project] = match;
  const base = `https://dev.azure.com/${org}/${encodeURIComponent(project)}`;

  const payload = {
    attachmentType: 'GeneralAttachment',
    fileName: filename || 'screenshot.png',
    stream: screenshotBase64,   // base64 do PNG
    comment: 'Evidência capturada pelo Gate de Validação Automática'
  };

  const r = await fetch(
    `${base}/_apis/test/runs/${runId}/results/${resultId}/attachments?api-version=7.0`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify(payload)
    }
  );

  if (!r.ok) {
    const t = await r.text().catch(() => '');
    throw new Error(`ADO attach ${r.status}: ${t.slice(0, 200)}`);
  }

  const res = await r.json();
  return JSON.stringify({ attachmentId: res.id, url: res.url });

})(RUN_ID, RESULT_ID, SCREENSHOT_BASE64, FILENAME);
