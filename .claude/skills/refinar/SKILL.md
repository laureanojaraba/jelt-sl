---
name: refinar
description: Convierte un pedido vago en un prompt de tarea claro y completo (qué, dónde, restricciones, criterio de terminado). Úsalo cuando el usuario escriba /refinar o cuando un pedido sea demasiado ambiguo para empezar a trabajar.
argument-hint: "<pedido en lenguaje natural>"
---
# Refinar pedido

Pedido original: $ARGUMENTS

1. Lee CLAUDE.md e investiga brevemente el código relacionado con el pedido (usa un agente Explore si toca varias áreas).
2. Redacta el pedido refinado con esta plantilla y complétalo con lo que encontraste en el código (rutas reales, componentes reales):

```
GOAL: <qué se quiere lograr y por qué, 1-2 líneas>
WHERE: <áreas, carpetas o pantallas afectadas>
DETAILS:
- <comportamiento esperado 1>
- <comportamiento esperado 2>
CONSTRAINTS: <qué NO hacer, librerías a usar o evitar, permisos…>
DONE WHEN:
- <criterio verificable 1, ej. "test X pasa">
- <criterio verificable 2>
TYPE: feature | bugfix | refactor
```
Es la misma plantilla de `docs/PROMPT-TEMPLATE.md`. Los títulos van siempre en inglés; el contenido, en el idioma del usuario. Si el pedido ya viene con esta plantilla, no lo reescribas: complétalo con lo que encuentres en el código y señala lo que falte.

3. Lista como máximo 3 preguntas SOLO para lo que no puedas deducir del código.
4. Muestra el resultado y sugiere el siguiente comando:
   - Proyecto SIN `.jelt-sl/`: `/feature <pedido refinado>` o `/bugfix <pedido refinado>`.
   - Proyecto CON `.jelt-sl/`: `/jelt-sl story` (trabajo nuevo; el bloque "DONE WHEN" se convierte en los AC con su línea Verify), `/jelt-sl cr` (cambia algo ya aprobado) o `/jelt-sl bug`.
No implementes nada.
