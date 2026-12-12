import './config/loadEnvFile';

import { createApp } from './app';
import { loadEnv } from './config/env';
import { logError, logInfo } from './config/logger';
import { connectDatabase } from './db/connection';

async function bootstrap(): Promise<void> {
  const env = loadEnv();
  await connectDatabase(env.MONGO_URI);
  const app = createApp(env);

  app.listen(env.PORT, () => {
    logInfo('SplitSpace server listening', { port: env.PORT, env: env.NODE_ENV });
  });
}

bootstrap().catch((err: unknown) => {
  logError('Failed to start SplitSpace server', {
    error: err instanceof Error ? err.message : String(err),
  });
  process.exit(1);
});
