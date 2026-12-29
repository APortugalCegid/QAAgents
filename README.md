# qa-tools

> **Manual completo de instalação e primeira utilização: [MANUAL.html](MANUAL.html)**

Plugin do Claude Code com dois agentes de QA:

| Comando | Para quê |
|---|---|
| `/qa` | Análise especializada de um artefacto (16 agentes: functional, business, security, wcag, usability, …; `/qa` sem argumentos mostra um menu; `/qa default` corre os agentes por omissão definidos pela equipa de qualidade no editor). `/qa ?` lista-os. |
| `/uivalidate` | Executa uma checklist de validação de formulário (fonte ADO, Excel, TXT ou PDF) no browser e gera relatório com evidências. `/uivalidate ?` mostra os parâmetros. |

## Instalação

**Pré-requisitos:** Claude Code e Google Chrome. O Node.js é instalado, se faltar, na primeira utilização do `/uivalidate`.

1. **Instalar o plugin.**
   - **Pela aplicação (recomendado):** abrir a gestão de plugins (ecrã "Your plugins"), abrir a gestão de marketplaces e adicionar `APortugalCegid/QAAgents`; depois adicionar o plugin `qa-tools` a partir desse marketplace e abrir uma sessão nova.
   - **Por comandos**, no Claude Code ou no terminal:
     ```
     /plugin marketplace add APortugalCegid/QAAgents
     /plugin install qa-tools@qa-tools-marketplace
     ```
2. **Usar o `/qa`:** funciona logo, sem mais preparação.
3. **Usar o `/uivalidate`:** na primeira vez deteta o que falta (Node.js, dependências, atalho do Chrome QA) e pergunta se pode preparar a máquina. Aceitar e, no atalho **Chrome QA (debug)**, iniciar sessão no Azure DevOps (uma vez).

Alternativa manual à preparação automática (PowerShell):
```powershell
Get-ChildItem "$env:USERPROFILE\.claude\plugins" -Recurse -Filter setup-qa.ps1 | Select-Object -ExpandProperty FullName
```
Correr o script encontrado com `powershell -ExecutionPolicy Bypass -File "<caminho>"`.

## Utilização

```
/qa security,wcag
/uivalidate plan=12345 suite=Sales
/uivalidate fonte=excel ficheiro=meus-tcs.xlsx url=http://127.0.0.1:5500
```

Resultados em `%USERPROFILE%\qa-tools\runs\` (corridas) e `%USERPROFILE%\qa-tools\reports\` (relatórios `/qa ...,html`).

## Atualização

1. No Claude Code, escrever `/plugin` (abre o gestor de plugins).
2. Atualizar o marketplace `qa-tools-marketplace` e depois o plugin `qa-tools` (deve passar a mostrar a versão mais recente).
3. Reiniciar o Claude Code.

Se o gestor não oferecer a opção de atualizar, remover e voltar a instalar (os dados em `%USERPROFILE%\qa-tools` não são afetados):

```
/plugin uninstall qa-tools@qa-tools-marketplace
/plugin install qa-tools@qa-tools-marketplace
```

## Regras

- O `/uivalidate` **nunca publica no ADO** sem confirmação explícita.
- O agente produz evidência; a decisão de qualidade é do tester.
- Credenciais ficam no perfil do Chrome QA; nunca passam pelo agente.

## Para quem mantém o plugin

- Cada agente do `/qa` tem o seu ficheiro em `plugins/qa-tools/agent-definitions/{id}.md` (fonte única). O `/qa` lê apenas os agentes pedidos. Para ajustar ou acrescentar um agente, editar/criar esse ficheiro (não aparece como comando no menu) e acrescentá-lo à tabela do `/qa ?` em `commands/qa.md`.
- **Editor de agentes:** abrir `tools/qualitycheck-editor.html` no Chrome ou Edge, clicar em *Open plugin folder* e escolher `plugins/qa-tools` (ou a raiz do repositório). Permite editar cada agente, ligá-lo/desligá-lo (atualiza a linha `Empty` do `qa.md`) e gravar diretamente nos ficheiros do plugin. Depois de gravar: subir a versão no `plugin.json`, commit e push. O editor guarda a chave da OpenAI (opcional, para a melhoria por IA) só no browser de quem a introduz.
- Os comandos e agentes estão em inglês; este README está em português.

Passos de publicação:

1. Editar ficheiros em `plugins/qa-tools/`.
2. Subir `version` em `plugins/qa-tools/.claude-plugin/plugin.json` (sem isto os testers não recebem a atualização).
3. Commit e push.
