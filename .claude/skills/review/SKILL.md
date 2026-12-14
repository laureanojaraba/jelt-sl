---
name: review
description: Revisión completa de los cambios actuales o de una rama (tests + revisión de código en paralelo) con veredicto final. Úsalo cuando el usuario pida revisar cambios, validar una rama o comprobar si algo está listo para commit o PR.
argument-hint: "[rama base, por defecto main] "
---
# Review

Alcance: $ARGUMENTS (si está vacío: cambios sin commitear; si es una rama: `git diff <rama>...HEAD`)

1. Obtén la lista de archivos cambiados para el alcance indicado.
2. Lanza EN PARALELO (en el mismo mensaje):
   - `test-runner`, con el alcance indicado,
   - `code-reviewer`, indicándole exactamente qué diff revisar.
3. Combina los resultados y responde:

### Veredicto: ✅ LISTO | ❌ NO LISTO
### Bloqueantes
(fallos de tests + hallazgos 🔴)
### Recomendado
(hallazgos 🟡)
### Siguiente paso
(qué hacer para quedar LISTO)

No edites archivos salvo que el usuario lo pida después de ver el veredicto.
