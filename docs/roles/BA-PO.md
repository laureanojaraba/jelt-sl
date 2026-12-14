# Guide for the Business Analyst / Product Owner

You decide **what** gets built and **why**. You don't need to write code, and you don't need GitHub.

There are two ways to work. Pick the one that fits you:

| | Option A: Jira only | Option B: with Claude Code or Copilot |
|---|---|---|
| You need | A Jira account in the project | Claude Code (or GitHub Copilot in Agent mode) and access to the project folder |
| You write stories | By hand in Jira | Claude writes them with you, from a conversation |
| Good for | BAs who already live in Jira | BAs who want help writing requirements |

You can mix both: write some things in Jira and ask a developer to help you with the rest.

---

## The words you'll see

| Word | What it means |
|---|---|
| **PRD** | The requirements document: the problem, who it's for, what's in and out of scope. Written once at the start. |
| **Epic** | A big piece of work, for example "Customer accounts". It groups several stories. |
| **Story** | One thing a user can do, for example "As a customer, I want to reset my password so I can get back into my account." |
| **Acceptance criteria (AC)** | The conditions that must be true for the story to be finished. Written as *Given / When / Then*. |
| **Change request (CR)** | A change to something already approved. |
| **Label** | A tag on a Jira ticket. The team's tools read them, so spelling matters. |

### How to write acceptance criteria

Use one *Given / When / Then* per situation, including what happens when something goes wrong:

```
AC1 — Valid email
  Given I am on the "Forgot password" page
  When I enter the email of an existing account
  Then I receive a reset link by email within 1 minute

AC2 — Unknown email
  Given I am on the "Forgot password" page
  When I enter an email that has no account
  Then I see the same confirmation message (we don't reveal which emails exist)
```

Tips:
- One behavior per AC. If it has "and also…", split it.
- Use real numbers: "within 1 minute", "maximum 5 attempts", "€90".
- Don't describe screens pixel by pixel or how to code it. Describe what the user sees and gets.

---

## Option A: Jira only

### Your board at a glance

| Label on the ticket | What it means | What you do |
|---|---|---|
| `ba-review` | The team is waiting for your approval | Read it and approve or send it back |
| `ba-approved` | You approved it | Nothing; the team builds it |
| `ba-changes` | You sent it back | Wait; it comes back with your changes |
| `in-rework` | The team is applying your changes | Wait |
| `qa-review` | Built, QA is testing it | Nothing |
| `qa-rejected` | QA found a problem; back with Dev | Nothing |
| `jelt-sl` | Managed by the team's tool | Don't remove it |

Tip: save a Jira filter called "Waiting for me" with `labels = ba-review`.

### Approve a ticket
Write a comment that starts with:
```
/approve
```

### Send it back with changes
Write a comment that starts with `/changes` followed by what must change and why:
```
/changes The reset link must expire after 30 minutes, not 24 hours. Security asked for it.
```
**Don't edit the ticket description.** The team's copy is the official one, and your edits get overwritten. Always use comments.

Changed your mind? Write a new `/approve` or `/changes`: the last one counts.

### Ask for something new
1. Create the ticket in Jira as usual: an **Epic** for something big, a **Story** for something concrete, or a **Bug** for something broken.
2. Write the description, and the acceptance criteria if you have them (see above). If you don't, the team will draft them and send them back to you for approval.
3. Add the label **`jelt-new`**.

Within the hour (if your team set up the automatic sync), the team receives it. It comes back to you with `ba-review` once the stories are written.

### Change something that was already approved
Create a **Task** with the label **`change-request`**. Explain what changes and why:
```
Title: Allow login with phone number
Description: Customers in LATAM don't use email much. Login must accept a phone number
as well as an email. Affects HU-003 (Sign in).
```

### What happens after you comment
- After `/approve`: you'll see a comment `[jelt-sl] Approved by <you>. ✔`.
- After `/changes`: you'll see `[jelt-sl] CR-00x: Feedback received…` and the label `in-rework`. When it comes back with `ba-review`, it already includes your changes.

The comments appear when the sync runs: every hour if your team set up the automatic sync, otherwise when someone on the team types `/sync`. If you're in a hurry, ask them to run it.

---

## Option B: with Claude Code or Copilot

Open the project in VS Code (or the Claude app) and type in the chat. With GitHub Copilot, use Copilot Chat in **Agent** mode: the commands are the same.

| You type | What happens |
|---|---|
| `/ba` | Shows what's waiting for you |
| `/ba new <the customer's idea>` | Claude interviews you, a few questions at a time, and writes the PRD and the epics |
| `/ba stories EP-001` | Claude writes the stories of that epic with their acceptance criteria. You review them in the chat |
| `/ba review HU-001` | Sends the story to Jira for review (`ba-review`) |
| `/ba approve HU-001` | Approves it. Add `--local` if Jira isn't available |
| `/ba change <what changes>` | Records a change request and updates the affected stories |
| `/ba status` | Progress by epic |
| `/sync` | Brings in what changed in Jira (approvals, QA results, new tickets) and sends your changes |

You can write in your own language. Claude answers in the language you write in.

**Example:**
```
/ba new Our customers want to download their invoices as PDF from the web portal.
Today they ask for them by email and support takes 2 days to answer.
```

Before sending something long, have a look at the [prompt template](../PROMPT-TEMPLATE.md): it helps you not forget anything.

---

## Questions

**Can I edit a story's description in Jira?**
No: it gets overwritten. Use `/changes` in a comment.

**How long until the team sees my comment?**
With the automatic sync, within the hour. Without it, when someone on the team types `/sync` (any role can, you too if you use Claude).

**What if Jira is down?**
In Option B, `/ba approve HU-001 --local` approves it locally. It's recorded in Jira when Jira is back.

**Who decides if a story is finished?**
QA, by testing it against your acceptance criteria. That's why clear AC matter so much.

See also: [QA guide](QA.md) · [Developer guide](DEV.md) · [Full guide](../GUIDE.md)
