# Prompt template

> **Optional, but recommended.** A clear request saves questions, rework and tokens.
> In a hurry? Type your idea as is with `/refinar <your idea>` and Claude turns it into this format for you.

## The template

Copy it, fill it in and paste it into Claude after the right command (`/ba new`, `/dev build`, `/qa bug`…):

```
GOAL: what you want to achieve and why (1-2 lines)
WHERE: screen, module, folder or area (backend / frontend)
DETAILS:
- what must happen 1
- what must happen 2
CONSTRAINTS: what must NOT be done, libraries to use or avoid, permissions
DONE WHEN:
- something you can check 1
- something you can check 2
```

**The 5 questions it answers:** what? where? how exactly? what is off-limits? how do I know it's finished?

---

## Examples by role

### BA / PO: a customer need
```
/ba new
GOAL: customers can download their invoices as PDF to send them to their accountant.
WHERE: "My invoices" screen (frontend) and billing service (backend).
DETAILS:
- "Download PDF" button on each invoice
- the PDF includes logo, customer details, line items and taxes
- download several invoices at once as a .zip
CONSTRAINTS: only the account holder or an admin; no paid external services.
DONE WHEN:
- a customer downloads an invoice and the PDF matches what is on screen
- a user without permission gets "Not authorized"
```

### Dev: a technical task
```
/dev build HU-014 backend
GOAL: generate the invoice PDF on the server.
WHERE: backend, billing module.
DETAILS:
- endpoint GET /api/invoices/{id}/pdf
- use the PDF library the project already uses for reports
CONSTRAINTS: do not change the invoice model; no new dependencies without saying so.
DONE WHEN:
- the HU-014 unit tests pass
- the endpoint returns 403 to anyone who is not the account holder
```

### QA: reporting a bug
```
/qa bug
GOAL: the PDF shows the wrong total when there is a discount.
WHERE: "My invoices" → Download PDF (HU-014).
DETAILS:
- steps: 1) invoice with a 10% discount 2) Download PDF 3) check the total
- expected: €90.00 · actual: €100.00
CONSTRAINTS: high severity (affects amounts).
DONE WHEN:
- the PDF total matches the on-screen total for invoices with and without discount
```

---

## Common mistakes

| ❌ Avoid | ✅ Better |
|---|---|
| "Fix the invoices" | "The PDF total ignores the discount (HU-014)" |
| "Make it fast" | "Loads in under 2 seconds with 100 invoices" |
| "Do it properly" | "DONE WHEN: test X passes and a user without permission gets 403" |
| Asking for 5 things in one message | One task per message (or one story per feature) |
| Pasting passwords or tokens | Never: credentials go in `.env` (see the guide) |
