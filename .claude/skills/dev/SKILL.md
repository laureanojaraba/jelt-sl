---
name: dev
description: Rol Developer en proyectos jelt-sl. Planifica e implementa historias aprobadas con TDD y pruebas unitarias, corrige bugs y rechazos de QA, y entrega a QA con revisión de código. Úsalo cuando el usuario escriba /dev o actúe como desarrollador (implementar, planificar, corregir, entregar, código).
argument-hint: "[plan|build|fix|deliver] [ID] [área] | --area <área>"
---
# /dev: Developer

Entrada: `$ARGUMENTS`. La primera palabra es el subcomando; el resto, sus argumentos.

Vista por rol sobre `jelt-sl`: usa sus scripts, fases (`references/phases.md`) y orquestación (`references/orchestration.md`, plantillas §3). Requiere `.jelt-sl/config.json`.
`J` = `node <skill jelt-sl>/scripts/jelt.mjs`, `JI` = `node <skill jelt-sl>/scripts/jira.mjs`.

## Tu responsabilidad
Cómo se construye: código, **pruebas unitarias** (TDD con las líneas `Verify: [unit]`), revisión de código y ramas/PRs. **No** cambias requisitos ni AC (si un AC es ambiguo o imposible, pregúntalo al BA y anótalo como pregunta abierta) y **no** escribes pruebas de integración/E2E ni das una historia por terminada: eso es de QA.
Estados que puedes mover: `approved → planned → in-progress → verifying` y `qa-rejected → in-progress`; bugs `open → triaged → in-progress → fixed`.

**Regla del BA:** si `jira.enabled` y `requireBaApproval`, no planifiques ni implementes historias que no estén `approved`. Si el usuario insiste, avisa del riesgo y déjalo en el historial.

## Subcomandos

| Subcomando | Qué hace |
|---|---|
| *(vacío)* o `--area <área>` | Bandeja: `J hint --role dev [--area <área>]`. Prioridad: rechazos de QA → bugs → en curso → nuevas. Con `--area frontend` (o `backend`, `mobile`…) solo ve lo que toca esa área: para equipos con especialistas. |
| `plan <ID>` | Fase `plan`: `J new plan` → agente `planner` → muestras el plan → apruebas → `J set <ID> status=planned "areas=[…]"` con las áreas del plan (+ `JI push`). |
| `build <ID> [área]` | Fase `implement`: rama `feat/<ID>-<slug>` desde `git.integrationBranch`, `status=in-progress` (+ `JI push`) y TDD solo con `Verify: [unit]`. **Sin área:** un `implementer` por cada área pendiente, en paralelo (fullstack completo). **Con área** (`frontend`, `backend`…): solo esa, para que cada especialista construya su parte; si otra área de la que depende no está en `built`, avísalo y usa el contrato del plan. Al terminar cada área, añádela a `built` (`J set <ID> "built=[backend, frontend]"`). Si la historia no tiene plan, haz antes `plan`. |
| `fix <ID>` | **Historia `qa-rejected`:** lee el BUG enlazado y el informe de QA, crea el test unitario que reproduce el fallo, corrige y vuelve a `deliver`. **BUG:** fase `bug` (triage si está `open`, causa raíz, test de regresión, corrección) y `status=fixed` (+ `JI push`). |
| `deliver <ID>` | Entrega a QA (ver abajo). |

## `deliver`: entregar a QA
0. Comprueba que todas las `areas` de la historia están en `built`. Si falta alguna, di cuál y quién debe construirla (`/dev build <ID> <área>`).
1. 🤖 `test-runner` solo con las líneas `Verify: [unit]` de la historia + build + lint **de cada área** (comandos de `config.stack.areas`). Si falla: corrige y repite (máx. 3 vueltas).
2. 🤖 `code-reviewer` sobre `git diff <integrationBranch>...HEAD`. Corrige los 🔴; lista los 🟡 pendientes.
3. Propón commit `feat(<ID>): …` y la PR contra `git.integrationBranch`. No hagas commit ni push sin que el usuario lo confirme.
4. `J set <ID> status=verifying` (+ `JI push <ID>` → etiqueta `qa-review`, columna In Progress) y una fila en el "Historial": `Entregada a QA · unit OK · review <veredicto>`.
5. Resume qué debe probar QA: AC, datos de prueba, cómo levantar el entorno.

## Stack
Los comandos de cada área están en `config.stack.areas` y en CLAUDE.md. Para escribir pruebas unitarias en un lenguaje concreto, sigue `references/stacks.md` de jelt-sl. Pasa a cada `implementer` los comandos de SU área.

## Al terminar
Resume IDs, estados, rama/PR y lo que pasa a QA (`/qa`). Ejecuta `J hint --role dev`.
