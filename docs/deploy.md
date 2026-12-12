# Deployment

## Render API

Create a Web Service from the repository root.

- Build command: `npm ci --include=dev && npm run build --workspace=@splitspace/shared && npm run build --workspace=@splitspace/server`
- Start command: `npm run start --workspace=@splitspace/server`
- Environment: set `NODE_ENV=production`, `NODE_VERSION=20.19.0`, `MONGO_URI` to a replica-set MongoDB URI, `JWT_SECRET` to a private value of at least 32 characters, and `CLIENT_ORIGIN` to the deployed Vercel origin.

## Vercel client

Import the repository with the repository root as the project root.

- Build command: `npm run build --workspace=@splitspace/shared && npm run build --workspace=@splitspace/client`
- Output directory: `client/dist`
- Start command: none; Vercel serves the static build.
- The `/api` rewrite in `vercel.json` targets `https://splitspace-api-c3pm.onrender.com`; update it if the Render service URL changes.
