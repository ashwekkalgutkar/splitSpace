import { resolve } from 'node:path';

jest.mock('dotenv', () => ({ config: jest.fn() }));

import { config } from 'dotenv';
import { loadEnv } from '../src/config/env';
import '../src/config/loadEnvFile';

describe('environment file loading', () => {
  test('loads the repository root .env file', () => {
    expect(config).toHaveBeenCalledWith({
      path: resolve(__dirname, '../..', '.env'),
    });
  });

  describe('production JWT secret validation', () => {
    const loadProductionEnv = (JWT_SECRET: string) =>
      loadEnv({
        NODE_ENV: 'production',
        MONGO_URI: 'mongodb://localhost:27017/splitspace?replicaSet=rs0',
        JWT_SECRET,
      });

    test('rejects a secret shorter than 32 characters', () => {
      expect(() => loadProductionEnv('short-secret')).toThrow('JWT_SECRET');
    });

    test('rejects the example placeholder', () => {
      expect(() => loadProductionEnv('CHANGE_ME_generate_with_openssl_rand_hex_32')).toThrow(
        'JWT_SECRET',
      );
    });

    test('rejects the old development secret', () => {
      expect(() =>
        loadProductionEnv('splitspace-dev-secret-change-in-production-min-32-chars'),
      ).toThrow('JWT_SECRET');
    });

    test('rejects secrets containing "change" regardless of case', () => {
      expect(() => loadProductionEnv('ThisSecretHasCHANGEInItAndIsLongEnough')).toThrow(
        'JWT_SECRET',
      );
    });
  });
});
