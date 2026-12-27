# Expected-Sources Completeness: Design Note

**Status: design only. Nothing in this note is implemented.** No schema, tool, or UI described here exists. It records options for the owners to decide on.

The owner does not want hasty fuzzy matching that looks authoritative. Any design that guesses which entry "is" an expected item, and shows the guess as a fact, is out unless a person confirms it.

Examples use "Member A", "Member B", and made-up amounts.

## Problem

HomeBooks can tell when an imported source goes quiet: `get_completeness` reports completed imports per source, transactions per account, stale investment snapshots, and recurring rules that have no entry for the month. All of these are deterministic, because each one compares something that exists against something that should exist.

Manual entries have no such anchor. A member types a title, an amount, and a date. If Member B usually enters a hand-paid bill of about 80 each month and forgets in November, nothing records that the bill was expected, so nothing can report it missing. `get_completeness` says so in its `limitations`, and the [monthly-close runbook](./mcp-monthly-close-runbook.md) works around it by asking each member.

Recurring rules already solve this for fixed-amount monthly items: a rule generates an entry linked to the rule by id, and a month without that entry is reported as `missing`. The gap is everything else: variable amounts, irregular months, and items nobody has set up as a rule.

## Options

### 1. Rules on category, owner, and amount range

The household defines "Member A expects one Utilities expense between 60 and 120 each month". HomeBooks checks whether any entry in the month matches.

- **Accuracy:** low to medium. Two small Utilities bills can satisfy a rule meant for one; a bill that came in at 130 fails it; a recategorized entry silently stops matching.
- **Effort for members:** medium to set up, then none each month, until ranges drift and need editing.
- **Schema impact:** a new rules table (owner, category, kind, amount range, cadence). No change to entries.
- **How it fails:** quietly, in both directions. A wrong entry can mark an item "present"; a correct one can mark it "missing".
- **Can it look more certain than it is?** Yes. "Present" and "missing" are guesses based on amount and category, which is exactly the fuzzy matching the owner does not want.

### 2. Recurring-entry templates the member confirms each month

Like a recurring rule, but with no fixed amount. Member B has an "Expected: water bill" template. Each month it shows as **waiting** until Member B either enters it from the template (HomeBooks pre-fills title, category, and owner, and asks for the amount) or marks it "not this month".

- **Accuracy:** high. An item is done only when the member says so, and the entry carries the template id.
- **Effort for members:** one action per expected item per month, plus setup once.
- **Schema impact:** a templates table (owner, kind, category, cadence, active) and a per-month status (entered with entry id, or skipped). Entries created from a template store its id.
- **How it fails:** loudly. A forgotten item stays **waiting**. An entry typed by hand without the template leaves the template waiting too, so the member may enter it twice unless the app offers "link an existing entry", chosen by the member.
- **Can it look more certain than it is?** No. It only reports what a member did; "waiting" means "nobody confirmed", not "missing".

### 3. Explicit source tagging at entry time

When entering a manual item, the member can pick an optional "expected source" from a short list ("Member A salary", "Water bill"). Completeness checks, per source and month, whether a tagged entry exists.

- **Accuracy:** high for tagged entries; untagged entries are invisible to the check.
- **Effort for members:** one extra pick per entry. No monthly confirmations.
- **Schema impact:** an expected-sources table and a nullable source id on manual entries. The `add_manual_entry` tool would need a new optional argument.
- **How it fails:** an untagged entry leaves the source reported as absent, so the month looks less complete than it is. That errs toward asking, which is safe.
- **Can it look more certain than it is?** Only if "absent" is worded as "missing". Worded as "no tagged entry yet", it is exact.

### 4. The assistant proposes a match, a person confirms

An assistant reads the month's entries and the household's expectations and suggests "the 84.50 Utilities entry on 20 Nov is probably Member B's water bill". The member accepts or rejects; only an accepted match is stored.

- **Accuracy:** as good as the person confirming. Proposals can be wrong.
- **Effort for members:** one confirmation per proposal, through an assistant.
- **Schema impact:** same as option 3 (a stored link), plus a way for MCP to record a confirmed link, which would be a new write tool.
- **How it fails:** members approve suggestions without reading them, and a wrong proposal becomes a stored fact.
- **Can it look more certain than it is?** Yes, the most of the four. A confident suggestion reads like an answer, and MCP would need titles and amounts it does not return today.

## Recommendation: first step

Start with **option 2 (templates confirmed each month)**, without any matching:

- A member creates expected items for themselves.
- Each month every item is **waiting**, **entered** (with the entry's id, created from the template or linked by the member), or **skipped this month**.
- `get_completeness` would report counts per member and status, for example "Member B: 2 entered, 1 waiting", with no titles and no amounts.
- No rule ever decides that an entry "counts" for an item. HomeBooks never says "missing"; it says "waiting for Member B".

This cannot produce an authoritative-looking fuzzy match, because there is no matching. Option 3 can be added later as a shortcut (tag while entering). Options 1 and 4 should wait until the household has used templates long enough to know whether matching is worth the risk.

## Open questions for the owners

1. **Who defines expected items?** Each member for themselves, any member for anyone, or workspace owners only?
2. **Per-member visibility.** Should Member A see that Member B's item is waiting, or only that "1 item is waiting"? Should an assistant connected by Member A see Member B's items?
3. **What "late" means.** End of the month, a set number of days after, or a due day per item? Until this is decided, "waiting" has no deadline.
4. **Irregular income.** Bonuses, freelance payments, and quarterly items: a template with a cadence other than monthly, a "not this month" default, or left out entirely?
5. **Shared items.** Does a shared bill belong to whoever usually pays it, or to the household?
6. **Assistants.** Should an assistant be allowed to mark an item "skipped" on a member's word, or only to create the entry after a dry-run preview, as `add_manual_entry` does today?
