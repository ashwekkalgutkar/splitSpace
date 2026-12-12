export function logInfo(message: string, meta?: Record<string, unknown>): void {
  const payload = {
    level: 'info',
    timestamp: new Date().toISOString(),
    message,
    ...(meta ?? {}),
  };
  process.stdout.write(`${JSON.stringify(payload)}\n`);
}

export function logError(message: string, meta?: Record<string, unknown>): void {
  const payload = {
    level: 'error',
    timestamp: new Date().toISOString(),
    message,
    ...(meta ?? {}),
  };
  process.stderr.write(`${JSON.stringify(payload)}\n`);
}
