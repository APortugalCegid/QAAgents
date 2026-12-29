#!/usr/bin/env node
/**
 * from-pdf.js — Extrai test cases de um ficheiro PDF
 *
 * Uso:
 *   node from-pdf.js <ficheiro.pdf> [--page-range 1-5]
 *
 * Estratégia de extracção (por ordem de prioridade):
 *   1. Detecta blocos "TC / Test Case / Caso" → igual ao Formato A do from-text.js
 *   2. Detecta numeração hierárquica "1.", "1.1"  → Formato B
 *   3. Fallback: divide por linhas em branco duplas, cada bloco = 1 TC sem steps
 *
 * Limitações:
 *   - PDFs com texto em imagem (scan) → sem extracção (requer OCR externo)
 *   - Tabelas complexas em PDF podem perder a estrutura de colunas
 *   - PDFs com colunas lado a lado (multi-coluna) podem misturar o texto
 *
 * Output (stdout): JSON no formato interno { source, suiteName, cases[] }
 * Output stderr: avisos e diagnóstico
 */

'use strict';

const fs   = require('fs');
const path = require('path');

const [,, filePath, ...flags] = process.argv;

if (!filePath) {
  console.error('Uso: node from-pdf.js <ficheiro.pdf> [--page-range 1-5]');
  process.exit(1);
}

// Parsear --page-range
let pageFrom = 1, pageTo = Infinity;
const prIdx = flags.indexOf('--page-range');
if (prIdx !== -1 && flags[prIdx + 1]) {
  const [a, b] = flags[prIdx + 1].split('-').map(Number);
  pageFrom = a || 1;
  pageTo   = b || a || Infinity;
}

const absPath = path.resolve(filePath);
if (!fs.existsSync(absPath)) {
  console.error(`Ficheiro não encontrado: ${absPath}`);
  process.exit(1);
}

const pdfParse = require('pdf-parse');
const buffer   = fs.readFileSync(absPath);

// ── heurísticas partilhadas com from-text.js ──────────────────────────────
const RE_TC   = /^(?:tc|test\s*case|caso(?:\s+de\s+teste)?|case)\s*[:\-#]?\s*(\S.*)/i;
const RE_STEP = /^(?:step|passo|aca[oõ]|a[cç][aã]o|s)\s*\d*\s*[:\-.]?\s*(.+)/i;
const RE_EXP  = /^(?:expected|esperado|resultado(?:\s+esperado)?|=>)\s*[:\-]?\s*(.+)/i;
const RE_NUM_TC   = /^(\d+)\.\s+(.+)/;
const RE_NUM_STEP = /^(\d+)\.(\d+)\s+(.+)/;
const RE_NUM_EXP  = /^\s+(?:esperado|expected|resultado)[:\-]?\s*(.+)/i;

function parseLines(lines) {
  const isFormatA = lines.some(l => RE_TC.test(l.trim()));
  const cases = [];

  if (isFormatA) {
    let currentTC = null, currentStep = null, tcCounter = 0;

    function pushStep() {
      if (currentStep && currentTC) { currentTC.steps.push({ ...currentStep }); currentStep = null; }
    }
    function pushTC() {
      pushStep();
      if (currentTC) cases.push(currentTC);
      currentTC = null;
    }

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;
      let m;
      if ((m = RE_TC.exec(line)))   { pushTC(); tcCounter++; currentTC = { id: tcCounter, title: m[1].trim(), steps: [] }; }
      else if (currentTC && (m = RE_STEP.exec(line))) { pushStep(); currentStep = { index: currentTC.steps.length + 1, action: m[1].trim(), expected: '' }; }
      else if (currentTC && (m = RE_EXP.exec(line)))  {
        if (currentStep) currentStep.expected = m[1].trim();
        else if (currentTC.steps.length) currentTC.steps[currentTC.steps.length - 1].expected = m[1].trim();
      } else if (currentTC && currentStep) {
        currentStep.action += ' ' + line;
      }
    }
    pushTC();

  } else if (lines.some(l => RE_NUM_TC.test(l.trim()))) {
    let tcCounter = 0;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      let m;
      if ((m = RE_NUM_TC.exec(line)) && !RE_NUM_STEP.test(line)) {
        tcCounter++;
        cases.push({ id: tcCounter, title: m[2].trim(), steps: [] });
      } else if ((m = RE_NUM_STEP.exec(line)) && cases.length > 0) {
        const tc = cases[cases.length - 1];
        const step = { index: tc.steps.length + 1, action: m[3].trim(), expected: '' };
        if (i + 1 < lines.length && RE_NUM_EXP.test(lines[i + 1])) {
          step.expected = RE_NUM_EXP.exec(lines[i + 1])[1].trim(); i++;
        }
        tc.steps.push(step);
      }
    }

  } else {
    // Fallback: blocos separados por linha vazia dupla
    console.error('[AVISO] Estrutura de TC não detectada — a usar fallback: cada parágrafo = 1 TC sem steps.');
    const blocks = lines.join('\n').split(/\n{2,}/).map(b => b.trim()).filter(Boolean);
    blocks.forEach((b, i) => {
      const [titleLine, ...rest] = b.split('\n');
      cases.push({
        id:    i + 1,
        title: titleLine.trim(),
        steps: rest.length
          ? [{ index: 1, action: rest.join(' ').trim(), expected: '' }]
          : [],
      });
    });
  }

  return cases;
}

// ── extracção PDF ──────────────────────────────────────────────────────────
pdfParse(buffer, {
  // Filtro de páginas
  pagerender(pageData) {
    const pg = pageData.pageIndex + 1;
    if (pg < pageFrom || pg > pageTo) return Promise.resolve('');
    return pageData.getTextContent().then(tc => {
      return tc.items.map(i => i.str).join(' ');
    });
  },
}).then(data => {
  const totalPages = data.numpages;
  console.error(`[INFO] PDF com ${totalPages} página(s). A processar páginas ${pageFrom}–${Math.min(pageTo, totalPages)}.`);

  if (!data.text.trim()) {
    console.error('[ERRO] Nenhum texto extraído. O PDF pode ser baseado em imagem (scan). Use OCR antes de processar.');
    process.exit(1);
  }

  const lines = data.text.split('\n');
  const cases = parseLines(lines);

  if (cases.length === 0) {
    console.error('[ERRO] Nenhum test case encontrado. Verifique a formatação do PDF.');
    process.exit(1);
  }

  console.error(`[OK] ${cases.length} test case(s) extraído(s).`);

  const suiteName = path.basename(filePath, path.extname(filePath));
  process.stdout.write(JSON.stringify({
    source:      'pdf',
    sourceFile:  absPath,
    totalPages,
    suiteName,
    cases,
  }, null, 2));

}).catch(err => {
  console.error(`[ERRO] Falha ao processar PDF: ${err.message}`);
  process.exit(1);
});
