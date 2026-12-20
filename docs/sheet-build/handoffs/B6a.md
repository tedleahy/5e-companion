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
None before review.

## Checks
`bin/check-step B6a` passed scope, frontend and backend. 862 Jest tests and 210 Rails
tests passed. Accessibility skipped for no frontend changes. 432 production lines added.
No comparison page or Android screenshots apply.
