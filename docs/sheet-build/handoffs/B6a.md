# Handoff: step B6a

## What changed
Play now has read-only attack and action builders. They resolve manual entries, carried
weapons, spell paths, feature rules, remaining uses and active concentration. All four
fixtures match in order and content apart from opaque IDs, which are checked for uniqueness.
B7 can pass the attack rows into `SheetActions.new(character, attacks: rows)`. B6b can reuse
`SheetSpellRoll` for damage, healing, casting level and Eldritch blast beam wording.

## Choices the plan left open
- Keep the oldest grant's position and use the oldest ready path for the roll. Spell actions
  prefer a path with dedicated uses. Count distinct ready leveled spells across sources and
  use prepared wording if a class prepares spells. Use digits for both counts when the first
  exceeds ten, as on Alarra's sheet.
- Use class order, then class before subclass and saved feature position. Recognize Vesper's
  manual Portent by its subclass feature and resource. Use Thorn's special attack wording at
  each Extra attack tier. Collapse repeated grants, keeping the highest Destroy undead CR.
- Put manual actions after features and map other to no action. Interpret a single manual
  distance up to 10 ft as reach. Omit Opportunity attack without a melee attack. Prefix IDs
  by source to separate rows from different tables.

## Tried for real
Ran both services through the development Rails runner against all seven seeded characters.
Brenna had 5 attacks and 7 actions including both Cure wounds paths and active Hex. Alarra
had 3 and 6 with Turn undead before Preserve life. Thorn had 2 and 5 including Warhammer
at +7 to hit. Vesper had 4 and 6 with Dagger for Opportunity attack. Kethra, Mudge and Orik
each had no attacks and only Common actions. B7 adds the endpoint. No screen changed.

After review, repeated the Rails runner check in a rolled-back development transaction.
With an axe on his belt Thorn still did 1d8+6 with Warhammer. His manual breath attack
showed DC 14. With Thirsting blade and Find familiar, Brenna got two pact weapon attacks
and a 1 hour casting time. With Shocking grasp in place of her dagger Vesper had no
Opportunity attack. Produce flame showed 30 ft. Switching concentration moved the Active
mark from Detect thoughts to Hunter's mark, Call lightning and Flame blade, with the
correct repeat costs.

## Questions for you
None.

## Departures from the mockup or the plan
Related rules share small classes, including the two invocations in EldritchBlast and
class-specific feature text in FeatureRules. Tests exercise them through the Play rows.

## Least confident about
Manual attack range is free text and a saved save DC has no ability field, so it cannot
supply a structured save. Hex uses its stable homebrew UUID. The SRD recurring actions use
manifest entries. Additional homebrew actions would need corresponding rules.

## Must-fix findings
Round 1 findings, by review number

1. Dueling counts only equipped weapons in hand. A belt weapon neither earns nor cancels
   the bonus.
2. Thirsting blade grants two attacks with the pact weapon. It does not stack with Extra
   attack.
3. Added repeat costs and summaries for 29 more SRD concentration spells. Where one spell
   offers two costs, the row shows the primary action and mentions the bonus action in
   its summary.
4. Opportunity attack skips spells even when a touch attack has reach.
5. A manual save DC appears alongside the player's text without guessing a save ability.
6. Limited spells taking minutes or hours show their casting time under Action, the
   contract's group for starting the cast.
7. Produce flame uses the 30 ft attack distance while its casting range remains Self.
12. Added regression tests and cases for ranged and two-handed Dueling exclusions,
    Strength-based finesse, both manual range forms, level before name, all four other
    Extra attack classes, an older non-dedicated casting path, reaction and bonus costs,
    switching concentration, and class, group and saved feature order.

Applied simplification 11 by sharing SRD identity and feature key lookup across the three
services. Kept the demo Hex UUID separate because Hex is homebrew. The plan owner moved findings
9 and 10, on incomplete finesse scores and free-text manual details, to a new step, B5d.

## Follow-up at the plan owner's request
Finding 8 is settled. Limited spell rows abbreviate feet to ft and preserve other ranges.
`SheetSpellRoll#hit_point_summary` supplies the whole phrase for both Play and future spell
summaries. It recognizes SRD False life before applying Disciple of life, so temporary hit
points never receive the healing bonus.

In a rolled-back development transaction on Brenna, False life gave 1d4+4 temporary hit
points with or without Disciple of life. Healing word changed from 1d4+1 to 1d4+4 with the
feature. Hellish rebuke showed 60 ft and Meteor swarm kept 1 mile. The four action fixture
comparisons passed unchanged.

Finding 13 is settled. `SheetSpellRoll#expression` adds a bonus to the flat amount a spell's dice
already end in. With Disciple of life, Heal reads "heals 78" instead of "heals 70+8", and
Regenerate "heals 4d8+24". The plan owner asked the reviewer, Opus 5.5, to make this change and
reviews it themselves.

The plan has the new step and the two decisions behind it. The brief's allowed paths gained the
plan for that.

## Checks after round 1
`bin/check-step B6a` passed scope, frontend and backend. 862 Jest tests and 219 Rails
tests passed. Accessibility skipped for no frontend changes. 529 production lines added.
No comparison page or Android screenshots apply.
