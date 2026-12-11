# Prioritising issues with RICE

Every open bug and idea gets a **RICE score**, so "what next?" has one answer that anyone can check and argue with. The score sets the `prio:` label; milestones still say *which version* something belongs to, the score says *in which order* to pick it up.

```
RICE = Reach × Impact × Confidence ÷ Effort
```

## Where the score lives

At the top of each issue, in a small table:

| Reach | Impact | Confidence | Effort | **RICE** |
|:-:|:-:|:-:|:-:|:-:|
| 6 | 0.5 | 80 % | 0.25 | **9.6** |

_Why:_ one or two sentences on the guesses behind the numbers.

- **New issues:** the issue templates ask for the four values. When the issue is opened, the [RICE workflow](../.github/workflows/rice.yml) turns the answers into the table, computes the score and sets the label.
- **Re-estimating:** edit the four numbers in the table (and the _Why_). On save the workflow recomputes the score and moves the label. Don't edit the score or the label by hand; they'd be overwritten.
- **Ranking:** `pnpm rice` prints all open issues, highest score first.
- **Not scored:** tracking issues (the [Roadmap](https://github.com/Bachkreis-bergkamen/sheetmanagement/issues/73), [Release v1.0](https://github.com/Bachkreis-bergkamen/sheetmanagement/issues/188)) have no table and are left alone. Their sub-issues carry the scores.

## The scales

There are no user numbers for this app, and we don't make any up (PRODUCT.md). So Reach is a fixed scale of *who* notices, not a head count, and every other value comes from a short list. Pick the nearest step; don't invent in-between values.

### Reach: who notices it within a quarter?

| Value | Who | Example |
|:-:|---|---|
| **10** | every member, every week | start page, Meine Noten, answering a date, speed |
| **6** | many members, or all members now and then | concert mode, trips, "Neue Stimmen" |
| **3** | the organisers: Notenwart, Vorstand, conductor | missing parts, rented music, programmes |
| **2** | new deployments, demo visitors, contributors | setup assistant, public demo |
| **1** | one person: an admin, the maintainer | mail connection, developer docs |

Count the people who actually *notice* the change, not everyone who could open the page. A fix in an organiser screen that changes what members see (a correct part list) reaches the members.

### Impact: how much better for each of them?

| Value | Feature | Bug |
|:-:|---|---|
| **3** massive | changes how they work | data lost, or the app unusable |
| **2** high | a clear daily win, or removes a real blocker | a main task fails with no way around it |
| **1** medium | noticeably easier | there's a way around it, but it hurts |
| **0.5** low | a small improvement | annoying |
| **0.25** minimal | polish | cosmetic |

### Confidence: how sure are we about the other three?

| Value | Means |
|:-:|---|
| **100 %** | measured (page counts, field data) or asked for by several people; a bug is reproduced and the cause is known |
| **80 %** | a clear problem and a clear plan; a bug is reproduced |
| **50 %** | plausible, but the solution is still open, or a bug that isn't reproduced |
| **20 %** | a hunch |

Confidence is where an exciting idea gets honest. If the issue still has a section called "Open questions", it's rarely above 50 %.

### Effort: volunteer-weeks

One **volunteer-week** is about **10 focused hours**: a week of evenings. Count everything until it's merged: the code, tests, both languages, review, docs and screenshots.

| Value | Means |
|:-:|---|
| **0.25** | an evening or two |
| **0.5** | a few evenings |
| **1** | a week |
| **2** | two weeks |
| **4** | a month |
| **8** | a quarter or more: split it into smaller issues |

Estimate only **what's left**. An umbrella issue that is mostly done (say, only a four-week observation window remains) has a small effort.

## From score to label

| Score | Label | Means |
|:-:|---|---|
| **≥ 8** | `prio: high` | next up |
| **2 – 8** | `prio: medium` | after the high-priority items |
| **< 2** | `prio: low` | nice to have; pulled forward when someone asks or it gets cheaper |

Scores roughly between 0.1 and 50 are normal. The bands are in `.github/scripts/rice.mjs`; when they change, change this table too.

## How to estimate, step by step

1. **Write the problem first.** Who has it, how often, and what they do today. Reach and Impact follow from that, not from the solution.
2. **Reach:** who notices within a quarter? Take the row in the table, not a feeling.
3. **Impact:** for one of those people, how much better? Compare with an issue already scored at that value.
4. **Effort:** list the steps (data, server, UI, both languages, tests, docs) and add them up in evenings. Then add a third, because it's always more. Round to the nearest step.
5. **Confidence last:** look at the three guesses and ask how much you'd bet on them. Big effort with open questions → 50 % at most.
6. **Write the _Why_.** One sentence per guess that isn't obvious. It's what lets someone else challenge the number later.

## Keeping it honest

- **Re-score when something changes:** part of the work shipped, a user asked for it, a dependency landed, or the estimate turned out wrong. Edit the table and say why in a comment.
- **Once per version:** when a milestone ships, run `pnpm rice` and look at the top ten. Do the numbers still feel right next to each other? Fix the ones that don't.
- **Deadlines and dependencies aren't in the score.** A slow external process (Google's verification takes weeks) or a release criterion for v1.0 can justify starting earlier than the score says. Say so in the issue; don't inflate the numbers to get there.
- **Big and fuzzy scores low on purpose.** That's a signal to split it or to answer the open questions, which raises Confidence and lowers Effort.
- **Compare, don't calculate.** If a score looks wrong next to another issue, one of the four guesses is off. Find which one.

## Writing an issue

The templates give each issue the same shape, so they read alike:

1. **RICE table** (added by the workflow) with a one-line _Why_.
2. **What's the problem?** Who has it and what they do today.
3. **What would help?** The idea, as rough as it is.
4. **Done when:** how we'd know it works, measurable where possible.
5. **Open questions**, if there are any. Answering them is often the cheapest way to raise Confidence.

Titles say what changes, in plain words, capitalised: "Archive news: music moved into the archive never counts as new", not "fix news bug".
