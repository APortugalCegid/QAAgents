#!/usr/bin/env node
/**
 * from-text.js — Converte ficheiro de texto estruturado em formato interno de test cases
 *
 * Uso:
 *   node from-text.js <ficheiro.txt>
 *
 * Formato suportado (detecção automática entre os dois):
 *
 * ── Formato A: blocos TC ──────────────────────────────────────────────────
 *   TC 001: Título do test case
 *   Step 1: Descrição da acção
 *   Expected: Resultado esperado
 *   Step 2: Descrição da acção
 *   Expected: Resultado esperado
 *
 *   TC 002: Outro test case
 *   ...
 *
 * ── Formato B: numeração simples ──────────────────────────────────────────
 *   1. Título do test case
 *      1.1 Fazer X
 *          Esperado: Y
 *      1.2 Fazer Z
 *          Esperado: W
 *
 *   2. Outro test case
 *   ...
 *
 * Regras comuns:
 *   - Linhas em branco separam blocos TC (Formato A)
 *   - Prefixos aceites para TC: TC, Test Case, Caso, #, --
 *   - Prefixos aceites para Step: Step, Passo, Acção, Ação, S, -
 *   - Prefixos aceites para Expected: Expected, Esperado, Resultado, =>
 *
 * Output (stdout): JSON no formato interno { source, suiteName, cases[] }
 */

'use strict';

const fs   = require('fs');
const path = require('path');

const [,, filePath] = process.argv;

if (!filePath) {
  console.error('Uso: node from-text.js <ficheiro.txt>');
  process.exit(1);
}

const absPath = path.resolve(filePath);
let content;
try {
  content = fs.readFileSync(absPath, 'utf8');
} catch (e) {
  console.error(`Erro ao ler ficheiro: ${e.message}`);
  process.exit(1);
}

// ── Expressões regulares ───────────────────────────────────────────────────
const RE_TC   = /^(?:tc|test\s*case|caso(?:\s+de\s+teste)?|case)\s*[:\-#]?\s*(\S.*)/i;
const RE_STEP = /^(?:step|passo|aca[oõ]|a[cç][aã]o|s)\s*\d*\s*[:\-.]?\s*(.+)/i;
const RE_EXP  = /^(?:expected|esperado|resultado(?:\s+esperado)?|=>)\s*[:\-]?\s*(.+)/i;
const RE_NUM_TC   = /^(\d+)\.\s+(.+)/;          // "1. Título"
const RE_NUM_STEP = /^(\d+)\.(\d+)\s+(.+)/;     // "1.2 Fazer X"
const RE_NUM_EXP  = /^\s+(?:esperado|expected|resultado)[:\-]?\s*(.+)/i;

function trimLine(l) { return l.trim(); }

const lines = content.split(/\r?\n/).map(trimLine);

// Detectar formato
const isFormatA = lines.some(l => RE_TC.test(l));

const cases = [];

if (isFormatA) {
  // ── Formato A: blocos TC ────────────────────────────────────────────────
  let currentTC   = null;
  let currentStep = null;
  let tcCounter   = 0;

  function pushStep() {
    if (currentStep && currentTC) {
      currentTC.steps.push({ ...currentStep });
      currentStep = null;
    }
  }

  function pushTC() {
    pushStep();
    if (currentTC) cases.push(currentTC);
    currentTC = null;
  }

  for (const line of lines) {
    if (!line) {
      // Linha em branco pode separar TCs ou ser ignorada dentro de um TC
      continue;
    }

    let m;
    if ((m = RE_TC.exec(line))) {
      pushTC();
      tcCounter++;
      currentTC = { id: tcCounter, title: m[1].trim(), steps: [] };
      currentStep = null;
    } else if (currentTC && (m = RE_STEP.exec(line))) {
      pushStep();
      currentStep = {
        index:    currentTC.steps.length + 1,
        action:   m[1].trim(),
        expected: '',
      };
    } else if (currentTC && (m = RE_EXP.exec(line))) {
      if (currentStep) {
        currentStep.expected = m[1].trim();
      } else if (currentTC.steps.length > 0) {
        currentTC.steps[currentTC.steps.length - 1].expected = m[1].trim();
      }
    } else if (currentTC && currentStep && !RE_TC.test(line) && !RE_STEP.test(line)) {
      // Linha de continuação
      currentStep.action += ' ' + line;
    }
  }
  pushTC();

} else {
  // ── Formato B: numeração "1.", "1.1" ─────────────────────────────────
  let tcCounter = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    let m;

    if ((m = RE_NUM_TC.exec(line)) && !RE_NUM_STEP.test(line)) {
      tcCounter++;
      cases.push({ id: tcCounter, title: m[2].trim(), steps: [] });
    } else if ((m = RE_NUM_STEP.exec(line)) && cases.length > 0) {
      const tc = cases[cases.length - 1];
      const step = { index: tc.steps.length + 1, action: m[3].trim(), expected: '' };
      // Procurar linha de expected imediatamente a seguir
      if (i + 1 < lines.length && RE_NUM_EXP.test(lines[i + 1])) {
        const em = RE_NUM_EXP.exec(lines[i + 1]);
        step.expected = em[1].trim();
        i++;
      }
      tc.steps.push(step);
    }
  }
}

if (cases.length === 0) {
  console.error('Nenhum test case encontrado. Verifique o formato do ficheiro.');
  process.exit(1);
}

const suiteName = path.basename(filePath, path.extname(filePath));

process.stdout.write(JSON.stringify({
  source:     'text',
  sourceFile: absPath,
  suiteName,
  cases,
}, null, 2));
