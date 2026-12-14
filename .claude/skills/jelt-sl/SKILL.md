---
name: jelt-sl
description: Ciclo de vida de desarrollo (SDLC) completo y reutilizable para cualquier proyecto nuevo o existente, en cualquier lenguaje (PHP, Python, JS/TS, .NET, Java, Go, Ruby, Dart, Rust…) y de tipo frontend, backend, fullstack o móvil (con auditoría de repos e importación de tickets de Jira), con documentos versionados en el repo (PRD, TRD, personas, épicas, historias, change requests, bugs, test-specs, planes, revisiones) e integración bidireccional con Jira para que un Business Analyst revise, apruebe o devuelva tickets con feedback. Úsalo siempre que el usuario escriba /jelt-sl, mencione jelt o jelt-sl, quiera arrancar un proyecto nuevo "con proceso", escribir o refinar requisitos/PRD/historias de usuario/criterios de aceptación, planificar o implementar una historia, procesar feedback o change requests del BA, sincronizar tickets con Jira, triar bugs, o pregunte "¿cuál es el siguiente paso?" en un proyecto que tenga carpeta .jelt-sl/.
---

# jelt-sl — SDLC con revisión de Business Analyst

jelt-sl convierte una idea en software siguiendo un flujo trazable: **requisitos → historias → revisión del BA en Jira → plan → código con TDD → verificación → revisión**. Todo vive como Markdown en el repo (fuente de verdad) y Jira es la ventana del BA.

La razón de este diseño: el BA no lee el repo, y el código no debería construirse sobre requisitos que nadie de negocio validó. Por eso las historias pasan por Jira antes de implementarse, y cada devolución del BA se convierte en un Change Request (CR) trazable en lugar de un cambio silencioso.

## Herramientas

Cuatro scripts sin dependencias. Ejecútalos desde la raíz del proyecto.

**Node 18+ es una herramienta del skill, no un requisito del proyecto:** el proyecto puede estar en cualquier lenguaje y no necesita Node. Solo hace falta Node instalado en la máquina de quien usa el skill, como hace falta git. Si `node --version` falla, ver "Sin Node" al final.

`<skill>` es el directorio de este SKILL.md: `.claude/skills/jelt-sl` si el skill está en el repo, o `~/.claude/skills/jelt-sl` si está instalado para el usuario. Compruébalo una vez por sesión (por ejemplo, `ls .claude/skills/jelt-sl/scripts`) y usa esa ruta en todos los comandos.

| Script | Para qué |
|---|---|
| `node <skill>/scripts/jelt.mjs init\|status\|hint\|new\|set` | Crear proyecto, ver estado, siguiente paso, crear artefactos con ID y plantilla, cambiar frontmatter |
| `node <skill>/scripts/jira.mjs check\|push\|pull\|import\|ack\|transition\|comment` | Sincronizar con Jira e importar tickets existentes |
| `node <skill>/scripts/audit.mjs [ruta] [--out <md>] [--json]` | Auditoría de solo lectura de un repo existente (no requiere `init`) |
| `node <skill>/scripts/stack.mjs [ruta] [--write] [--claude-md] [--json]` | Detecta lenguaje, framework, tipo (frontend/backend/fullstack/móvil) y los comandos de build, lint y pruebas por área. `--write` lo guarda en `config.stack`; `--claude-md` genera las secciones Stack, Commands y Repository map de CLAUDE.md |

Usa siempre `jelt.mjs new` para crear artefactos (asigna el ID siguiente y aplica la plantilla) y luego edita el archivo creado. Usa `jelt.mjs set <ID> status=<estado>` para cambiar estados: así el historial y `hint` se mantienen coherentes.

## Multi-lenguaje y áreas

- **Stack:** `config.stack` (generado por `stack.mjs --write` en `init` o `audit`) guarda el tipo de proyecto y, por **área** (`backend`, `frontend`, `mobile`, o `backend-api`, `backend-worker`… si hay varias del mismo tipo), su carpeta, lenguaje, framework y comandos (`unit`, `integration`, `e2e`, `lint`, `build`, `unitOne`). CLAUDE.md muestra lo mismo de forma legible para los agentes. Si el usuario corrige un comando a mano en `config.stack`, marca esa área con `"manual": true` para que una nueva detección no lo pise.
- **Pruebas por stack:** `references/stacks.md` dice qué herramienta usar para unit, integration y e2e en cada lenguaje y cómo escribir las líneas Verify. Léelo al escribir AC (`story`), al planificar pruebas (`test-spec`) y cuando `stack.mjs` marque algo como "sin detectar".
- **Áreas por historia:** el plan asigna `areas: [backend, frontend]` a la historia. Dev puede construir por área (`/dev build HU-001 frontend`); `built: [...]` registra las áreas terminadas y `/dev deliver` exige que estén todas. La bandeja de Dev se filtra por área (`hint --role dev --area frontend`) para equipos con especialistas. Con Jira, cada historia lleva las etiquetas `area-<área>`.

## Roles: `/ba`, `/dev`, `/qa`

El trabajo se reparte en tres roles, cada uno con su skill y su bandeja (`jelt.mjs hint --role ba|dev|qa`). Cada rol solo mueve sus estados; el trabajo pasa de uno a otro por el estado de la historia:

| Rol | Skill | Hace | Estados que mueve |
|---|---|---|---|
| Business Analyst / Product Owner | `/ba` | PRD, épicas, historias, AC, aprobación, cambios | `draft`, `ba-review`, `approved`, `changes-requested`, `cancelled`; CRs |
| Developer | `/dev` | Plan, código, pruebas **unitarias**, revisión, PR | `planned`, `in-progress`, `verifying`; bugs hasta `fixed` |
| Quality Assurance | `/qa` | Plan de pruebas, pruebas de **integración y E2E**, bugs, aprobación final | `done`, `qa-rejected`; bugs `verified`, `closed` |

```
/ba approve ─▶ approved ─▶ /dev plan ─▶ /dev build ─▶ /dev deliver ─▶ verifying ─▶ /qa test ─▶ /qa approve ─▶ done
                                             ▲                                          │
                                             └──────── /dev fix ◀── qa-rejected ◀── /qa reject
```

Cada AC lleva líneas `Verify:` etiquetadas: `[unit]` (Dev) y `[integration]` o `[e2e]` (QA).

Si el usuario invoca `/jelt-sl` directamente, puede hacer cualquier fase. Aun así, respeta la separación: avisa si alguien va a aprobar su propio código como QA, o a implementar una historia sin aprobar.

## Orquestación: jelt-sl dirige, los agentes ejecutan

En las fases con trabajo pesado (audit, prd brownfield, story, test-spec, plan, implement, verify, review, bug), jelt-sl actúa como **orquestador**: delega en subagentes (`planner`, `implementer`, `test-runner`, `code-reviewer`, `story-writer`, `qa-engineer`, `Explore`) y se queda con las decisiones, los estados y Jira. Las fases de decisión (ba-sync, cr, refine, reconcile) no se delegan.

Reglas que no se rompen:
1. **Solo el orquestador ejecuta `jelt.mjs` y `jira.mjs`.** Si varios agentes van a escribir artefactos, crea antes los archivos con `new`, uno a uno, para que los IDs no choquen.
2. **Cada subagente recibe un prompt de traspaso completo**: no ve esta conversación. Usa las plantillas de `references/orchestration.md` §3.
3. **Dos agentes en paralelo nunca tocan el mismo archivo**: reparte por las áreas del "Repository map" de CLAUDE.md.
4. **Verificar → corregir tiene un máximo de 3 vueltas.** Después te detienes y explicas qué falla.

Lee `references/orchestration.md` antes de la primera fase que delegue en la sesión. Si no hay agentes en `.claude/agents/`, haz el trabajo tú mismo: el proceso es el mismo.

## Relación con otros skills del kit

- `/refinar <pedido>` convierte una idea vaga en un pedido estructurado. En un proyecto jelt-sl, ese pedido (plantilla GOAL / WHERE / DETAILS / CONSTRAINTS / DONE WHEN) alimenta `story` (trabajo nuevo), `cr` (cambio a algo aprobado) o `bug`.
- `/feature` y `/bugfix` detectan `.jelt-sl/` y redirigen a este skill para que nada se construya fuera del proceso.
- `/review` sirve para una revisión rápida del diff en cualquier momento. La revisión formal de una épica es la fase `review` de este skill.

## Estructura en el proyecto

```
.jelt-sl/config.json        # nombre, idioma, perfil, config de Jira (versionado)
.jelt-sl/.env               # credenciales Jira (NO versionado)
.jelt-sl/state.json         # última sincronización (NO versionado)
jelt/prd.md trd.md personas.md
jelt/epicas/EP-001-*.md   historias/HU-001-*.md   cambios/CR-001-*.md   bugs/BUG-001-*.md
jelt/planes/PLAN-001-*.md   pruebas/QA-001-*.md   revisiones/REV-001-*.md
```

IDs: `EP` épica · `HU` historia de usuario · `CR` change request · `BUG` · `PLAN` · `QA` especificación de pruebas · `REV` revisión. La carpeta raíz se puede cambiar con `docsDir` en la config.

## Estados

- **Épica / Historia:** `draft → ba-review → approved → planned → in-progress → verifying → done` (también `changes-requested`, `qa-rejected`, `cancelled`). `verifying` significa "entregada por Dev, en manos de QA"; `qa-rejected` vuelve a Dev con un BUG enlazado.
- **CR:** `proposed → accepted → refined → done` o `rejected`
- **Bug:** `open → triaged → in-progress → fixed → verified → closed`

**Aprobación local:** cuando el BA aprueba sin Jira (Jira caído, sin acceso o proyecto sin Jira), la historia lleva `approval: local`, `approved_by` y `approved_at`. El siguiente `jira.mjs push` deja constancia en el ticket y la marca `approval: local-synced`. Así un proyecto puede empezar en local y pasar a Jira después sin perder quién aprobó qué.

Si `jira.enabled` y `requireBaApproval` son true, **no implementes una historia que no esté `approved`**. Si el usuario insiste, avisa del riesgo, deja constancia en el historial de la historia y continúa.

## Comandos

El usuario puede invocar `/jelt-sl <comando>` o pedirlo en lenguaje natural. Si no dice qué hacer, ejecuta `status` + `hint` y propón el siguiente paso.

| Comando | Fase | Detalle |
|---|---|---|
| `audit` | Diagnóstico (brownfield) | `audit.mjs --out jelt/auditoria-<fecha>.md` + interpretación: riesgos, deuda, recomendaciones |
| `init` | Arranque | `jelt.mjs init --name <n>`; pregunta idioma y perfil (`standard` o `lite`); ofrece configurar Jira |
| `jira-import` | Arranque (brownfield) | `jira.mjs import --dry-run`, confirmar y `import`; luego refinar lo importado |
| `status` / `hint` | Navegación | Resume el estado y sugiere el siguiente paso |
| `prd` | Especificación | Entrevista (greenfield) o extracción desde código (brownfield) |
| `trd` | Especificación técnica | Arquitectura, stack, integraciones, estrategia de tests, ADRs |
| `personas` | Usuarios | 2–4 personas, solo lo útil para escribir historias |
| `epic` | Descomposición | Épicas desde el PRD |
| `story` | Historias | Historias INVEST con AC Given/When/Then y línea `Verify:` |
| `ba-review` | Revisión BA | `jira.mjs push <IDs> --review` |
| `ba-sync` | Feedback BA | `jira.mjs pull` → aprobaciones, devoluciones → CRs, y columnas movidas a mano (drift) |
| `cr` / `refine` | Cambios | Registrar un CR y aplicarlo a PRD/épicas/historias |
| `bug` | Incidencias | Registrar, triar, corregir con test de regresión |
| `test-spec` | QA | Matriz AC → test por épica |
| `plan` | Diseño | Plan de implementación por historia |
| `implement` | Construcción | TDD guiado por los AC |
| `verify` | Calidad | Ejecuta las líneas `Verify:`; solo pasa a `done` si todas pasan |
| `review` | Revisión | Revisión de épica con hallazgos y veredicto |
| `reconcile` | Mantenimiento | Corrige estados incoherentes entre docs, código y Jira |

Las fases marcadas como delegables en `references/orchestration.md` §2 usan subagentes. Las instrucciones detalladas de cada fase están en `references/phases.md`. Léelo antes de ejecutar una fase por primera vez en la sesión. Para todo lo relacionado con Jira (configuración, convenciones para el BA, resolución de errores) lee `references/jira.md`.

## Repos existentes (brownfield)

Orden recomendado: `audit` → `init` → `prd` y `trd` brownfield (con la auditoría como base) → `jira-import` si el equipo ya usa Jira → refinar lo importado → seguir el ciclo normal con el trabajo nuevo. No documentes retroactivamente todo el sistema historia por historia: lo existente queda descrito en el PRD y el TRD, y el ciclo jelt-sl se aplica a lo que cambia.

## Perfil lite

Con `profile: lite` el flujo se reduce a PRD → historias → implement → verify: sin TRD, personas, test-spec ni review formal. Es útil para prototipos. La revisión del BA sigue aplicándose si Jira está activo.

## Principios

- **Pregunta, no inventes.** En PRD, TRD y CRs, si falta información de negocio, pregunta al usuario (máximo 3–5 preguntas por tanda) y registra lo no resuelto en "Preguntas abiertas".
- **Trazabilidad.** Todo cambio de requisitos actualiza la tabla "Historial" del artefacto y cita su origen (CR, clave Jira).
- **Idioma.** Escribe los documentos en `config.language`. El código, sus identificadores y comentarios van en inglés salvo que el proyecto ya use otra convención.
- **Pequeño y verificable.** Una historia debe poder implementarse y verificarse en una sesión. Si no, divídela.
- **Secretos fuera del repo.** Credenciales en `.jelt-sl/.env` o en el `.env` de la app, nunca en los documentos ni en Jira.
- **Muestra el progreso.** Al terminar cada fase, ejecuta `jelt.mjs hint` y di cuál es el siguiente paso.
- **Cierra cada fase con un resumen fijo:** qué se hizo (IDs), estados que cambiaron, qué queda pendiente del usuario o del BA, y el siguiente paso de `hint`.

## Sin Node

Si la máquina no tiene Node 18+, lo recomendable es instalarlo (es solo para el skill). Si no es posible:
- `new`, `set`, `status` y `hint` se pueden hacer a mano: crea el archivo desde `assets/templates/<tipo>.md` con el siguiente ID libre de su carpeta (rellena `{{id}}`, `{{title}}`, `{{date}}`…) y cambia el frontmatter editando el archivo. Respeta los mismos estados y el "Historial".
- `stack.mjs`: deduce el stack leyendo los manifiestos y usa `references/stacks.md` para los comandos.
- `jira.mjs` no tiene sustituto manual. Usa un conector de Jira si lo hay, o trabaja con aprobaciones locales y sincroniza cuando haya Node.
