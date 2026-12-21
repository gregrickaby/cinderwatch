# 0001. Modules, not IIFE namespaces

- Date: 2026-12-21
- Status: Accepted

## Context

Parts of `src/` were IIFE namespaces: one object that wrapped private code and returned
its functions. The wrapper hid types and exports, and checks patched its members to see
internal calls.

## Decision

Modules export functions and typed state objects, never IIFE namespaces.

## Consequences

- `ui`, `audio` and `pixelfont` are imported with `import * as X`, so calls still read
  `UI.banner()`. Other modules are imported by name.
- State that other modules write lives in an exported state object, such as `UI.state`,
  `AU.state` and `CAM`.
- Module exports can't be patched. A check that needs to see internal calls uses a hook,
  such as `PX.REC`.
- `src/modules.acceptance.test.ts` fails on the usual form, `export const X = (() => {`. Review
  catches the others, such as a typed or default export.
