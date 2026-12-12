import mongoose, { type ClientSession } from 'mongoose';

function hasMongoErrorLabel(err: unknown, label: string): boolean {
  if (typeof err !== 'object' || err === null) {
    return false;
  }
  const candidate = err as {
    hasErrorLabel?: (lbl: string) => boolean;
    errorLabels?: readonly string[];
  };
  if (typeof candidate.hasErrorLabel === 'function') {
    return candidate.hasErrorLabel(label);
  }
  return Array.isArray(candidate.errorLabels) && candidate.errorLabels.includes(label);
}

export function isDuplicateKeyError(err: unknown): boolean {
  if (typeof err !== 'object' || err === null || !('code' in err)) {
    return false;
  }
  return (err as { code?: unknown }).code === 11000;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

async function commitWithRetry(session: ClientSession, maxCommitRetries: number): Promise<void> {
  for (let attempt = 0; attempt <= maxCommitRetries; attempt += 1) {
    try {
      await session.commitTransaction();
      return;
    } catch (err) {
      if (
        hasMongoErrorLabel(err, 'UnknownTransactionCommitResult') &&
        attempt < maxCommitRetries
      ) {
        await sleep(20 * (attempt + 1));
        continue;
      }
      throw err;
    }
  }
}

export async function withTransaction<T>(
  work: (session: ClientSession) => Promise<T>,
  maxRetries = 5,
): Promise<T> {
  const session = await mongoose.startSession();
  try {
    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
      session.startTransaction();
      try {
        const result = await work(session);
        await commitWithRetry(session, 3);
        return result;
      } catch (err) {
        if (session.inTransaction()) {
          await session.abortTransaction();
        }
        if (hasMongoErrorLabel(err, 'TransientTransactionError') && attempt < maxRetries) {
          await sleep(25 * (attempt + 1));
          continue;
        }
        throw err;
      }
    }
    throw new Error('Transaction exhausted maximum retries');
  } finally {
    await session.endSession();
  }
}
