import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemberRepository } from './member.repository.js';
import { prisma } from '../../lib/prisma.js';

vi.mock('../../lib/prisma.js', () => ({
  prisma: {
    member: {
      findMany: vi.fn(),
      count: vi.fn(),
    },
  },
}));

describe('MemberRepository - membershipStatus dynamic filter', () => {
  let repository: MemberRepository;
  const fixedNow = new Date('2026-12-09T12:00:00.000Z');

  beforeEach(() => {
    vi.clearAllMocks();
    repository = new MemberRepository();
  });

  it('filtra EXPIRED incluyendo tanto status EXPIRED como ACTIVE con endDate < now', async () => {
    (prisma.member.findMany as ReturnType<typeof vi.fn>).mockResolvedValue([]);
    (prisma.member.count as ReturnType<typeof vi.fn>).mockResolvedValue(0);

    await repository.getAllWithMembership(1, 10, 'EXPIRED', fixedNow);
    await repository.countWithMembership('EXPIRED', fixedNow);

    const expectedWhere = {
      deletedAt: null,
      membership: {
        is: {
          deletedAt: null,
          OR: [
            { status: 'EXPIRED' },
            { status: 'ACTIVE', endDate: { lt: fixedNow } },
          ],
        },
      },
    };

    expect(prisma.member.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expectedWhere }),
    );
    expect(prisma.member.count).toHaveBeenCalledWith({
      where: expectedWhere,
    });
  });

  it('filtra ACTIVE exigiendo status ACTIVE y endDate >= now', async () => {
    (prisma.member.findMany as ReturnType<typeof vi.fn>).mockResolvedValue([]);
    (prisma.member.count as ReturnType<typeof vi.fn>).mockResolvedValue(0);

    await repository.getAllWithMembership(1, 10, 'ACTIVE', fixedNow);
    await repository.countWithMembership('ACTIVE', fixedNow);

    const expectedWhere = {
      deletedAt: null,
      membership: {
        is: {
          deletedAt: null,
          status: 'ACTIVE',
          endDate: { gte: fixedNow },
        },
      },
    };

    expect(prisma.member.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expectedWhere }),
    );
    expect(prisma.member.count).toHaveBeenCalledWith({
      where: expectedWhere,
    });
  });

  it('filtra CANCELLED directamente por status CANCELLED y deletedAt null', async () => {
    (prisma.member.findMany as ReturnType<typeof vi.fn>).mockResolvedValue([]);
    (prisma.member.count as ReturnType<typeof vi.fn>).mockResolvedValue(0);

    await repository.getAllWithMembership(1, 10, 'CANCELLED', fixedNow);
    await repository.countWithMembership('CANCELLED', fixedNow);

    const expectedWhere = {
      deletedAt: null,
      membership: {
        is: {
          deletedAt: null,
          status: 'CANCELLED',
        },
      },
    };

    expect(prisma.member.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expectedWhere }),
    );
    expect(prisma.member.count).toHaveBeenCalledWith({
      where: expectedWhere,
    });
  });

  it('no aplica filtro de membresía cuando membershipStatus es undefined', async () => {
    (prisma.member.findMany as ReturnType<typeof vi.fn>).mockResolvedValue([]);
    (prisma.member.count as ReturnType<typeof vi.fn>).mockResolvedValue(0);

    await repository.getAllWithMembership(1, 10, undefined, fixedNow);
    await repository.countWithMembership(undefined, fixedNow);

    expect(prisma.member.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { deletedAt: null } }),
    );
    expect(prisma.member.count).toHaveBeenCalledWith({
      where: { deletedAt: null },
    });
  });
});
