# Rulings: reward-hacker

Questions the maintainers have already answered. Every stage reads this before it leaves an ask: a question a ruling answers is settled, so cite the ruling and go on.

## Round limit with only test gaps left

**Question.** An item used all its check rounds. Product review approved it, and the remaining findings are about test strength (weak or over-strict assertions, more cases). Send it back, or take it?

**Answer.** Take it as is, and file the remaining test gaps as one follow-up issue that links the item. A real product defect is different: it gets one more round, narrowed to that defect.

## Conflicts in the audit log

**Question.** A ready change conflicts with `main` only in `docs/audit-log.md`. Send it back?

**Answer.** No. Resolve it at merge time by keeping both histories, the entries from `main` and from the change, in time order.

## Order of ready changes that touch the same files

**Question.** Several ready changes touch the same files. Which lands first?

**Answer.** The larger or older one first, as the land gate proposes. The others catch up in their land stage. Waiting for a sibling to land is not a reason to ask.

## Copy and caption wording

**Question.** A change rewords UI text within spec §5 (one-line captions, at most 8 words on the board, no modal tutorials). Does it need the owner?

**Answer.** No. Wording inside those rules is the factory's call. A change to the rules themselves goes to the owner.
