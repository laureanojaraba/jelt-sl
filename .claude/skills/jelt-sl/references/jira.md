# Integración con Jira

## Contenido
1. Configuración · 2. Cómo se representa cada artefacto · 3. Guía para el BA · 4. Ciclo de feedback · 5. Errores frecuentes

## 1. Configuración

**Requisitos (lo hace el usuario; no los automatices):**
1. Una cuenta de Atlassian con correo **personal**. Un correo corporativo puede acabar como cuenta gestionada por la empresa.
2. Un proyecto **Scrum de tipo team-managed** con una clave corta (por ejemplo `FUT`). El plan Free admite hasta 10 usuarios.
3. Un API token, que se crea en https://id.atlassian.com/manage-profile/security/api-tokens.
4. El BA invitado al proyecto con su propio correo.

**En el repo:**
1. Copia `.jelt-sl/.env.example` como `.jelt-sl/.env` y pide al usuario que **él mismo** rellene `JIRA_API_TOKEN`. No le pidas que pegue el token en el chat. El `.env` ya está en `.gitignore`.
2. En `.jelt-sl/config.json` pon `jira.enabled: true`, `jira.projectKey` y `jira.baseUrl`.
3. Ejecuta `node <skill>/scripts/jira.mjs check`. Muestra si los tipos de issue configurados existen. Si alguno falta (por ejemplo `Bug` en algunos proyectos), ajusta `jira.issueTypes` a un tipo que sí exista.
4. Si los estados del tablero tienen otros nombres (por ejemplo "Por hacer", "En curso", "Listo"), ajusta `jira.statuses`.

## 2. Cómo se representa cada artefacto

| Local | Jira | Notas |
|---|---|---|
| Épica `EP-001` | Issue tipo `Epic` | Resumen `[EP-001] título` |
| Historia `HU-001` | `Story` hija de su épica (`parent`) | La descripción incluye los AC |
| Bug `BUG-001` | `Bug` | |
| CR `CR-001` | `Task` con la etiqueta `change-request` | |

- Todos los issues llevan las etiquetas `jelt-sl` y su ID local.
- El repo es la fuente de verdad. Si el BA edita la descripción en Jira, el siguiente `push` la sobrescribe. Por eso el BA debe dar feedback **en comentarios**, no editando la descripción.
- `push` solo actualiza los issues cuyo contenido cambió (hash guardado en `jira_hash`).

## 3. Guía para el BA

Compártela con el BA tal cual o adaptada:

> **Cómo revisar los tickets**
> - Los tickets pendientes de tu revisión tienen la etiqueta **`ba-review`**. Filtro: `labels = ba-review`.
> - **Aprobar:** escribe un comentario que empiece por **`/aprobar`**. También puedes quitar `ba-review` y añadir `ba-approved`.
> - **Devolver con feedback:** escribe un comentario **`/cambios <qué hay que cambiar y por qué>`**. También puedes escribir un comentario normal, quitar `ba-review` y añadir `ba-changes`. No edites la descripción: se sobrescribe en la siguiente sincronización.
> - Si te arrepientes, escribe otro comando: cuenta el último de la ronda de revisión.
> - **Pedir algo nuevo:** crea una *Task* con la etiqueta **`change-request`** y describe el cambio y su motivo.
> - Cuando el equipo procese tu devolución verás un comentario `[jelt-sl] CR-xxx: ...` y la etiqueta `in-rework`. Cuando el ticket vuelva con `ba-review`, ya incorpora tus cambios.

Sugerencia: crea en Jira un filtro o una vista "Pendiente de BA" con `project = <KEY> AND labels = ba-review`.

Cada vez que una historia entra en revisión, `push --review` publica un comentario `[jelt-sl] Enviado a revisión...`. `pull` solo lee los comandos posteriores al último comentario `[jelt-sl]`, así que los comandos de rondas anteriores no se reprocesan. Al aplicar un `/aprobar`, `pull` cambia las etiquetas en Jira y confirma con un comentario.

Los puntos de historia se envían al campo "Story point estimate" (o "Story Points"); su id se detecta una vez y se guarda en `state.json`.

Se usan etiquetas en lugar de estados porque funcionan sin tocar el workflow de Jira, que en el plan Free requiere configuración manual. Si el usuario prefiere columnas "BA Review" o "Changes Requested" en el tablero, puede crearlas y seguir usando las etiquetas como señal para la sincronización.

## 4. Ciclo de feedback

```
draft ──push --review──▶ ba-review ──BA: ba-approved──▶ approved ──▶ plan/implement
                            │
                            └──BA: ba-changes + comentario──▶ changes-requested
                                    │  pull → CR → ack (in-rework)
                                    ▼
                               refine (edita la historia) ──push --review──▶ ba-review
```

## 4b. Columnas del tablero

`push` mueve cada issue a la columna que corresponde a su estado local (nombres en `jira.statuses`), cada vez que el issue se crea o cambia:

| Estado local | Columna |
|---|---|
| `in-progress`, `verifying` · bug `fixed` · CR `accepted`, `refined` | `statuses.inProgress` |
| `done`, `cancelled` · bug `verified`, `closed` · CR `rejected` | `statuses.done` |
| el resto (`draft`, `ba-review`, `approved`, `planned`, `changes-requested`, bug `open`/`triaged`, CR `proposed`) | `statuses.todo` |

- `push --columns` revisa también la columna de los issues sin cambios de contenido.
- `pull` informa en `drift` de las columnas movidas a mano en Jira. No las corrige solo, porque no sabe cuál de los dos lados tiene razón.
- `transition` sigue disponible para mover una columna a mano.

## 5. Errores frecuentes

| Error | Causa | Solución |
|---|---|---|
| 401 | Token o correo incorrectos | Revisa `.jelt-sl/.env` |
| 404 en el proyecto | Clave mal escrita o sin permisos | Revisa `jira.projectKey` y que el usuario sea miembro |
| 400 `issuetype` | El tipo no existe en el proyecto | Ajusta `jira.issueTypes` (ver `check`) |
| 400 `parent` | Proyecto antiguo sin jerarquía `parent` | El script reintenta sin padre y avisa |
| `no hay transición a ...` | Nombre de estado distinto | Usa uno de los nombres listados y actualiza `jira.statuses` |
