---
id: {{id}}
title: {{title}}
story: {{story}}
status: draft
updated: {{date}}
---
# {{id}} — Plan: {{title}}

## Summary
<!-- Approach in 2-3 lines. First line: "Areas: backend, frontend". Reference the TRD if relevant. -->

## Shared contracts
<!-- Endpoints, DTOs, types or signatures shared by the areas. "None" if not applicable. -->

## Tasks by area
<!-- One per area of the "Repository map" in CLAUDE.md. Areas don't share files. -->
### Area: <name>
- **Files:** 
- **TDD steps:** (one test per AC: red → green → refactor)
  1. AC1 → test `<file › name>` → implementation
- **Depends on:** none | <area>

## Execution order
<!-- Which areas run in parallel and which come after. -->

## Risks and decisions
