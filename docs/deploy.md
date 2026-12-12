# Deployment

## Render API

Create a Web Service from the repository root.

- Build command: `npm ci --include=dev && npm run build --workspace=@splitspace/shared && npm run build --workspace=@splitspace/server`
- Start command: `npm run start --workspace=@splitspace/server`
- Environment: set `NODE_ENV=production`, `NODE_VERSION=20.19.0`, `MONGO_URI` to a replica-set MongoDB URI, `JWT_SECRET` to a private value of at least 32 characters, and `CLIENT_ORIGIN=https://split-space-mqqy-ten.vercel.app`.

## Vercel client

Live site: [https://split-space-mqqy-ten.vercel.app](https://split-space-mqqy-ten.vercel.app/)

Use the repository root as the project root for the root `vercel.json`. If Vercel's workspace picker sets the project root to `client`, `client/vercel.json` configures the same rewrites with the workspace-relative `dist` output.

- Build command: `npm run build --workspace=@splitspace/shared && npm run build --workspace=@splitspace/client`
- Output directory: `client/dist` when the repository is the project root, or `dist` when `client` is the project root.
- Start command: none; Vercel serves the static build.
- The `/api` rewrite in the active `vercel.json` (repository root or `client`) targets `https://splitspace-api-c3pm.onrender.com`; update it if the Render service URL changes.
