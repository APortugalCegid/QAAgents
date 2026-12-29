#!/usr/bin/env node
/**
 * from-excel.js — Converte ficheiro Excel em formato interno de test cases
 *
 * Uso:
 *   node from-excel.js <ficheiro.xlsx> [nome-da-sheet]
 *
 * Formato esperado da sheet (colunas obrigatórias, ordem livre):
 *   TC_ID | TC_Titulo | Step | Acao | Resultado_Esperado
 *
 *   - TC_ID          : identificador único do test case (numérico ou texto)
 *   - TC_Titulo      : título do test case
 *   - Step           : número do step (1, 2, 3...)
 *   - Acao           : descrição da acção
 *   - Resultado_Esperado : resultado esperado após a acção
 *
 * Aliases aceites (case-insensitive, com/sem espaços/underscores):
 *   TC_ID        → id, tcid, tc id, test case id
 *   TC_Titulo    → titulo, title, nome, name, test case
 *   Step         → step, passo, nº, no, #
 *   Acao         → acao, acção, action, fazer, do
 *   Resultado_Esperado → resultado, expected, resultado esperado, resultado_esperado
 *
 * Output (stdout): JSON no formato interno { suiteId, suiteName, cases[] }
 */

'use strict';

const path = require('path');
const XLSX = require('xlsx');

// ── aliases de colunas ─────────────────────────────────────────────────────
const ALIASES = {
  id:       ['tc_id', 'tcid', 'tc id', 'id', 'test case id', 'caseid'],
  title:    ['tc_titulo', 'titulo', 'title', 'nome', 'name', 'test case', 'tc_title'],
  step:     ['step', 'passo', 'nº', 'no', '#', 'step_no', 'step no'],
  action:   ['acao', 'acção', 'action', 'fazer', 'do', 'tc_acao', 'acção/fazer'],
  expected: ['resultado_esperado', 'resultado esperado', 'expected', 'resultado', 'esperado', 'resultado_esperado'],
};

function normalise(s) {
  return String(s ?? '').toLowerCase().trim().replace(/[\s_]+/g, ' ');
}

function matchAlias(header, field) {
  const n = normalise(header);
  return ALIASES[field].some(a => n === a || n.startsWith(a));
}

function findCol(headers, field) {
  const idx = headers.findIndex(h => matchAlias(h, field));
  if (idx === -1) throw new Error(
    `Coluna obrigatória não encontrada: "${field}". ` +
    `Aliases aceites: ${ALIASES[field].join(', ')}`
  );
  return idx;
}

// ── main ───────────────────────────────────────────────────────────────────
const [,, filePath, sheetArg] = process.argv;

if (!filePath) {
  console.error('Uso: node from-excel.js <ficheiro.xlsx> [nome-da-sheet]');
  process.exit(1);
}

const absPath = path.resolve(filePath);
let wb;
try {
  wb = XLSX.readFile(absPath);
} catch (e) {
  console.error(`Erro ao ler ficheiro: ${e.message}`);
  process.exit(1);
}

const sheetName = sheetArg || wb.SheetNames[0];
if (!wb.Sheets[sheetName]) {
  console.error(`Sheet "${sheetName}" não encontrada. Sheets disponíveis: ${wb.SheetNames.join(', ')}`);
  process.exit(1);
}

const rows = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { header: 1, defval: '' });

if (rows.length < 2) {
  console.error('A sheet tem menos de 2 linhas (cabeçalho + pelo menos 1 linha de dados).');
  process.exit(1);
}

const headers = rows[0].map(String);
let colId, colTitle, colStep, colAction, colExpected;
try {
  colId       = findCol(headers, 'id');
  colTitle    = findCol(headers, 'title');
  colStep     = findCol(headers, 'step');
  colAction   = findCol(headers, 'action');
  colExpected = findCol(headers, 'expected');
} catch (e) {
  console.error(e.message);
  process.exit(1);
}

// Agrupar linhas por TC_ID
const tcMap = new Map();
for (let i = 1; i < rows.length; i++) {
  const row = rows[i];
  const rawId = String(row[colId] ?? '').trim();
  if (!rawId) continue;                     // linha vazia → ignorar

  const id    = isNaN(rawId) ? rawId : Number(rawId);
  const title = String(row[colTitle] ?? '').trim();
  const step  = parseInt(row[colStep], 10) || (tcMap.has(id) ? tcMap.get(id).steps.length + 1 : 1);
  const action   = String(row[colAction]   ?? '').trim();
  const expected = String(row[colExpected] ?? '').trim();

  if (!tcMap.has(id)) {
    tcMap.set(id, { id, title, steps: [] });
  } else if (title && !tcMap.get(id).title) {
    tcMap.get(id).title = title;
  }

  tcMap.get(id).steps.push({ index: step, action, expected });
}

// Ordenar steps por index
for (const tc of tcMap.values()) {
  tc.steps.sort((a, b) => a.index - b.index);
}

const suiteName = path.basename(filePath, path.extname(filePath));

const output = {
  source:    'excel',
  sourceFile: absPath,
  suiteName,
  cases: [...tcMap.values()],
};

process.stdout.write(JSON.stringify(output, null, 2));
