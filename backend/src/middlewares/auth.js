import { prisma } from '../config/database.js';
import { ERROR_CODES } from '../constants/index.js';
import { AppError } from '../utils/AppError.js';
import { verifyAccessToken } from '../utils/jwt.js';

export async function authenticate(req, _res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next(new AppError('Authentication required', 401, ERROR_CODES.UNAUTHORIZED));
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return next(new AppError('Authentication token missing', 401, ERROR_CODES.UNAUTHORIZED));
  }

  const payload = verifyAccessToken(token);
  const user = await prisma.user.findUnique({
    where: { id: payload.sub },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      organizationId: true,
      isActive: true,
    },
  });

  if (!user || !user.isActive) {
    return next(new AppError('Account is inactive or not found', 401, ERROR_CODES.UNAUTHORIZED));
  }

  req.user = {
    id: String(user.id),
    name: user.name,
    email: user.email,
    role: user.role,
    organizationId: user.organizationId ? String(user.organizationId) : null,
  };

  return next();
}

export function authorize(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required', 401, ERROR_CODES.UNAUTHORIZED));
    }
    if (allowedRoles.length > 0 && !allowedRoles.includes(req.user.role)) {
      return next(
        new AppError(
          'You do not have permission to perform this action',
          403,
          ERROR_CODES.FORBIDDEN
        )
      );
    }
    return next();
  };
}

export function requireOrganization(req, _res, next) {
  if (!req.user?.organizationId) {
    return next(
      new AppError(
        'An associated organization is required for this operation',
        403,
        ERROR_CODES.FORBIDDEN
      )
    );
  }
  return next();
}
