# 5e-companion

## General rules

- Agents may commit to their own step branch without asking. Never commit directly to `main` or a
  milestone branch: those change only by merging approved work.
- Don't use GitHub PR stacks: merging a stacked PR also merges every PR below it. When opening a PR
  with T3's `pull_request_create`, always pass `stack: false`, including when the base is a milestone
  branch with its own open PR.
- Always use single quotes instead of curly apostrophes in code.
- Always use a dark theme when creating HTML plans or code reviews.
- Keep private helper functions close to their callers if they occur in the same file.
- Add comments explaining calculations or variables whose purpose is unclear. Explain why they exist rather than just restating the code.
- Default to `@param` descriptions for named functions, methods, and components in JSDoc and
  YARD. Explain what callers need to know: purpose, units, allowed values, ordering, defaults,
  what null means, side effects, or other constraints.
  - Choose parameter documentation per function: if any parameter has an `@param` tag, document
    every parameter, including each destructured prop, rest arguments, and unused parameters.
    Do not leave a function partially documented. This takes precedence over the exceptions below.
  - Omit all parameter tags for a function when its parameter names, types, and nearby code or
    method description already explain how to use it. Small private helpers and test helpers
    often fall into this case.
  - Skip routine inline callback parameters for `map`, `filter`, `catch`, event handlers,
    Promise executors, and test cases unless they have application-specific meaning or a
    non-obvious contract. Underscore-prefixed unused parameters need no documentation unless
    another parameter in the same function is documented.
  - Keep parameter descriptions concise instead of repeating the full method summary in each
    tag. Do not add a doc block solely to restate a simple expression.
  - When a tag is useful, say what the parameter is for, not just what it is. Separate the name
    from the description with a hyphen.
  - JSDoc: `@param props.drafts - The drafts to show, in the API's order.` Leave out types, since
    TypeScript already has them. Document destructured props as `@param props.name`, on the
    function rather than on its props type, so each description lives in one place.
  - YARD: `@param sort [String] - The requested sort order.` Keep the type in brackets, since Ruby
    has nowhere else to state it. Write `@return` the same way:
    `@return [Boolean] - Whether both parameters are valid.`

### Back-end rails code
- Add YARD documentation, except for where the contract is already obvious from the code.
- Don't add YARD documentation to `scope` declarations. YARD doesn't attach comments to them, so
  the docs never appear.
- Separate adjacent assertions in tests with newlines.
- In tests, assign a long expected array or hash to a named variable, with one entry per line, then pass
  the variable to the assertion. If an array's values aren't clear without labels, use a hash. Short
  one-line literals can stay inline, and so can hashes with one entry per line, such as expected JSON
  responses.

### Front-end Expo code
- Build UI from React Native primitives styled with `@/theme`, not `@expo/ui` or other native-look
  components. The app has its own design system (`docs/design-system.html`), which overrides the
  Expo skills' component advice.
- Never use raw hex values in styles; use a token from `@/theme`.
- Pick font weight with `fontFamily`, never `fontWeight`. Android won't synthesise weights.
- Use `useBreakpoint()` for layout that depends on window width.
- UI copy uses American spelling and sentence case.
- Nothing but routes in `src/app/`. Every file there becomes a route, tests included.
- Give each exported component its own file. Keep two together only when they're versions of one thing
  that share styles, such as `PrimaryButton` and `SecondaryButton`, or when one only works inside the
  other, such as `GroupLabel` in a `Block`. A helper used by one component stays in that component's file.
- Group the components for one part of the app in a directory, such as `src/components/sheet-plate/`. Keep
  general ones, such as `buttons.tsx`, directly in `src/components/`.
- `bin/android-shot` screenshots a route on an Android emulator at any system text size. The web can't
  show text scaling. See `frontend/README.md`.
- The app runs in Expo Go. Say so before adding a package with native code that Expo Go lacks.
- Run `npm run format:check`, `npm run lint`, `npm run typecheck` and `npm test` before finishing.
  `npm run format` fixes formatting.
- Separate adjacent assertions in tests with newlines.
- Add JSDoc to any type, function, or exported variable unless it's already immediately obvious what it does without the JSDoc

## Pull request descriptions

Start every PR description with a `## Context` heading. In a few sentences, explain why the change
was needed and how it helps, so someone can understand the PR without the original conversation.

- For a bug fix, describe what went wrong, what caused it and how the fix works.
- For a feature, describe what users couldn't do before and how they can do it now.
- For a refactor, explain what made the code difficult to work with and what improved.
- For documentation, explain what needed clarification and why it matters.

Use `## Changes` for implementation details and the reasoning behind non-obvious decisions.
Use `## Verification` for what you checked, the results and any gaps.

A GitHub Action adds a size table above `## Context` and keeps it up to date. Don't write or edit the table
yourself. `frontend/scripts/pr-size.js` decides which category a file counts towards, so add a rule there
when a new folder shows up under Other.

## Agent shell

The agent shell's sandbox breaks direct execution of `mise` and its shims, and doesn't put `ruby` or
`node` on PATH. Prefix commands with `env mise exec --`, since wrapping in `env` bypasses the
interception:

```
env mise exec -- ruby -v
env mise exec -- bundle exec rails test
env mise exec -- node -v
```
