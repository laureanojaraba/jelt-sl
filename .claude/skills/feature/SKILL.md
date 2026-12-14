---
name: feature
description: Implementa una funcionalidad completa con el proceso del equipo (plan → implementación en paralelo → tests → revisión). Úsalo cuando el usuario pida crear, añadir o desarrollar una funcionalidad nueva.
argument-hint: "<descripción de la feature>"
---
# Feature: proceso completo

Pedido: $ARGUMENTS

IMPORTANTE: los subagentes NO ven esta conversación. Cada vez que lances uno, pásale TODO lo que necesita: el pedido, el plan aprobado (o su parte), los contratos compartidos y su área asignada.

## Paso 0a: ¿Proyecto con jelt-sl?
Si existe `.jelt-sl/config.json`, NO sigas este skill: usa el skill `jelt-sl`. El pedido entra como historia nueva (fase `story`), o como `cr` si cambia algo ya aprobado, y se implementa con sus fases `plan` → `implement` → `verify`. Así respeta la aprobación del BA y la trazabilidad. Díselo al usuario en una línea.

## Paso 0b: ¿El pedido es claro?
Si falta el objetivo o el criterio de terminado y no se puede deducir del código, haz como máximo 3 preguntas concretas y espera respuesta. Si es claro, sigue.

## Paso 1: Plan
Lanza el agente `planner` con el pedido completo.
Muestra al usuario un resumen del plan (áreas, archivos, contratos, riesgos) y ESPERA su aprobación o ajustes. No implementes sin aprobación.

## Paso 2: Implementación en paralelo
Para cada área del plan que pueda ir en paralelo, lanza un agente `implementer` A LA VEZ (en el mismo mensaje), pasando a cada uno:
- el pedido original,
- su "Tarea por área" del plan, copiada completa,
- los "Contratos compartidos" completos,
- la lista de archivos o carpetas que puede tocar (su área) y la advertencia de que hay otros agentes en las demás áreas.
Las áreas que dependen de otras se lanzan después de que estas terminen.
Si un implementer reporta "Pendiente fuera de mi área", resuélvelo tú o asígnalo al implementer de esa área.

## Paso 3: Verificación (bucle, máximo 3 vueltas)
1. Lanza `test-runner`.
2. Si sale ❌ ROJO: corrige los fallos (tú mismo si son pequeños, o con un `implementer` de esa área) y vuelve a 1.
3. Si tras 3 vueltas sigue en rojo: detente y explica al usuario qué falla y por qué.

## Paso 4: Revisión
Lanza `code-reviewer`. Corrige los hallazgos 🔴. Los 🟡 corrígelos si son sencillos; si no, déjalos listados.
Si corregiste algo, vuelve a lanzar `test-runner` una vez.

## Paso 5: Entrega
Responde al usuario con:
- **Qué se hizo** (por área, 1-2 líneas cada una)
- **Archivos** cambiados
- **Tests:** resultado final
- **Revisión:** veredicto y hallazgos pendientes
- **Decisiones y dependencias nuevas** a tener en cuenta
- **Mensaje de commit sugerido** (no hagas commit salvo que te lo pidan)
