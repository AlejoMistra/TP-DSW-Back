import { describe, it, expect, vi, beforeEach } from 'vitest';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { AuthService } from './auth.service.js';
import type { AuthRepository, UserWithIdentity } from './auth.repository.js';
import {
  BadRequestError,
  ForbiddenError,
  UnauthorizedError,
} from '../../utils/errors.js';

vi.mock('bcrypt', () => ({
  default: {
    hash: vi.fn(),
    compare: vi.fn(),
  },
}));

vi.mock('jsonwebtoken', () => ({
  default: {
    sign: vi.fn(),
  },
}));

function buildUser(
  overrides: Partial<UserWithIdentity> = {},
): UserWithIdentity {
  return {
    id: 1,
    email: 'member@example.com',
    passwordHash: 'hashed-password',
    accountStatus: 'ACTIVE',
    role: 'MEMBER',
    isActive: true,
    failedLoginAttempts: 0,
    lockedUntil: null,
    lastLoginAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    deletedAt: null,
    member: null,
    instructor: null,
    ...overrides,
  } as UserWithIdentity;
}

describe('AuthService', () => {
  let authRepository: {
    [K in keyof AuthRepository]: ReturnType<typeof vi.fn>;
  };
  let authService: AuthService;

  beforeEach(() => {
    vi.clearAllMocks();
    authRepository = {
      findByEmailWithRelations: vi.fn(),
      findByIdWithRelations: vi.fn(),
      activateUser: vi.fn(),
      recordLoginSuccess: vi.fn(),
      recordFailedLogin: vi.fn(),
    };
    authService = new AuthService(authRepository as unknown as AuthRepository);
  });

  describe('login', () => {
    it('throws UnauthorizedError when user does not exist', async () => {
      authRepository.findByEmailWithRelations.mockResolvedValue(null);

      await expect(
        authService.login({ email: 'nobody@example.com', password: 'x' }),
      ).rejects.toThrow(UnauthorizedError);
    });

    it('allows login when account is pending activation and signs PRE_AUTH token', async () => {
      authRepository.findByEmailWithRelations.mockResolvedValue(
        buildUser({ accountStatus: 'PENDING_ACTIVATION', member: { id: 25 } as never }),
      );
      vi.mocked(bcrypt.compare).mockResolvedValue(true as never);
      vi.mocked(jwt.sign).mockReturnValue('signed-token' as never);

      const result = await authService.login({
        email: 'member@example.com',
        password: 'member123',
      });

      expect(authRepository.recordLoginSuccess).toHaveBeenCalledWith(1);
      expect(jwt.sign).toHaveBeenCalledWith(
        { userId: 1, role: 'PRE_AUTH' },
        expect.any(String),
        expect.any(Object),
      );
      expect(result).toEqual({
        token: 'signed-token',
      });
      expect(result).not.toHaveProperty('user');
    });

    it('throws ForbiddenError when account is disabled', async () => {
      authRepository.findByEmailWithRelations.mockResolvedValue(
        buildUser({ isActive: false }),
      );

      await expect(
        authService.login({ email: 'member@example.com', password: 'x' }),
      ).rejects.toThrow(ForbiddenError);
    });

    it('throws ForbiddenError when account is soft-deleted', async () => {
      authRepository.findByEmailWithRelations.mockResolvedValue(
        buildUser({ deletedAt: new Date(), isActive: true }),
      );

      await expect(
        authService.login({ email: 'member@example.com', password: 'x' }),
      ).rejects.toThrow(ForbiddenError);
    });

    it('throws ForbiddenError when account is SUSPENDED', async () => {
      authRepository.findByEmailWithRelations.mockResolvedValue(
        buildUser({ accountStatus: 'SUSPENDED', isActive: true }),
      );

      await expect(
        authService.login({ email: 'member@example.com', password: 'x' }),
      ).rejects.toThrow(ForbiddenError);
    });

    it('throws ForbiddenError when account is locked', async () => {
      authRepository.findByEmailWithRelations.mockResolvedValue(
        buildUser({ lockedUntil: new Date(Date.now() + 60_000) }),
      );

      await expect(
        authService.login({ email: 'member@example.com', password: 'x' }),
      ).rejects.toThrow(ForbiddenError);
    });

    it('throws UnauthorizedError and records failed attempt on wrong password', async () => {
      authRepository.findByEmailWithRelations.mockResolvedValue(
        buildUser({ failedLoginAttempts: 2 }),
      );
      vi.mocked(bcrypt.compare).mockResolvedValue(false as never);

      await expect(
        authService.login({ email: 'member@example.com', password: 'wrong' }),
      ).rejects.toThrow(UnauthorizedError);

      expect(authRepository.recordFailedLogin).toHaveBeenCalledWith(1, 3, null);
    });

    it('locks the account once max failed attempts is reached', async () => {
      authRepository.findByEmailWithRelations.mockResolvedValue(
        buildUser({ failedLoginAttempts: 4 }),
      );
      vi.mocked(bcrypt.compare).mockResolvedValue(false as never);

      await expect(
        authService.login({ email: 'member@example.com', password: 'wrong' }),
      ).rejects.toThrow(UnauthorizedError);

      const [, , lockedUntil] = authRepository.recordFailedLogin.mock.calls[0];
      expect(lockedUntil).toBeInstanceOf(Date);
    });

    it('returns only token on successful login', async () => {
      authRepository.findByEmailWithRelations.mockResolvedValue(
        buildUser({ member: { id: 25 } as never }),
      );
      vi.mocked(bcrypt.compare).mockResolvedValue(true as never);
      vi.mocked(jwt.sign).mockReturnValue('signed-token' as never);

      const result = await authService.login({
        email: 'member@example.com',
        password: 'correct',
      });

      expect(authRepository.recordLoginSuccess).toHaveBeenCalledWith(1);
      expect(jwt.sign).toHaveBeenCalledWith(
        { userId: 1, role: 'MEMBER' },
        expect.any(String),
        expect.any(Object),
      );
      expect(result).toEqual({
        token: 'signed-token',
      });
      expect(result).not.toHaveProperty('user');
    });
  });

  describe('activateAccount', () => {
    it('throws BadRequestError when newPassword is the default member password', async () => {
      await expect(
        authService.activateAccount(1, { newPassword: 'member123' }),
      ).rejects.toThrow('La nueva contraseña debe ser diferente a la contraseña temporal por defecto');
    });

    it('throws BadRequestError when newPassword is the default instructor password', async () => {
      await expect(
        authService.activateAccount(1, { newPassword: 'instructor123' }),
      ).rejects.toThrow('La nueva contraseña debe ser diferente a la contraseña temporal por defecto');
    });

    it('throws BadRequestError when activateUser fails (e.g. user already active or not found)', async () => {
      authRepository.activateUser.mockRejectedValue(new Error('Record to update not found'));

      await expect(
        authService.activateAccount(1, { newPassword: 'NewSecurePassword123!' }),
      ).rejects.toThrow('No se pudo activar la cuenta o la cuenta ya se encuentra activa');
    });

    it('activates the account when password is valid and returns token and message without user', async () => {
      authRepository.activateUser.mockResolvedValue(buildUser({ accountStatus: 'ACTIVE' }));
      vi.mocked(bcrypt.hash).mockResolvedValue('new-hash' as never);
      vi.mocked(jwt.sign).mockReturnValue('activated-token' as never);

      const result = await authService.activateAccount(1, {
        newPassword: 'NewSecurePassword123!',
      });

      expect(bcrypt.hash).toHaveBeenCalledWith('NewSecurePassword123!', expect.any(Number));
      expect(authRepository.activateUser).toHaveBeenCalledWith(1, 'new-hash');
      expect(authRepository.recordLoginSuccess).toHaveBeenCalledWith(1);
      expect(result.token).toBe('activated-token');
      expect(result.message).toMatch(/activada/);
      expect(result).not.toHaveProperty('user');
    });
  });

  describe('getCurrentUser', () => {
    it('returns AuthUserDTO without passwordHash for an ACTIVE user', async () => {
      authRepository.findByIdWithRelations.mockResolvedValue(
        buildUser({
          id: 7,
          email: 'admin@example.com',
          role: 'ADMIN',
          accountStatus: 'ACTIVE',
          member: null,
          instructor: null,
        }),
      );

      const result = await authService.getCurrentUser(7);

      expect(authRepository.findByIdWithRelations).toHaveBeenCalledWith(7);
      expect(result).toEqual({
        id: 7,
        email: 'admin@example.com',
        role: 'ADMIN',
        accountStatus: 'ACTIVE',
        memberId: null,
        instructorId: null,
      });
      expect(result).not.toHaveProperty('passwordHash');
    });

    it('returns AuthUserDTO for a PENDING_ACTIVATION user', async () => {
      authRepository.findByIdWithRelations.mockResolvedValue(
        buildUser({
          id: 9,
          role: 'MEMBER',
          accountStatus: 'PENDING_ACTIVATION',
          member: { id: 42 } as never,
        }),
      );

      const result = await authService.getCurrentUser(9);

      expect(result).toEqual({
        id: 9,
        email: 'member@example.com',
        role: 'MEMBER',
        accountStatus: 'PENDING_ACTIVATION',
        memberId: 42,
        instructorId: null,
      });
    });

    it('throws UnauthorizedError when user is not found', async () => {
      authRepository.findByIdWithRelations.mockResolvedValue(null);

      await expect(authService.getCurrentUser(999)).rejects.toThrow(
        UnauthorizedError,
      );
    });

    it('throws ForbiddenError when user is disabled', async () => {
      authRepository.findByIdWithRelations.mockResolvedValue(
        buildUser({ isActive: false }),
      );

      await expect(authService.getCurrentUser(1)).rejects.toThrow(
        ForbiddenError,
      );
    });

    it('throws ForbiddenError when user is soft-deleted', async () => {
      authRepository.findByIdWithRelations.mockResolvedValue(
        buildUser({ deletedAt: new Date() }),
      );

      await expect(authService.getCurrentUser(1)).rejects.toThrow(
        ForbiddenError,
      );
    });

    it('throws ForbiddenError when user is SUSPENDED', async () => {
      authRepository.findByIdWithRelations.mockResolvedValue(
        buildUser({ accountStatus: 'SUSPENDED' }),
      );

      await expect(authService.getCurrentUser(1)).rejects.toThrow(
        ForbiddenError,
      );
    });
  });
});
