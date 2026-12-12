import {
  DomainError,
  ERROR_CODES,
  type LoginInput,
  type RegisterInput,
  type UserPublic,
} from '@splitspace/shared';
import bcrypt from 'bcryptjs';
import type { Types } from 'mongoose';

import { isDuplicateKeyError } from '../db/transaction';
import { UserModel } from '../models/user.model';
import { toUserPublic } from '../utils/mappers';

const BCRYPT_ROUNDS = 10;

export async function registerUser(input: RegisterInput): Promise<UserPublic> {
  const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
  try {
    const user = await UserModel.create({
      name: input.name,
      email: input.email,
      passwordHash,
    });
    return toUserPublic(user);
  } catch (err) {
    if (isDuplicateKeyError(err)) {
      throw new DomainError(
        ERROR_CODES.EMAIL_ALREADY_EXISTS,
        409,
        'An account with this email already exists',
      );
    }
    throw err;
  }
}

export async function loginUser(input: LoginInput): Promise<UserPublic> {
  const user = await UserModel.findOne({ email: input.email }).exec();
  if (user === null) {
    throw new DomainError(ERROR_CODES.UNAUTHORIZED, 401, 'Invalid email or password');
  }
  const passwordOk = await bcrypt.compare(input.password, user.passwordHash);
  if (!passwordOk) {
    throw new DomainError(ERROR_CODES.UNAUTHORIZED, 401, 'Invalid email or password');
  }
  return toUserPublic(user);
}

export async function getUserById(userId: Types.ObjectId): Promise<UserPublic> {
  const user = await UserModel.findById(userId).lean().exec();
  if (user === null) {
    throw new DomainError(ERROR_CODES.UNAUTHORIZED, 401, 'User account not found');
  }
  return toUserPublic(user);
}
