# Guide for Quality Assurance (QA)

You confirm that what was built does what the Business Analyst asked for, from the user's point of view. You decide when a story is finished.

You don't need to be a programmer. Claude writes and runs the automated tests; you decide what to test, read the results and make the call.

---

## What you test and what you don't

| Test type | Who | What it checks | Example |
|---|---|---|---|
| Unit | Developer | One small piece of code on its own | "The discount calculation returns 90" |
| Integration | **You** | Several pieces working together | "The API returns the invoice with the discount applied" |
| End-to-end (E2E) | **You** | The real app, clicking like a user | "The user downloads the PDF and sees €90" |

Every acceptance criterion (AC) in a story says which test checks it and who owns it:
```
AC1 — Discount applied
  Given a customer with a 10% discount
  When they download an invoice of €100
  Then the PDF shows €90
  - Verify: [unit] …        ← Developer
  - Verify: [e2e] …         ← You
```

---

## What you need

- **Claude Code** (VS Code extension or the Claude app), or **GitHub Copilot** in Agent mode: the commands are the same.
- **The project on your computer.** Usually that means read access to the repository (GitHub, GitLab…). Ask a developer to give you access and help you open it the first time.
- **A way to run the app.** A developer sets it up once. The commands are in the project's `CLAUDE.md` file, and Claude uses them for you.

No repository access? See [Working without GitHub](#working-without-github) below.

---

## Your day-to-day

Open the project and type in the chat (Claude, or Copilot in Agent mode):

| You type | What happens |
|---|---|
| `/qa` | Shows what's waiting for you (stories delivered by Dev, fixed bugs) |
| `/qa plan EP-001` | Test plan for an epic: every AC, its test type and who owns it. Do it before Dev finishes, if you can |
| `/qa test HU-001` | Claude writes and runs the integration and E2E tests for that story and gives you a report per AC |
| `/qa test HU-001 e2e` | Only the E2E tests (or `integration`) |
| `/qa approve HU-001` | ✅ Everything passes: the story is done |
| `/qa reject HU-001 <reason>` | ❌ Something fails: it goes back to Dev with a bug |
| `/qa bug <description>` | Report a problem you found outside a story |
| `/sync` | Brings in what changed in Jira and sends your results |

### A typical round
1. `/qa`: you see "delivered by Dev: HU-014".
2. `/qa test HU-014`: Claude shows something like:
   ```
   AC1 Discount applied     ✅ e2e
   AC2 No discount          ✅ integration
   AC3 Expired discount     ❌ e2e — shows €90, expected €100
   ```
3. You decide:
   - Looks right → `/qa approve HU-014`
   - Something is wrong → `/qa reject HU-014 AC3: an expired discount is still applied`

**Claude proposes; you decide.** It never approves or rejects a story without your confirmation.

### Writing a good bug report
```
/qa bug The "Download PDF" button does nothing on Safari (iPhone 13, iOS 17).
Steps: log in as a customer → Invoices → tap "Download PDF".
Expected: the PDF opens. Actual: nothing happens, no error.
Severity: high (customers on iPhone can't get invoices).
```
Include the steps, what you expected, what happened, the device or browser, and how serious it is.

### Quick tasks
Developers sometimes make small technical changes without a story (`TASK-…`). If they ask you to check one, it shows up in your `/qa`. There are no AC: check that nothing the user sees has changed, then `/qa approve TASK-003` or `/qa reject TASK-003 <reason>`.

---

## Working without GitHub

If you can't access the repository, Claude can't run the automated tests on your computer. You can still do the important part of the job:

1. **Test by hand** in the shared test environment (staging), using the story's acceptance criteria as your checklist. Ask the team for the link.
2. **Report bugs in Jira:** create a **Bug** ticket with the steps, expected vs. actual, the device, and the label **`jelt-new`**. If the team set up the automatic sync, it reaches them within the hour.
3. **Pass or fail in Jira.** Tickets waiting for you have the **`qa-review`** label and a comment *"Ready for QA"*. When you finish testing, write a comment that starts with:

   | Comment | What happens |
   |---|---|
   | `/pass` | ✅ The story is done (or the bug is confirmed fixed) |
   | `/fail <what fails>` | ❌ It goes back to Dev. For a story, a bug is created automatically with your text |

   Example:
   ```
   /fail AC3: an expired discount is still applied. Invoice shows €90, expected €100. Tested on Chrome, staging.
   ```
   Be as precise as in a bug report: the developer only sees your text. Changed your mind? Write a new `/pass` or `/fail`: the last one counts.

   When the sync runs (every hour with the automatic sync) you'll see a reply *"(jelt-sl) QA result recorded…"*. That confirms it was received.

Tip: save a Jira filter called "Waiting for QA" with `labels = qa-review`.

The automated integration and E2E tests still have to be run by someone with access, usually in CI (the tests that run on every pull request).

---

## Questions

**What if an AC is unclear or can't be tested?**
Don't guess. Tell the BA. Claude records it as an open question in the story.

**Can I test my own code?**
If you also wrote the code, warn the team: QA should be done by someone else.

**The app doesn't start.**
That's on Dev. Report it in the chat and ask a developer to check the commands in `CLAUDE.md`.

See also: [BA/PO guide](BA-PO.md) · [Developer guide](DEV.md) · [Full guide](../GUIDE.md)
