# Fases de jelt-sl — instrucciones detalladas

`J` = `node <skill>/scripts/jelt.mjs`, `JI` = `node <skill>/scripts/jira.mjs`, `JA` = `node <skill>/scripts/audit.mjs`.

🤖 marca los pasos que se delegan en subagentes. Los prompts de traspaso están en `orchestration.md` §3. Recuerda: solo el orquestador ejecuta `J` y `JI`.

## Contenido
0. audit · 1. init · 1b. jira-import · 2. prd · 3. trd · 4. personas · 5. epic · 6. story · 7. ba-review · 8. ba-sync · 9. cr / refine · 10. bug · 11. test-spec · 12. plan · 13. implement · 14. verify · 15. review · 16. reconcile

---

## 0. audit (repos existentes)
1. `JA . --out jelt/auditoria-<YYYY-MM-DD>.md`. Es de solo lectura y no requiere `init`. Con `--json` la salida se puede procesar.
2. 🤖 En repos grandes (más de 3 módulos o áreas), lanza en paralelo un `Explore` por módulo (plantilla 3.6) para confirmar riesgos y hotspots en el código real, no solo en las métricas.
3. Lee el informe y completa la sección **Interpretación**:
   - **Riesgos:** sin tests en módulos críticos, sin CI, `.env` versionados con posibles secretos, dependencias muy antiguas, archivos enormes.
   - **Hotspots:** los archivos con más cambios y más tamaño son candidatos a refactor y a tener más tests antes de tocarlos.
   - **Convenciones detectadas:** estilo, runner de tests y scripts disponibles. Las líneas `Verify:` usarán ese runner.
   - **Recomendaciones** priorizadas. Las de severidad alta se proponen como bugs o historias técnicas, pero no las crees sin confirmación.
4. Ejecuta también `stack.mjs` (sin `--write` si aún no hay `init`) e incluye el stack detectado en la Interpretación.
5. Comparte el resumen con el usuario. La auditoría alimenta el PRD y el TRD brownfield.

## 1b. jira-import (proyectos con tickets existentes)
1. `JI import --dry-run` lista lo que se importaría: issues del proyecto sin la etiqueta `jelt-sl`, excluyendo subtareas y CRs. Para acotarlo usa `--jql "<JQL>"`, por ejemplo `project = ABC AND sprint in openSprints()`.
2. Confirma con el usuario el alcance. Importar cientos de tickets antiguos rara vez compensa; lo habitual es el backlog activo.
3. `JI import`: crea épicas, historias y bugs con su ID local. Mapea el estado por categoría (por hacer → `draft`, en curso → `in-progress`, hecho → `done`) y enlaza las historias a su épica. Etiqueta los issues en Jira con `jelt-sl` y su ID; con `--no-label` no se escribe nada en Jira.
4. Lo importado conserva la descripción original y **no sobrescribe Jira** hasta que se edite en local.
5. **Refinar lo importado:** prioriza lo que esté en curso o próximo. Reescribe cada artefacto al formato jelt-sl (historia, AC Dado/Cuando/Entonces, `Verify:`) conservando "Descripción original" y añadiendo una fila al historial. Después, `JI push <IDs> --review` para que el BA valide la nueva redacción. Ten en cuenta que el resumen en Jira pasará a llevar el prefijo `[ID]`.

## 1. init
1. `J init --name "<nombre>" [--lang es] [--profile standard|lite]` en la raíz del repo. Si no hay repo git, propón `git init`.
2. **Stack:** `node <skill>/scripts/stack.mjs --write`. Muestra al usuario lo detectado (tipo de proyecto, áreas y comandos) y pregunta por lo marcado como "sin detectar" o lo que esté mal (usa `references/stacks.md` para proponer valores). Después, `stack.mjs --claude-md` y **fusiona** su salida en CLAUDE.md (secciones Stack, Commands y Repository map), conservando lo que el usuario ya tuviera. En un proyecto nuevo sin código, pregunta el tipo (frontend, backend, fullstack o móvil) y el stack elegido en el TRD, y rellena CLAUDE.md con los comandos de `references/stacks.md`.
3. Pregunta si se usará Jira. Si es así, sigue la sección "Configuración" de `references/jira.md`.
4. Termina con `J hint`.

## 2. prd
**Greenfield (entrevista).** `J new prd "<nombre del producto>"` y entrevista en tandas cortas:
1. Problema, usuarios objetivo, por qué ahora.
2. Funcionalidades imprescindibles del MVP frente a las deseables (MoSCoW).
3. Fuentes de datos e integraciones externas, con sus costes y límites.
4. Requisitos no funcionales: plataformas, rendimiento, idioma, autenticación.
5. Métricas de éxito y qué queda fuera de alcance.

Si el usuario aporta referencias (webs de ejemplo, competidores), revísalas y propone funcionalidades concretas en lugar de preguntar en abstracto. Señala riesgos legales evidentes (scraping, licencias de datos) como riesgos en el PRD.

**Brownfield.** Parte de la auditoría (fase 0). Lee el código (rutas, modelos, pantallas, tests) y redacta el PRD de lo que el sistema *hace*. Marca con `(inferido)` lo que no esté respaldado por tests. 🤖 En repos grandes, lanza un `Explore` por módulo en paralelo para extraer rutas, modelos y reglas de negocio con archivo:línea, y redacta tú el PRD con sus informes. Hazlo por módulos: un apartado de funcionalidades por módulo, confirmando con el usuario antes de pasar al siguiente. Termina con una sección de "Próximos cambios" con lo que el usuario quiere construir, que es lo que se convertirá en épicas.

Al terminar, deja `status: draft`. El PRD no va a Jira: el BA revisa las épicas y las historias, que son sus unidades de trabajo. Si el usuario quiere que el BA vea el PRD, súbelo como comentario o adjunto de la primera épica.

## 3. trd
`J new trd "<nombre>"`. Basándote en el PRD:
- Propón el stack con la justificación ligada a los requisitos. Si hay alternativas razonables, recomienda una y regístralo como ADR.
- Para cada integración externa, documenta autenticación, límites, estrategia de caché y qué ocurre si falla.
- Incluye un diagrama mermaid de la arquitectura.
- Define la estrategia de tests: herramientas, tipos de prueba y cómo se ejecutan las líneas `Verify:`.

## 4. personas
`J new personas "<nombre>"`. Entre 2 y 4 personas, breves. Incluye al BA o al administrador solo si tienen funcionalidades propias.

## 5. epic
Para cada área funcional del PRD: `J new epic "<título>"` y rellena objetivo, alcance y criterios. Lo habitual son entre 3 y 8 épicas para un MVP. Ordénalas por dependencia y valor (`priority: high|medium|low`).

## 6. story
`J new story "<título>" --epic EP-001`. Reglas:
- Formato "Como / quiero / para", con una persona real.
- Las líneas `Verify:` usan los comandos de `config.stack` (o de CLAUDE.md) del área correspondiente y siguen `references/stacks.md` para ese lenguaje.
- Entre 2 y 5 AC en formato **Dado / Cuando / Entonces**. Cada AC lleva una línea `Verify:` con el comando o el test que lo comprobará, por ejemplo `Verify: npm test -- favorites.spec.ts -t "AC1"`. Si aún no existe el test, escribe la ruta y el nombre que tendrá.
- Debe cumplir INVEST: si no cabe en una sesión de implementación, divídela.
- Estima `points` (1, 2, 3, 5, 8). Una historia de 8 o más casi siempre debe dividirse.

🤖 **Varias épicas a la vez:**
1. Acuerda con el usuario la lista de historias por épica (solo títulos).
2. Crea TODOS los archivos de forma secuencial: `J new story "<título>" --epic EP-xxx`, uno por historia.
3. Lanza en paralelo un `story-writer` por épica (plantilla 3.1) con las rutas de sus historias.
4. Revisa los informes: aplica las divisiones propuestas (crea los nuevos archivos tú) y reúne las preguntas abiertas para el usuario.

## 7. ba-review
1. Comprueba que las historias tengan AC completos (el BA revisa principalmente los AC).
2. `JI push <IDs...> --review` (o `JI push --all --review`). Las épicas se suben antes que sus historias para poder enlazarlas.
3. Explica al usuario qué verá el BA y recuérdale las convenciones de `references/jira.md` § "Guía para el BA".

## 8. ba-sync
1. `JI pull` devuelve un JSON con cuatro listas:
   - `approved`: ya se marcaron como `approved` en local. Solo informa.
   - `changes`: devoluciones con los comentarios del BA. Para cada una:
     a. `J new cr "<resumen del cambio>" --story <ID>` (o `--epic`).
     b. Rellena "Feedback original" con el texto literal y la autoría, y `source: <KEY>`.
     c. Redacta la "Interpretación" en términos verificables. Si el feedback es ambiguo, pregunta al usuario antes de aplicarlo.
     d. `JI ack <KEY> --cr <CR-xxx>` para avisar al BA de que se recibió.
   - `newCRs`: peticiones nuevas que creó el BA con la etiqueta `change-request`. Crea un CR con `J new cr`, pon `jira: <KEY>` con `J set` y evalúa su impacto.
   - `drift`: issues cuya columna en Jira no coincide con su estado local (alguien la movió a mano). Pregunta al usuario cuál es la verdad: si es Jira, actualiza el estado local con `J set`; si es local, `JI push <IDs> --columns`.
2. Continúa con **refine** para aplicar los CRs.

## 9. cr / refine
- **cr:** registra un cambio pedido fuera de Jira (por el usuario, el cliente o el propio equipo al implementar) con `J new cr "<título>" [--story|--epic]`. Si el cambio altera requisitos ya aprobados, envíalo al BA con `JI push CR-xxx --review`: al aprobarse pasa a `accepted`, y entonces se aplica con **refine**.
- **refine:** para cada CR en `proposed` o `accepted`:
  1. Analiza su impacto en el PRD, las épicas, las historias, el código ya hecho y los tests.
  2. Decide con el usuario: aceptar, rechazar (con motivo) o dividir.
  3. Si se acepta, edita los artefactos afectados y añade una fila al "Historial" de cada uno citando el CR. Si el cambio es grande, crea historias nuevas en vez de engordar las existentes.
  4. Las historias modificadas vuelven a `draft` y, si hay Jira, a **ba-review** (`JI push <IDs> --review`). Pon el CR en `refined` y, cuando el BA apruebe, en `done`.
  5. Si la historia ya estaba implementada, crea las tareas de rework (plan nuevo) en lugar de reescribir el historial.

## 10. bug
- `J new bug "<título>" [--story HU-001]` con los pasos para reproducirlo y la severidad.
- **Triage:** confirma que se reproduce y decide severidad y prioridad, luego `J set BUG-xxx status=triaged`. Súbelo a Jira con `JI push BUG-xxx`.
- 🤖 **Investigación:** si la causa no es evidente, lanza en paralelo 2 o 3 `Explore`, uno por hipótesis o capa (plantilla 3.6). Escribe la causa raíz en el BUG antes de corregir.
- **Corrección:** primero un test que falle y reproduzca el bug, después el arreglo (con un `implementer` si toca un área concreta). Verifica con el `test-runner`. Rellena la causa raíz y la línea `Verify:`, y pasa a `fixed`. Tras verificarlo, a `verified`.

## 11. test-spec
Por épica: `J new testspec "<título>" --epic EP-001`. 🤖 Con varias épicas, crea todos los QA primero y lanza un `story-writer` en modo QA por épica. Rellena la matriz con una fila por cada AC de cada historia, indicando el tipo de prueba (unit, integration, e2e) y el test concreto. Detecta los AC que no se pueden probar y propón reescribirlos.

## 12. plan
Solo para historias `approved`, o `draft` si no hay control del BA. `J new plan "<título>" --story HU-001`:
- 🤖 Lanza el `planner` (plantilla 3.2) para que rellene el PLAN: archivos, pasos TDD (un test por AC), **tareas por área** sin archivos compartidos y contratos compartidos.
- Revisa el plan: que cada AC tenga su paso y que las áreas no se solapen. Muéstralo al usuario y espera su aprobación.
- Pon la historia en `planned` con sus áreas: `J set HU-001 status=planned "areas=[backend, frontend]"` (los nombres de área son los de `config.stack.areas`).
- Con varias historias aprobadas, puedes lanzar un `planner` por historia en paralelo (crea antes los PLAN).
- Si hay Jira: `JI push HU-001` (sincroniza etiquetas y columna).

## 13. implement
0. Si el proyecto usa git, crea la rama `feat/HU-001-<slug>` (o `fix/BUG-001-<slug>`) desde `git.integrationBranch` de la config, actualizada con el remoto. No trabajes directamente sobre ramas de ambiente (`git.branches`).
1. `J set HU-001 status=in-progress`. Si hay Jira: `JI push HU-001`, que mueve la columna a "In Progress" automáticamente.
2. 🤖 Lanza **en paralelo** un `implementer` por cada área del plan que no dependa de otra (plantilla 3.3), pasando a cada uno su sección del plan, los contratos compartidos y sus AC con su línea Verify. Las áreas dependientes se lanzan cuando terminen las que necesitan. Si el plan tiene una sola área, un solo `implementer`.
3. Con los informes: resuelve lo "pendiente fuera de mi área" (tú o el implementer de esa área). Si alguien se desvió del plan, actualiza el PLAN y explica por qué en su historial. Las convenciones de código son las de CLAUDE.md y el código existente.
4. Al terminar, `J set HU-001 status=verifying` y pasa a **verify**.
5. Si el usuario usa git, propón un commit por historia, con el ID en el mensaje (`feat(HU-001): ...`). Abre la PR contra `git.integrationBranch`. La promoción entre ambientes (por ejemplo `develop → staging → main`) es una decisión del usuario: propónla, no la hagas por tu cuenta.
6. Tras fusionar la PR de una historia, borra su rama (en GitHub: `gh pr merge --delete-branch` o la opción del repo "Automatically delete head branches"). En local: cambia a la rama base, `git pull`, `git fetch --prune` y `git branch -d <rama>`. Nunca borres ramas de ambiente (`git.branches`). Si el repo borra ramas automáticamente, esas ramas deben estar protegidas contra el borrado.

## 14. verify
La verificación tiene dos mitades, una por rol:
- **Dev (`/dev deliver`):** líneas `Verify: [unit]` + build + lint + `code-reviewer` → `status=verifying`.
- **QA (`/qa test` → `/qa approve` o `/qa reject`):** 🤖 `qa-engineer` con las líneas `[integration]`/`[e2e]` (plantilla 3.7) + regresión `[unit]` → `done` o `qa-rejected` con BUG enlazado.

Si se invoca `verify` directamente (sin roles), haz las dos mitades seguidas:
1. 🤖 Lanza el `test-runner` (plantilla 3.4) con todas las líneas `Verify:` de la historia y el alcance de la suite afectada.
2. Marca en la historia qué AC pasaron. Si alguno falla: `J set HU-001 status=in-progress`, corrige con el `implementer` del área afectada y vuelve a verificar. Máximo 3 vueltas; si sigue fallando, detente y explica el fallo al usuario.
3. Si todos pasan: `J set HU-001 status=done`. Si hay Jira: `JI push HU-001` (mueve la columna a "Done") y `JI comment HU-001 "Verificado: AC1..ACn OK. Commit <sha>"`. Si el proyecto usa PRs (`git.integrationBranch`), deja la historia en `verifying` hasta que su PR se fusione y entonces pásala a `done`.

## 15. review
Cuando todas las historias de una épica estén `done`: `J new review "<título>" --epic EP-001`.
- Revisa el diff de la épica: corrección, seguridad (secretos, validación de entrada), cobertura de AC y deuda técnica.
- 🤖 Delega siempre la revisión en el `code-reviewer` (plantilla 3.5): no tiene el contexto de la implementación, y el autor no debe revisar su propio trabajo. Vuelca su tabla de hallazgos y la cobertura de AC en el REV.
- Por cada hallazgo de severidad alta, crea un bug o una historia.
- Veredicto `approved`: pon la épica en `done`. Veredicto `changes-needed`: deja la épica abierta.

## 16. reconcile
- `J status --json` y compara con la realidad: historias `done` sin tests, código sin historia, estados distintos de los de Jira (`JI pull`).
- Propón las correcciones al usuario antes de aplicarlas.
