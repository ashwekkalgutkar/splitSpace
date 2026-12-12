# Debugging Log

## Deprecated TypeScript module resolution

- **Symptom:** VS Code reports that `moduleResolution: "node"` is deprecated and will stop working in TypeScript 7.
- **Root cause:** The server and shared CommonJS TypeScript configs select the legacy `node10` resolution strategy.
- **Fix:** Use the `Node16` module and resolution modes in those configs with `isolatedModules` enabled for `ts-jest` compatibility. The workspace package scopes preserve CommonJS output, and shared's ESM build retains its existing `Bundler` configuration.
- **Regression check:** Build and typecheck server/shared and run their Jest suites.

## Client typecheck failures

- **Symptom:** The client typecheck rejects `KhataLayout` props passed as `string | undefined` and cannot find `screen` or `waitFor` from React Testing Library.
- **Root cause:** `exactOptionalPropertyTypes` distinguishes omitted optional props from explicitly undefined values, and the client did not declare React Testing Library's `@testing-library/dom` peer dependency.
- **Fix:** Allow explicit `undefined` for the optional layout metadata and add `@testing-library/dom` to the client development dependencies.
- **Regression check:** Run the full workspace typecheck and client tests.

## Seed command cannot load root environment

- **Symptom:** Running the seed workspace command reports `MONGO_URI` and `JWT_SECRET` as missing even though the repository-root `.env` exists.
- **Root cause:** `dotenv/config` resolves `.env` relative to the workspace process directory, which is `server` for workspace scripts.
- **Fix:** Load the repository-root `.env` by path from a shared server config module used by both the seed script and API entry point.
- **Regression check:** A server unit test verifies that the shared loader passes the repository-root `.env` path to dotenv.

## Clean CI install fails on optional peer dependencies

- **Symptom:** GitHub Actions fails at `npm ci` because the lockfile's `picomatch` version does not satisfy `fdir`'s optional peer dependency.
- **Root cause:** The development environment had `legacy-peer-deps=true`, so the lockfile was generated without the peer dependencies that CI's default npm configuration expects.
- **Fix:** Regenerate the lockfile with standard peer resolution and commit `.npmrc` with `legacy-peer-deps=false` so local npm settings cannot silently produce an incompatible lockfile.
- **Regression check:** Run `npm ci` from a clean directory, then run lint, typecheck, build, and the full test suite.

## Clean-checkout lint cannot resolve shared types

- **Symptom:** ESLint reports unresolved types for client imports from `@splitspace/shared` after a clean install.
- **Root cause:** The package's public type export points to generated `shared/dist` declarations, which do not exist until the shared workspace is built.
- **Fix:** Build the shared workspace before running ESLint in the root lint script.
- **Regression check:** Run the root lint script after a clean install, followed by typecheck, build, and all tests.

## Render build omits TypeScript declarations

- **Symptom:** Render's server build reports missing declarations for Node.js, Express, and other packages.
- **Root cause:** `NODE_ENV=production` makes `npm ci` omit development dependencies, including the TypeScript compiler and type packages required to build the server.
- **Fix:** Include development dependencies during the build with `npm ci --include=dev`; pin Render to the Node 20 version used in CI.
- **Regression check:** Deploy with the documented Render build command and verify `/api/health`.

## Vercel workspace build cannot find TypeScript

- **Symptom:** Vercel installs the selected client workspaces but fails running `tsc` while building `@splitspace/shared`.
- **Root cause:** The selected workspaces relied on the repository root's TypeScript dev dependency, which is not included in Vercel's scoped workspace installation.
- **Fix:** Declare TypeScript as a dev dependency in both `client` and `shared`, which each run `tsc`.
- **Regression check:** Run a clean install of the selected workspaces with development dependencies, then run the shared and client builds.
