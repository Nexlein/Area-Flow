# Accessibility audit

**Target:** WCAG level AA on the web and Android clients (version 2.2 is our assumption: the subject names none) · **Last audit:** YYYY-MM-DD, commit `abc1234`

An honest report: what was measured, with which tool, on which screens, what was fixed, what was left and why (subject). At least the whole main flow, from registration to creating an AREA.

## Method

| Client  | Automated tools (name, version)                                                                                                                                                                                 | Manual checks (keyboard, screen reader, zoom, contrast)      |
| ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| Web     | axe-core 4.14.1, WCAG 2.2 A and AA, in every component and screen test (Vitest, jsdom: contrast excluded); contrast of every colour token pair (`client/test/theme.test.ts`); ESLint `jsx-a11y-x` 0.2.1, strict | Keyboard paths in the tests (`userEvent`: Tab, Space, Enter) |
| Android |                                                                                                                                                                                                                 |                                                              |

## Screens

| Client | Screen                                                | Tool or check                                                                                                                                                                    | Findings                                                                                                                                                      | Fixed                                                                                                                              | Left, and why                                                                                                    |
| ------ | ----------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Web    | Workflow list (on/off switch, refusal to turn one on) | axe-core in `client/test/workflows.test.tsx`, page rules included                                                                                                                | None                                                                                                                                                          | n/a                                                                                                                                | Contrast and screen reader not checked on this screen: jsdom cannot measure the first, nobody has run the second |
| Web    | Run history (runs, steps opened on demand)            | axe-core in `client/test/workflows.test.tsx`, opened run included                                                                                                                | None                                                                                                                                                          | n/a                                                                                                                                | Same as above                                                                                                    |
| Web    | Services                                              | axe-core on the catalogue, a failed connect, the disconnect question and the connection outcome (`client/test/services.test.tsx`); keyboard and focus asserted in the same tests | Focus fell to the page when a pressed button gave way; a page restored by Back from the provider kept Connect busy; a connection outcome could go unannounced | Focus moves to the question, back to the button that replaced the pressed one, and to the outcome; Back makes Connect usable again | Contrast: measured on the colour tokens only, jsdom has no layout                                                |
| Web    | Service callback                                      | axe-core on its return to the Services screen, success and refusal (`client/test/services.test.tsx`)                                                                             | None: it only says the connection is finishing, then hands over to the Services screen                                                                        | —                                                                                                                                  | —                                                                                                                |

## Languages

Both clients in at least two languages over the whole main flow.

| Client  | Languages       | Screens checked in each                                                   | Missing strings                                         |
| ------- | --------------- | ------------------------------------------------------------------------- | ------------------------------------------------------- |
| Web     | English, French | Component gallery, workflow list, run history, Services, Service callback | None: a key missing from a language fails the typecheck |
| Android |                 |                                                                           |                                                         |

## Summary

What meets AA, what does not, the plan for what is left.
