# Accessibility audit

**Target:** WCAG level AA on the web and Android clients (version 2.2 is our assumption: the subject names none) · **Last audit:** YYYY-MM-DD, commit `abc1234`

An honest report: what was measured, with which tool, on which screens, what was fixed, what was left and why (subject). At least the whole main flow, from registration to creating an AREA.

## Method

| Client  | Automated tools (name, version)                                                                                                                                                                                 | Manual checks (keyboard, screen reader, zoom, contrast)      |
| ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| Web     | axe-core 4.14.1, WCAG 2.2 A and AA, in every component and screen test (Vitest, jsdom: contrast excluded); contrast of every colour token pair (`client/test/theme.test.ts`); ESLint `jsx-a11y-x` 0.2.1, strict | Keyboard paths in the tests (`userEvent`: Tab, Space, Enter) |
| Android |                                                                                                                                                                                                                 |                                                              |

## Screens

| Client | Screen | Tool or check | Findings | Fixed | Left, and why |
| ------ | ------ | ------------- | -------- | ----- | ------------- |

## Languages

Both clients in at least two languages over the whole main flow.

| Client  | Languages       | Screens checked in each | Missing strings                                         |
| ------- | --------------- | ----------------------- | ------------------------------------------------------- |
| Web     | English, French | Component gallery       | None: a key missing from a language fails the typecheck |
| Android |                 |                         |                                                         |

## Summary

What meets AA, what does not, the plan for what is left.
