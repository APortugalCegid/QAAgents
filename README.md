# qa-tools

> **Manual completo de instalação e primeira utilização: [MANUAL.html](MANUAL.html)**

Plugin do Claude Code com dois agentes de QA:

| Comando | Para quê |
|---|---|
| `/qa` | Análise especializada de um artefacto (17 agentes: functional, security, wcag, usability, …). `/qa ?` lista-os. |
| `/uivalidate` | Executa uma checklist de validação de formulário (fonte ADO, Excel, TXT ou PDF) no browser e gera relatório com evidências. `/uivalidate ?` mostra os parâmetros. |

## Instalação (uma vez por máquina)

**Pré-requisitos:** Claude Code, Node.js 18+ (LTS) e Google Chrome.

1. No Claude Code:
   ```
   /plugin marketplace add APortugalCegid/QAAgents
   /plugin install qa-tools@qa-tools-marketplace
   ```
2. Num PowerShell, preparar a máquina (instala dependências e cria o atalho do Chrome):
   ```powershell
   powershell -ExecutionPolicy Bypass -File "$env:USERPROFILE\.claude\plugins\marketplaces\qa-tools-marketplace\plugins\qa-tools\setup\setup-qa.ps1"
   ```
   > Se o caminho acima não existir, o `/plugin` mostra onde o plugin ficou instalado; o script está em `setup\setup-qa.ps1`.
3. Abrir o atalho **Chrome QA (debug)** do ambiente de trabalho e iniciar sessão no Azure DevOps (fica guardado nesse perfil).

## Utilização

```
/qa security,wcag
/uivalidate plan=1603424 suite=Sales
/uivalidate fonte=excel ficheiro=meus-tcs.xlsx url=http://127.0.0.1:5500
```

Resultados em `%USERPROFILE%\qa-tools\runs\` (corridas) e `%USERPROFILE%\qa-tools\reports\` (relatórios `/qa ...,html`).

## Atualização

```
/plugin marketplace update qa-tools-marketplace
/plugin update qa-tools@qa-tools-marketplace
```

## Regras

- O `/uivalidate` **nunca publica no ADO** sem confirmação explícita.
- O agente produz evidência; a decisão de qualidade é do tester.
- Credenciais ficam no perfil do Chrome QA; nunca passam pelo agente.

## Para quem mantém o plugin

- Cada agente do `/qa` tem o seu ficheiro em `plugins/qa-tools/commands/agents/{id}.md` (fonte única). O `/qa` lê apenas os agentes pedidos. Para ajustar ou acrescentar um agente, editar/criar esse ficheiro e acrescentá-lo à tabela do `/qa ?` em `commands/qa.md`.
- Os comandos e agentes estão em inglês; este README está em português.

Passos de publicação:

1. Editar ficheiros em `plugins/qa-tools/`.
2. Subir `version` em `plugins/qa-tools/.claude-plugin/plugin.json` (sem isto os testers não recebem a atualização).
3. Commit e push.
