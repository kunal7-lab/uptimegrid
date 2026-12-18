import crypto from 'node:crypto';
import {
  ERROR_CODES,
  PUBLIC_REGISTRATION_ROLES,
  ROLES,
  VERIFICATION_STATUS,
} from '../constants/index.js';
import { env } from '../config/env.js';
import { User } from '../models/User.model.js';
import { Organization } from '../models/Organization.model.js';
import { RefreshSession } from '../models/RefreshSession.model.js';
import { AppError } from '../utils/AppError.js';
import { hashPassword, verifyPassword } from '../utils/password.js';
import {
  hashToken,
  parseDurationMs,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from '../utils/jwt.js';
import { recordAuditLog } from './audit.service.js';
import { verifyGoogleIdToken } from './googleAuth.service.js';

function slugifyOrgName(name) {
  const base = String(name)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  const suffix = crypto.randomBytes(3).toString('hex');
  return `${base || 'org'}-${suffix}`;
}

function sanitizeUserResponse(userDoc) {
  const obj = typeof userDoc.toObject === 'function' ? userDoc.toObject() : { ...userDoc };
  delete obj.passwordHash;
  return obj;
}

async function issueSessionTokens({ user, userAgent, ipAddress, familyId = crypto.randomUUID() }) {
  const accessToken = signAccessToken({
    userId: user._id,
    role: user.role,
    organizationId: user.organizationId,
  });
  const refreshToken = signRefreshToken({
    userId: user._id,
    familyId,
  });
  const tokenHash = hashToken(refreshToken);
  const expiresAt = new Date(Date.now() + parseDurationMs(env.JWT_REFRESH_EXPIRES_IN));

  await RefreshSession.create({
    userId: user._id,
    tokenHash,
    tokenFamily: familyId,
    userAgent: userAgent ? String(userAgent).slice(0, 300) : null,
    ipAddress: ipAddress || null,
    expiresAt,
  });

  return { accessToken, refreshToken, tokenHash };
}

export async function registerUser(payload, context = {}) {
  if (!PUBLIC_REGISTRATION_ROLES.includes(payload.role)) {
    throw new AppError(
      'Public registration cannot assign administrator privileges',
      403,
      ERROR_CODES.FORBIDDEN
    );
  }

  const normalizedEmail = payload.email.toLowerCase().trim();
  const existing = await User.findOne({ email: normalizedEmail }).lean();
  if (existing) {
    throw new AppError('An account with this email already exists', 409, ERROR_CODES.CONFLICT);
  }

  const passwordHash = await hashPassword(payload.password);

  let organization = null;
  if (payload.organization) {
    const orgPayload = payload.organization;
    organization = await Organization.create({
      name: orgPayload.name,
      slug: slugifyOrgName(orgPayload.name),
      type: orgPayload.type,
      industrySector: orgPayload.industrySector || 'General Manufacturing',
      registrationNumber: orgPayload.registrationNumber,
      contactEmail: (orgPayload.contactEmail || normalizedEmail).toLowerCase(),
      contactPhone: orgPayload.contactPhone,
      address: orgPayload.address,
      location: {
        type: 'Point',
        coordinates: [orgPayload.coordinates.longitude, orgPayload.coordinates.latitude],
      },
      verificationStatus: VERIFICATION_STATUS.UNVERIFIED,
    });
  }

  const user = await User.create({
    name: payload.name,
    email: normalizedEmail,
    passwordHash,
    role: payload.role,
    organizationId: organization?._id || null,
    phone: payload.phone,
    jobTitle: payload.jobTitle,
    lastLoginAt: new Date(),
  });

  if (organization) {
    organization.createdBy = user._id;
    await organization.save();
  }

  const { accessToken, refreshToken } = await issueSessionTokens({
    user,
    userAgent: context.userAgent,
    ipAddress: context.ipAddress,
  });

  await recordAuditLog({
    actorUserId: user._id,
    actorRole: user.role,
    organizationId: user.organizationId,
    action: 'AUTH_REGISTER',
    resourceType: 'User',
    resourceId: user._id,
    ipAddress: context.ipAddress,
    requestId: context.requestId,
  });

  return {
    user: sanitizeUserResponse(user),
    organization: organization ? organization.toObject() : null,
    accessToken,
    refreshToken,
  };
}

export async function loginUser({ email, password }, context = {}) {
  const normalizedEmail = email.toLowerCase().trim();
  const user = await User.findOne({ email: normalizedEmail }).select('+passwordHash');

  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    await recordAuditLog({
      action: 'AUTH_LOGIN_FAILED',
      resourceType: 'User',
      status: 'FAILURE',
      metadata: { email: normalizedEmail },
      ipAddress: context.ipAddress,
      requestId: context.requestId,
    });
    throw new AppError('Invalid email or password', 401, ERROR_CODES.UNAUTHORIZED);
  }

  if (!user.isActive) {
    throw new AppError('Account is deactivated', 403, ERROR_CODES.FORBIDDEN);
  }

  user.lastLoginAt = new Date();
  await user.save();

  const { accessToken, refreshToken } = await issueSessionTokens({
    user,
    userAgent: context.userAgent,
    ipAddress: context.ipAddress,
  });

  await recordAuditLog({
    actorUserId: user._id,
    actorRole: user.role,
    organizationId: user.organizationId,
    action: 'AUTH_LOGIN',
    resourceType: 'User',
    resourceId: user._id,
    ipAddress: context.ipAddress,
    requestId: context.requestId,
  });

  return {
    user: sanitizeUserResponse(user),
    accessToken,
    refreshToken,
  };
}

export async function authenticateWithGoogle(
  { credential, role = ROLES.MAINTENANCE_ENGINEER },
  context = {},
  deps = {}
) {
  if (!PUBLIC_REGISTRATION_ROLES.includes(role)) {
    throw new AppError(
      'Public Google sign-in cannot assign administrator privileges',
      403,
      ERROR_CODES.FORBIDDEN
    );
  }

  const googleProfile = await verifyGoogleIdToken(credential, deps);

  let user = await User.findOne({
    $or: [{ googleId: googleProfile.googleId }, { email: googleProfile.email }],
  }).select('+passwordHash');

  let isNewUser = false;

  if (user) {
    if (!user.isActive) {
      throw new AppError('Account is deactivated', 403, ERROR_CODES.FORBIDDEN);
    }
    if (user.googleId && user.googleId !== googleProfile.googleId) {
      throw new AppError(
        'Email is already linked to a different Google account',
        409,
        ERROR_CODES.CONFLICT
      );
    }
    if (!user.googleId) {
      user.googleId = googleProfile.googleId;
      user.authProvider = user.passwordHash ? 'BOTH' : 'GOOGLE';
    }
    user.lastLoginAt = new Date();
    await user.save();
  } else {
    isNewUser = true;
    user = await User.create({
      name: googleProfile.name,
      email: googleProfile.email,
      passwordHash: null,
      googleId: googleProfile.googleId,
      authProvider: 'GOOGLE',
      role,
      organizationId: null,
      lastLoginAt: new Date(),
    });
  }

  const { accessToken, refreshToken } = await issueSessionTokens({
    user,
    userAgent: context.userAgent,
    ipAddress: context.ipAddress,
  });

  await recordAuditLog({
    actorUserId: user._id,
    actorRole: user.role,
    organizationId: user.organizationId,
    action: isNewUser ? 'AUTH_REGISTER_GOOGLE' : 'AUTH_LOGIN_GOOGLE',
    resourceType: 'User',
    resourceId: user._id,
    ipAddress: context.ipAddress,
    requestId: context.requestId,
  });

  return {
    user: sanitizeUserResponse(user),
    accessToken,
    refreshToken,
    isNewUser,
  };
}

export async function rotateRefreshSession(rawRefreshToken, context = {}) {
  if (!rawRefreshToken) {
    throw new AppError('Refresh token is required', 401, ERROR_CODES.UNAUTHORIZED);
  }

  const payload = verifyRefreshToken(rawRefreshToken);
  const currentHash = hashToken(rawRefreshToken);

  const session = await RefreshSession.findOne({ tokenHash: currentHash });
  if (!session) {
    throw new AppError('Refresh session not found', 401, ERROR_CODES.UNAUTHORIZED);
  }

  if (session.revokedAt) {
    // Reuse detection: revoke every active session in this token family
    await RefreshSession.updateMany(
      { tokenFamily: session.tokenFamily, revokedAt: null },
      { $set: { revokedAt: new Date(), revokedReason: 'reuse_detected' } }
    );
    throw new AppError(
      'Refresh token reuse detected; session family revoked',
      401,
      ERROR_CODES.UNAUTHORIZED
    );
  }

  if (session.expiresAt <= new Date()) {
    throw new AppError('Refresh session expired', 401, ERROR_CODES.UNAUTHORIZED);
  }

  const user = await User.findById(payload.sub);
  if (!user || !user.isActive) {
    throw new AppError('User account is inactive or missing', 401, ERROR_CODES.UNAUTHORIZED);
  }

  const { accessToken, refreshToken: newRefreshToken, tokenHash: newHash } =
    await issueSessionTokens({
      user,
      userAgent: context.userAgent,
      ipAddress: context.ipAddress,
      familyId: session.tokenFamily,
    });

  session.revokedAt = new Date();
  session.revokedReason = 'rotated';
  session.replacedByTokenHash = newHash;
  await session.save();

  return {
    user: sanitizeUserResponse(user),
    accessToken,
    refreshToken: newRefreshToken,
  };
}

export async function logoutSession(rawRefreshToken, userId = null, context = {}) {
  if (rawRefreshToken) {
    const tokenHash = hashToken(rawRefreshToken);
    await RefreshSession.updateOne(
      { tokenHash, revokedAt: null },
      { $set: { revokedAt: new Date(), revokedReason: 'logout' } }
    );
  }

  if (userId) {
    await recordAuditLog({
      actorUserId: userId,
      action: 'AUTH_LOGOUT',
      resourceType: 'RefreshSession',
      ipAddress: context.ipAddress,
      requestId: context.requestId,
    });
  }
}

export async function getCurrentUserProfile(userId) {
  const user = await User.findById(userId).populate('organizationId').lean();
  if (!user) {
    throw new AppError('User not found', 404, ERROR_CODES.NOT_FOUND);
  }
  return user;
}

export async function updateUserProfile(userId, updates) {
  const allowedUpdates = {};
  if (updates.name !== undefined) allowedUpdates.name = updates.name;
  if (updates.phone !== undefined) allowedUpdates.phone = updates.phone;
  if (updates.jobTitle !== undefined) allowedUpdates.jobTitle = updates.jobTitle;

  const updated = await User.findByIdAndUpdate(
    userId,
    { $set: allowedUpdates },
    { new: true, runValidators: true }
  ).lean();

  if (!updated) {
    throw new AppError('User not found', 404, ERROR_CODES.NOT_FOUND);
  }
  return updated;
}

export async function changeUserPassword(userId, { currentPassword, newPassword }, context = {}) {
  const user = await User.findById(userId).select('+passwordHash');
  if (!user) {
    throw new AppError('User not found', 404, ERROR_CODES.NOT_FOUND);
  }
  if (!user.passwordHash) {
    throw new AppError(
      'This account uses Google Sign-In and does not have a local password configured',
      400,
      ERROR_CODES.BAD_REQUEST
    );
  }

  const validCurrent = await verifyPassword(currentPassword, user.passwordHash);
  if (!validCurrent) {
    throw new AppError('Current password is incorrect', 401, ERROR_CODES.UNAUTHORIZED);
  }

  user.passwordHash = await hashPassword(newPassword);
  await user.save();

  await RefreshSession.updateMany(
    { userId: user._id, revokedAt: null },
    { $set: { revokedAt: new Date(), revokedReason: 'password_changed' } }
  );

  await recordAuditLog({
    actorUserId: user._id,
    actorRole: user.role,
    organizationId: user.organizationId,
    action: 'AUTH_PASSWORD_CHANGED',
    resourceType: 'User',
    resourceId: user._id,
    ipAddress: context.ipAddress,
    requestId: context.requestId,
  });

  return { sessionsRevoked: true };
}
