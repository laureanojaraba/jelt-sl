---
name: bugfix
description: Diagnostica y corrige un bug con un proceso riguroso (reproducir → causa raíz → test que falla → fix → verificar). Úsalo cuando el usuario reporte un error, fallo, excepción o comportamiento incorrecto.
argument-hint: "<descripción del bug, error o pasos para reproducir>"
---
# Bugfix

Bug reportado: $ARGUMENTS

## Paso 0: ¿Proyecto con jelt-sl?
Si existe `.jelt-sl/config.json`, usa la fase `bug` del skill `jelt-sl` (registra el BUG con su ID, triage y estados) y aplica dentro de ella los pasos 1–5 de este skill para investigar y corregir.

## Paso 1: Investigar
Si el origen no es evidente, lanza EN PARALELO 2 o 3 agentes `Explore`, cada uno con una hipótesis o zona distinta del código (ej. "capa de datos", "validación en API", "estado en la UI"). Pásale a cada uno la descripción completa del bug.

## Paso 2: Causa raíz
Con los resultados, determina la causa raíz (no el síntoma). Explícala al usuario en 2-4 líneas, con archivo:línea.
Si hay más de una causa posible y no puedes descartarlas, pregunta antes de seguir.

## Paso 3: Test que reproduce
Escribe un test que FALLE por culpa del bug. Ejecútalo y confirma que falla por el motivo correcto.
(Si el bug no se puede cubrir con un test automatizado, explica por qué y describe la verificación manual.)

## Paso 4: Corrección mínima
Aplica el cambio más pequeño que corrige la causa raíz. No refactorices código no relacionado.
Busca (con Grep) si el mismo patrón defectuoso existe en otros sitios y repórtalo.

## Paso 5: Verificar
1. Lanza `test-runner`: el nuevo test debe pasar y nada más debe romperse.
2. Lanza `code-reviewer` sobre el diff.

## Paso 6: Entrega
- **Causa raíz**
- **Corrección** (archivos)
- **Test añadido**
- **Mismo patrón en otros sitios** (si lo hay)
- **Mensaje de commit sugerido**
