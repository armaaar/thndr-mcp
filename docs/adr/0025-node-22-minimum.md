# 0025. Require Node.js 22.18, 24.11 or 26

- Status: Accepted
- Date: 2026-12-26

## Context

ADR 0002 set the minimum at Node.js 20. thndr-mcp installs from GitHub and builds on install (`prepare: tsup`, ADR
0022), so the build tool runs on every user's own Node.js, not only on maintainers' machines. tsup 9 requires Node.js
`^22.18.0 || ^24.11.0 || >=26.0.0`; on Node.js 20.18 the install fails with `ERR_REQUIRE_ESM`.

CI did not catch this: it built the package on Node.js 22 and used Node.js 20 only to run the result.

Staying on Node.js 20 would mean staying on tsup 8, which needs an override to get a patched esbuild. Vitest 5 already
needs Node.js 22, so contributors cannot run the tests on 20.

## Decision

- We will support the Node.js versions tsup supports: `^22.18.0 || ^24.11.0 || >=26.0.0` in `package.json` `engines`.
  The build targets `node22.18`.
- The CI smoke test will build, pack, install and run the package on the oldest supported 22 and 24 releases, so a
  dependency that needs a newer Node.js fails in the pull request.
- Raising the minimum again is a breaking change (`feat!:` or a `BREAKING CHANGE:` footer), so it shows in the CHANGELOG.

## Consequences

- People on Node.js 20, or on an older 22 or 24 release, must upgrade before installing a new version.
- The `tsup` → `esbuild` override is gone: tsup 9 asks for the patched esbuild itself.
- Odd-numbered Node.js releases (23, 25) are not supported.
- The `@firebase/*` packages declare Node.js `>=24.12.0`, so npm prints an `EBADENGINE` warning on older versions. The
  package still installs and starts on 22.18 and 24.11. If Firebase starts to need 24.12, the minimum must rise again.
