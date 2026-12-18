import http from 'node:http';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { User } from '../../src/models/User.model.js';
import { authenticateSocket, initializeSocketServer } from '../../src/sockets/index.js';
import { signAccessToken, signRefreshToken } from '../../src/utils/jwt.js';
import { ROLES } from '../../src/constants/index.js';

describe('Socket.IO Authentication & Room Authorization', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('rejects socket handshake when no token is provided', async () => {
    const mockSocket = { handshake: { auth: {}, headers: {} }, data: {} };
    const next = vi.fn();

    await authenticateSocket(mockSocket, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(next.mock.calls[0][0]).toBeInstanceOf(Error);
    expect(next.mock.calls[0][0].message).toMatch(/UNAUTHORIZED/i);
  });

  it('rejects refresh tokens used for socket authentication', async () => {
    const refreshToken = signRefreshToken({
      userId: '507f1f77bcf86cd799439011',
      familyId: 'fam-socket',
    });
    const mockSocket = {
      handshake: { auth: { token: refreshToken }, headers: {} },
      data: {},
    };
    const next = vi.fn();

    await authenticateSocket(mockSocket, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(next.mock.calls[0][0]).toBeInstanceOf(Error);
    expect(next.mock.calls[0][0].message).toMatch(/UNAUTHORIZED/i);
  });

  it('authenticates valid Bearer access token and attaches user & organization context', async () => {
    const userId = '507f1f77bcf86cd799439011';
    const orgId = '507f1f77bcf86cd799439012';
    vi.spyOn(User, 'findById').mockReturnValue({
      lean: vi.fn().mockResolvedValue({
        _id: userId,
        name: 'Socket Ops',
        role: ROLES.MAINTENANCE_ENGINEER,
        organizationId: orgId,
        isActive: true,
      }),
    });

    const accessToken = signAccessToken({
      userId,
      role: ROLES.MAINTENANCE_ENGINEER,
      organizationId: orgId,
    });
    const mockSocket = {
      handshake: { auth: {}, headers: { authorization: `Bearer ${accessToken}` } },
      data: {},
    };
    const next = vi.fn();

    await authenticateSocket(mockSocket, next);

    expect(next).toHaveBeenCalledWith();
    expect(mockSocket.data.user).toEqual({
      id: userId,
      name: 'Socket Ops',
      role: ROLES.MAINTENANCE_ENGINEER,
      organizationId: orgId,
    });
  });

  it('initializes Socket.IO server attached to HTTP server cleanly', () => {
    const httpServer = http.createServer();
    const io = initializeSocketServer(httpServer);
    expect(io).toBeTruthy();
    io.close();
  });
});
