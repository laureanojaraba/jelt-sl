---
name: refine
description: Turns a vague request into a clear, complete task prompt (what, where, constraints, done criteria). Use it when the user types /refine or when a request is too ambiguous to start working.
argument-hint: "<request in plain language>"
---
# Refine a request

Original request: $ARGUMENTS (if this shows a placeholder word instead of real text, use what the user wrote after the command)

Talk to the user in the language they write in.

1. Read CLAUDE.md and briefly investigate the code related to the request (use an Explore agent if it touches several areas).
2. Write the refined request with this template and complete it with what you found in the code (real paths, real components):

```
GOAL: <what is to be achieved and why, 1-2 lines>
WHERE: <affected areas, folders or screens>
DETAILS:
- <expected behavior 1>
- <expected behavior 2>
CONSTRAINTS: <what NOT to do, libraries to use or avoid, permissions…>
DONE WHEN:
- <verifiable criterion 1, e.g. "test X passes">
- <verifiable criterion 2>
TYPE: feature | bugfix | refactor
```
It's the same template as `docs/PROMPT-TEMPLATE.md`. The headings always stay in English; the content is in the user's language. If the request already uses this template, don't rewrite it: complete it with what you find in the code and point out what is missing.

3. List at most 3 questions, ONLY for what you can't work out from the code.
4. Show the result and suggest the next command:
   - Project WITHOUT `.jelt-sl/`: `/feature <refined request>` or `/bugfix <refined request>`.
   - Project WITH `.jelt-sl/`: `/ba new` or `/jelt-sl story` (new work; the "DONE WHEN" block becomes the AC with their Verify lines), `/ba change` (changes something already approved) or `/qa bug`.
Don't implement anything.
