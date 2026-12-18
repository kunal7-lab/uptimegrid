import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';

const SALT_ROUNDS = env.isTest ? 6 : 10;

export async function hashPassword(plainPassword) {
  return bcrypt.hash(plainPassword, SALT_ROUNDS);
}

export async function verifyPassword(plainPassword, passwordHash) {
  if (!plainPassword || !passwordHash) return false;
  return bcrypt.compare(plainPassword, passwordHash);
}
