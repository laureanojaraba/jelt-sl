# Orquestación de jelt-sl con subagentes

jelt-sl funciona como **orquestador**: lleva el proceso, los estados y Jira. El trabajo pesado (investigar, implementar, probar, revisar) lo delega en subagentes con contexto propio. Así la conversación principal no se llena de código y las partes independientes avanzan en paralelo.

Léelo antes de la primera fase que delegue en la sesión.

## Contenido
1. Reglas del orquestador · 2. Qué agente usa cada fase · 3. Prompts de traspaso · 4. Lotes en paralelo · 5. Si no hay agentes

---

## 1. Reglas del orquestador (obligatorias)

1. **Solo el orquestador ejecuta `jelt.mjs` y `jira.mjs`.** Los subagentes no cambian estados ni hablan con Jira: editan código o documentos y devuelven un informe. Así se evitan IDs duplicados (`new` calcula el siguiente ID leyendo el disco y dos agentes a la vez obtendrían el mismo) y estados incoherentes.
2. **Crea los artefactos antes de delegar.** Si varios agentes van a escribir historias o planes, ejecuta antes todos los `jelt.mjs new` uno a uno y pasa a cada agente la ruta del archivo que debe rellenar.
3. **Los subagentes no ven esta conversación.** Cada prompt de traspaso debe incluir todo lo necesario: rutas de los artefactos, el texto relevante (AC, plan, contratos), su área y lo que no debe tocar. Usa las plantillas de §3.
4. **Áreas sin solapamiento.** Dos agentes en paralelo nunca editan el mismo archivo. Reparte por el "Repository map" de CLAUDE.md o por artefacto.
5. **El orquestador decide y registra.** Con los informes, el orquestador actualiza estados (`jelt.mjs set`), el historial de los artefactos y Jira.
6. **Bucles con límite.** Verificar → corregir como máximo 3 vueltas. Después se detiene y explica al usuario qué falla.
7. **Los puntos de control humanos se mantienen:** aprobación del BA (`requireBaApproval`), aprobación del plan por el usuario y decisión sobre CRs ambiguos.

## 2. Qué agente usa cada fase

| Fase | Agente(s) | Paralelo | El orquestador hace |
|---|---|---|---|
| `audit` | `Explore` × módulo (solo en repos grandes) | Sí | Ejecuta `audit.mjs`, reparte los módulos y redacta la Interpretación |
| `prd` brownfield | `Explore` × módulo | Sí | Entrevista, confirma con el usuario y escribe el PRD |
| `story` (varias épicas) | `story-writer` × épica | Sí | Crea antes los archivos con `new`; revisa INVEST y Verify |
| `test-spec` | `story-writer` × épica (modo QA) | Sí | Crea antes los archivos QA |
| `plan` | `planner` | — (1 por historia) | Crea el archivo PLAN, aprueba con el usuario y hace `set planned` |
| `implement` | `implementer` × área del plan | Sí | Rama, estados, Jira y la resolución de "pendiente fuera de mi área" |
| `verify` / `/dev deliver` | `test-runner` (solo `[unit]`) + `code-reviewer` | Sí | `set verifying` y entrega a QA |
| `/qa test` | `qa-engineer` (`[integration]`/`[e2e]`) + `test-runner` (regresión `[unit]`) | Sí | Propone approve o reject; el usuario decide |
| `review` | `code-reviewer` (sin contexto de la implementación) | — | Crea el REV, el veredicto y los bugs o historias de los hallazgos 🔴 |
| `bug` | `Explore` × hipótesis → `implementer` | Sí (hipótesis) | Triage, test de regresión, estados |
| `ba-sync`, `cr`, `refine`, `reconcile`, `init`, `ba-review` | — (no delegar) | — | Son de decisión y estado: las hace el orquestador |

Los agentes `planner`, `implementer`, `test-runner`, `code-reviewer`, `story-writer` y `qa-engineer` están en `.claude/agents/`. `Explore` es un agente incorporado de Claude Code.

## 3. Prompts de traspaso

Copia la plantilla, rellena los `<...>` con contenido real (no con referencias a "lo de arriba") y lanza el agente.

### 3.1 story-writer (una épica)
```
Proyecto jelt-sl. Idioma de los documentos: <config.language>.
Tu épica: <EP-xxx> — <título>. Archivo: <ruta del EP>.
Contexto: lee <ruta prd.md>, <ruta personas.md> y el archivo de la épica.
Archivos ya creados que debes RELLENAR (no crees otros, no cambies id/status/jira del frontmatter):
- <HU-xxx>: <ruta> — <título previsto>
- <HU-yyy>: <ruta> — <título previsto>
Runner de tests del proyecto (para las líneas Verify): <comando de CLAUDE.md o del TRD>.
Si la épica necesita más historias de las creadas, NO las crees: proponlas en tu informe.
```

### 3.2 planner (una historia)
```
Proyecto jelt-sl. Planifica la historia <HU-xxx> (estado: <status>).
Historia: <ruta>. Léela completa: los AC y las líneas Verify son el contrato.
Contexto técnico: <ruta trd.md> y CLAUDE.md.
Archivo de plan ya creado que debes RELLENAR siguiendo su plantilla: <ruta PLAN-xxx>.
Reglas: un paso TDD por AC; reparte por áreas sin archivos compartidos; contratos compartidos explícitos.
No edites ningún otro archivo.
```

### 3.3 implementer (un área)
```
Proyecto jelt-sl. Historia <HU-xxx> en la rama <feat/HU-xxx-slug> (ya creada, no cambies de rama).
Tu ÁREA: <nombre>. Solo puedes modificar: <carpetas/archivos>.
Otros agentes trabajan en paralelo en: <otras áreas y sus carpetas>. No las toques.
Tarea del plan (copiada del PLAN-xxx):
<pega la sección "Área: <nombre>" completa>
Contratos compartidos (respétalos al pie de la letra):
<pega la sección completa>
AC que cubre tu área, con su línea Verify:
<pega los AC>
Método: TDD por AC (rojo → verde → refactor). No hagas commit. No ejecutes jelt.mjs ni jira.mjs.
```

### 3.4 test-runner (verify)
```
Proyecto jelt-sl. Verifica la historia <HU-xxx>.
Ejecuta EN ORDEN estas líneas Verify (una por AC) y reporta cada una por separado:
- AC1: <comando>
- AC2: <comando>
Después ejecuta la suite afectada: <comando o alcance>.
En tu informe añade una tabla "AC | Verify | Resultado".
```

### 3.7 qa-engineer (prueba de una entrega)
```
Proyecto jelt-sl. Prueba la historia <HU-xxx> (estado: verifying), entregada por Dev en la rama <rama>.
Historia: <ruta>. AC literales con sus líneas Verify de tipo [integration]/[e2e]:
<pega los AC>
Tipo de prueba pedido: <integration | e2e | ambos>.
Carpetas de pruebas y herramienta (de CLAUDE.md): <carpetas> · <Playwright/Cypress/…> · comando <…>.
Cómo levantar el entorno o los datos de prueba (de la entrega de Dev): <…>.
No modifiques código de producción. Reporta los defectos con pasos para reproducirlos.
```

### 3.5 code-reviewer (review de épica)
```
Proyecto jelt-sl. Revisa la épica <EP-xxx> como revisor independiente: no participaste en la implementación.
Diff a revisar: <git diff <integrationBranch>...HEAD | lista de commits | lista de PRs>.
Historias de la épica (lee sus AC): <rutas HU>.
Además de tu checklist, rellena la cobertura de AC: para cada historia, qué AC tienen un test que de verdad comprueba lo que dicen.
```

### 3.6 Explore (audit, prd brownfield o hipótesis de bug)
```
Investiga SOLO <módulo/carpeta | hipótesis>. No edites nada.
Pregunta: <qué necesito saber>.
Devuelve: hechos con archivo:línea, sin opiniones generales; máximo <N> líneas.
```

## 4. Lotes en paralelo

- **Historias de varias épicas** (`story`): un `story-writer` por épica, todos en el mismo mensaje.
- **Planes de varias historias** (`plan`): un `planner` por historia, en paralelo. Son de solo lectura salvo su propio archivo PLAN.
- **Implementar varias historias a la vez:** solo si son independientes (no comparten archivos) y el usuario lo pide. Cada historia necesita su rama, así que cada una va en un **git worktree** propio:
  ```
  git worktree add ../<repo>-HU-001 -b feat/HU-001-<slug> <integrationBranch>
  ```
  Lanza los `implementer` indicando a cada uno la ruta absoluta de su worktree. Si tu versión de Claude Code permite aislar un subagente en un worktree, puedes usar esa opción. El orquestador sigue llevando los estados y Jira desde el repo principal. Al terminar, `git worktree remove` cada worktree.

## 5. Si no hay agentes

Si `.claude/agents/` no tiene los agentes de la tabla, o el usuario prefiere no delegar, ejecuta la fase tú mismo siguiendo `phases.md`. El proceso y los estados son los mismos; solo cambia quién hace el trabajo.
