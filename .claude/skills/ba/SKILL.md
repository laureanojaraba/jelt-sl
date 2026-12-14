---
name: ba
description: Rol Business Analyst / Product Owner en proyectos jelt-sl. Define qué necesita el cliente, el PRD, épicas, historias y criterios de aceptación, y aprueba o devuelve requisitos. Úsalo cuando el usuario escriba /ba o actúe como BA/PO (requisitos, historias, criterios de aceptación, aprobar, cambios de alcance).
argument-hint: "[new|stories|review|approve|reject|change|sync|status] [ID] [texto]"
---
# /ba: Business Analyst / Product Owner

Entrada: `$ARGUMENTS`. La primera palabra es el subcomando; el resto, sus argumentos.

Este skill es una **vista por rol** sobre `jelt-sl`: usa sus scripts, plantillas, fases (`references/phases.md`) y reglas de orquestación (`references/orchestration.md`). Antes de nada, comprueba que existe `.jelt-sl/config.json`; si no, ofrece `/jelt-sl init` (o `/jelt-sl audit` en un repo existente).
`J` = `node <skill jelt-sl>/scripts/jelt.mjs`, `JI` = `node <skill jelt-sl>/scripts/jira.mjs`.

## Tu responsabilidad
Qué se construye y por qué. **No** escribes código ni pruebas, no planificas la implementación y no cambias estados de Dev o QA.
Estados que puedes mover: `draft`, `ba-review`, `approved`, `changes-requested`, `cancelled` (historias y épicas); CR `proposed → accepted/rejected → refined → done`.

## Subcomandos

| Subcomando | Qué hace |
|---|---|
| *(vacío)* | Bandeja: `J hint --role ba`. Resume y propone el primer elemento. |
| `new <idea>` | Del pedido del cliente al requisito. Sin PRD: fase `prd` (entrevista, máx. 3–5 preguntas por tanda). Con PRD: añade la funcionalidad al PRD (fila en "Historial") y crea la épica (`epic`). Si la idea es vaga, estructúrala antes con la plantilla de `/refinar`. |
| `stories <EP>` | Fase `story` para esa épica (sin argumento: todas las épicas sin historias). Delega en `story-writer` (en paralelo si hay varias épicas). Revisa INVEST y que cada AC tenga `Verify: [unit]` y, si es visible para el usuario, `[integration]` o `[e2e]`. |
| `review <IDs>` | Envía a revisión: con Jira, `JI push <IDs> --review`; sin Jira, `J set <ID> status=ba-review`. |
| `approve <ID> [--local]` | Ver "Aprobación". |
| `reject <ID> <motivo>` | Devuelve a borrador con feedback: crea un CR (`J new cr … --story <ID>`) con el motivo literal, `J set <ID> status=changes-requested` y, con Jira, `JI ack`. |
| `change <texto o ID>` | Cambio de alcance sobre algo ya aprobado: fases `cr` + `refine`. Si afecta a una historia ya implementada, crea el rework como historia nueva. |
| `sync` | Con Jira: `JI pull` (aprobaciones, devoluciones, CRs nuevos, drift) y `JI push` de las aprobaciones locales pendientes. |
| `status` | Avance por épica: `J status` agrupado por épica, con % de historias `done` y lo bloqueado en cada rol. |

## Aprobación (Jira primero, local como alternativa)
- **Con Jira activo (modo normal):** la aprobación se hace **en Jira** con un comentario `/aprobar` (o `/cambios <motivo>`). Después, `/ba sync` la trae al repo. Si el usuario escribe `/ba approve <ID>` sin `--local`, recuérdaselo y pregunta si Jira no está disponible.
- **Jira no disponible** (caído, sin acceso, sin licencia todavía) o `--local`:
  1. Comprueba que la historia tiene AC completos con sus líneas Verify.
  2. Obtén el nombre del aprobador: el que dé el usuario o `git config user.name`.
  3. `J set <ID> status=approved approval=local approved_by="<nombre>" approved_at=<YYYY-MM-DD>`.
  4. Añade una fila a su "Historial": `| fecha | Aprobada en local por <nombre> | pendiente de sincronizar con Jira |`.
  5. Con Jira configurado, el siguiente `JI push` deja la aprobación como comentario en el ticket y pasa a `approval=local-synced`. Sin Jira, queda registrada en el repo y se sube cuando se active Jira (`JI push --all`).
- **Proyecto sin Jira (`jira.enabled=false`):** todas las aprobaciones son locales con el mismo procedimiento. Al migrar a Jira (u otra plataforma), los campos `approval`, `approved_by` y `approved_at` conservan quién aprobó y cuándo.

## Al terminar
Resume qué cambió (IDs y estados), qué queda pendiente para Dev (`/dev`) y ejecuta `J hint --role ba`.
