import crypto from 'node:crypto';
import { prisma, runInTransaction } from '../config/database.js';
import { env } from '../config/env.js';
import {
  ERROR_CODES,
  PUBLIC_REGISTRATION_ROLES,
  ROLES,
  VERIFICATION_STATUS,
} from '../constants/index.js';
import { AppError } from '../utils/AppError.js';
import {
  hashToken,
  parseDurationMs,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from '../utils/jwt.js';
import { hashPassword, verifyPassword } from '../utils/password.js';
import { toOrganizationDto, toUserDto } from '../utils/prismaMappers.js';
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

async function issueSessionTokens({
  db = prisma,
  user,
  userAgent,
  ipAddress,
  familyId = crypto.randomUUID(),
}) {
  const accessToken = signAccessToken({
    userId: user.id,
    role: user.role,
    organizationId: user.organizationId,
  });
  const refreshToken = signRefreshToken({
    userId: user.id,
    familyId,
  });
  const tokenHash = hashToken(refreshToken);
  const expiresAt = new Date(Date.now() + parseDurationMs(env.JWT_REFRESH_EXPIRES_IN));

  await db.refreshSession.create({
    data: {
      userId: user.id,
      tokenHash,
      tokenFamily: familyId,
      userAgent: userAgent ? String(userAgent).slice(0, 300) : null,
      ipAddress: ipAddress || null,
      expiresAt,
    },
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
  const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
  if (existing) {
    throw new AppError('An account with this email already exists', 409, ERROR_CODES.CONFLICT);
  }

  const passwordHash = await hashPassword(payload.password);

  const { user, organization } = await runInTransaction(async (tx) => {
    let createdOrg = null;
    if (payload.organization) {
      const orgPayload = payload.organization;
      createdOrg = await tx.organization.create({
        data: {
          name: orgPayload.name,
          slug: slugifyOrgName(orgPayload.name),
          type: orgPayload.type,
          industrySector: orgPayload.industrySector || 'General Manufacturing',
          registrationNumber: orgPayload.registrationNumber || null,
          contactEmail: (orgPayload.contactEmail || normalizedEmail).toLowerCase(),
          contactPhone: orgPayload.contactPhone,
          address: orgPayload.address,
          addressCity: orgPayload.address?.city || '',
          addressIndustrialZone: orgPayload.address?.industrialZone || null,
          longitude: Number(orgPayload.coordinates.longitude),
          latitude: Number(orgPayload.coordinates.latitude),
          verificationStatus: VERIFICATION_STATUS.UNVERIFIED,
        },
      });
    }

    const createdUser = await tx.user.create({
      data: {
        name: payload.name,
        email: normalizedEmail,
        passwordHash,
        role: payload.role,
        organizationId: createdOrg?.id || null,
        phone: payload.phone || null,
        jobTitle: payload.jobTitle || null,
        lastLoginAt: new Date(),
      },
    });

    if (createdOrg) {
      createdOrg = await tx.organization.update({
        where: { id: createdOrg.id },
        data: { createdById: createdUser.id },
      });
    }

    return { user: createdUser, organization: createdOrg };
  });

  const { accessToken, refreshToken } = await issueSessionTokens({
    user,
    userAgent: context.userAgent,
    ipAddress: context.ipAddress,
  });

  await recordAuditLog({
    actorUserId: user.id,
    actorRole: user.role,
    organizationId: user.organizationId,
    action: 'AUTH_REGISTER',
    resourceType: 'User',
    resourceId: user.id,
    ipAddress: context.ipAddress,
    requestId: context.requestId,
  });

  return {
    user: toUserDto(user),
    organization: organization ? toOrganizationDto(organization) : null,
    accessToken,
    refreshToken,
  };
}

export async function loginUser({ email, password }, context = {}) {
  const normalizedEmail = email.toLowerCase().trim();
  const user = await prisma.user.findUnique({ where: { email: normalizedEmail } });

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

  const updatedUser = await prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() },
  });

  const { accessToken, refreshToken } = await issueSessionTokens({
    user: updatedUser,
    userAgent: context.userAgent,
    ipAddress: context.ipAddress,
  });

  await recordAuditLog({
    actorUserId: updatedUser.id,
    actorRole: updatedUser.role,
    organizationId: updatedUser.organizationId,
    action: 'AUTH_LOGIN',
    resourceType: 'User',
    resourceId: updatedUser.id,
    ipAddress: context.ipAddress,
    requestId: context.requestId,
  });

  return {
    user: toUserDto(updatedUser),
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

  let user = await prisma.user.findFirst({
    where: {
      OR: [{ googleId: googleProfile.googleId }, { email: googleProfile.email }],
    },
  });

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
    user = await prisma.user.update({
      where: { id: user.id },
      data: {
        googleId: user.googleId || googleProfile.googleId,
        authProvider: !user.googleId ? (user.passwordHash ? 'BOTH' : 'GOOGLE') : user.authProvider,
        lastLoginAt: new Date(),
      },
    });
  } else {
    isNewUser = true;
    user = await prisma.user.create({
      data: {
        name: googleProfile.name,
        email: googleProfile.email,
        passwordHash: null,
        googleId: googleProfile.googleId,
        authProvider: 'GOOGLE',
        role,
        organizationId: null,
        lastLoginAt: new Date(),
      },
    });
  }

  const { accessToken, refreshToken } = await issueSessionTokens({
    user,
    userAgent: context.userAgent,
    ipAddress: context.ipAddress,
  });

  await recordAuditLog({
    actorUserId: user.id,
    actorRole: user.role,
    organizationId: user.organizationId,
    action: isNewUser ? 'AUTH_REGISTER_GOOGLE' : 'AUTH_LOGIN_GOOGLE',
    resourceType: 'User',
    resourceId: user.id,
    ipAddress: context.ipAddress,
    requestId: context.requestId,
  });

  return {
    user: toUserDto(user),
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

  const session = await prisma.refreshSession.findUnique({
    where: { tokenHash: currentHash },
  });
  if (!session) {
    throw new AppError('Refresh session not found', 401, ERROR_CODES.UNAUTHORIZED);
  }

  if (session.revokedAt) {
    await prisma.refreshSession.updateMany({
      where: { tokenFamily: session.tokenFamily, revokedAt: null },
      data: { revokedAt: new Date(), revokedReason: 'reuse_detected' },
    });
    throw new AppError(
      'Refresh token reuse detected; session family revoked',
      401,
      ERROR_CODES.UNAUTHORIZED
    );
  }

  if (session.expiresAt <= new Date()) {
    throw new AppError('Refresh session expired', 401, ERROR_CODES.UNAUTHORIZED);
  }

  const user = await prisma.user.findUnique({ where: { id: payload.sub } });
  if (!user || !user.isActive) {
    throw new AppError('User account is inactive or missing', 401, ERROR_CODES.UNAUTHORIZED);
  }

  const { accessToken, refreshToken: newRefreshToken } = await runInTransaction(async (tx) => {
    const issued = await issueSessionTokens({
      db: tx,
      user,
      userAgent: context.userAgent,
      ipAddress: context.ipAddress,
      familyId: session.tokenFamily,
    });

    await tx.refreshSession.update({
      where: { id: session.id },
      data: {
        revokedAt: new Date(),
        revokedReason: 'rotated',
        replacedByTokenHash: issued.tokenHash,
      },
    });

    return issued;
  });

  return {
    user: toUserDto(user),
    accessToken,
    refreshToken: newRefreshToken,
  };
}

export async function logoutSession(rawRefreshToken, userId = null, context = {}) {
  if (rawRefreshToken) {
    const tokenHash = hashToken(rawRefreshToken);
    await prisma.refreshSession.updateMany({
      where: { tokenHash, revokedAt: null },
      data: { revokedAt: new Date(), revokedReason: 'logout' },
    });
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
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { organization: true },
  });
  if (!user) {
    throw new AppError('User not found', 404, ERROR_CODES.NOT_FOUND);
  }
  return toUserDto(user);
}

export async function updateUserProfile(userId, updates) {
  const allowedUpdates = {};
  if (updates.name !== undefined) allowedUpdates.name = updates.name;
  if (updates.phone !== undefined) allowedUpdates.phone = updates.phone;
  if (updates.jobTitle !== undefined) allowedUpdates.jobTitle = updates.jobTitle;

  const existing = await prisma.user.findUnique({ where: { id: userId } });
  if (!existing) {
    throw new AppError('User not found', 404, ERROR_CODES.NOT_FOUND);
  }

  const updated = await prisma.user.update({
    where: { id: userId },
    data: allowedUpdates,
  });

  return toUserDto(updated);
}

export async function changeUserPassword(userId, { currentPassword, newPassword }, context = {}) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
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

  const nextHash = await hashPassword(newPassword);
  await runInTransaction(async (tx) => {
    await tx.user.update({
      where: { id: user.id },
      data: { passwordHash: nextHash },
    });
    await tx.refreshSession.updateMany({
      where: { userId: user.id, revokedAt: null },
      data: { revokedAt: new Date(), revokedReason: 'password_changed' },
    });
  });

  await recordAuditLog({
    actorUserId: user.id,
    actorRole: user.role,
    organizationId: user.organizationId,
    action: 'AUTH_PASSWORD_CHANGED',
    resourceType: 'User',
    resourceId: user.id,
    ipAddress: context.ipAddress,
    requestId: context.requestId,
  });

  return { sessionsRevoked: true };
}
