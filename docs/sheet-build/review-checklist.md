- Headings have levels on the web, and the web gets the same accessible names as native.
- Every control has a role, a name, and the state the sheet plan's ARIA decisions give it: tabs with `aria-selected`, single choices as radios, toggles with `aria-pressed`, disclosures with `aria-expanded`, pip rows as one adjustable control.
- Every new route, tab and state has a page loaded by `frontend/scripts/a11y/pages.js` from the existing list or a screen module in `pages/`.
- Native hit slop reaches 44 by 44. `npm run check:a11y` measures the web build, so it can't see it.
- Layouts are fully supported from 360 points wide. At 320 they stay usable, but cosmetic problems, slight
  clipping and slightly small targets there are should-fix at most. Measure the width the component gets
  on its real screen, not inside `/component-library`'s margins or beside a desktop scrollbar.
- Text in a fixed-size shape stays inside it at the largest system text size. On Android,
  `maxFontSizeMultiplier` caps `fontSize` but not `lineHeight`, so multi-line text needs both scaled in
  code, as `ArmorRing` does.
- Focus survives a remount: a breakpoint change or a retry doesn't drop keyboard focus.
- Offline, a missing `EXPO_PUBLIC_` setting and a 401 each show their own message, not a generic failure.
- Limits are counted the way the API counts them, in code points, not UTF-16 units.
- UI copy uses curly quotes where it quotes, American spelling, sentence case and no pronouns.
- No number on screen is calculated in the app when the API sends it.
- A plausible regression breaks a named test. Check the builder's examples, including any the browser could mask.
- Exercise affected interactions on native. Try a tap during momentum, keyboard dismissal and focus after rotation. Record device, result and gaps.
- Flag duplicate logic or tests across siblings for the milestone review with a reason, source and rough size.
