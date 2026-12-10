import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ExerciseRepository } from './exercise.repository.js';
import { prisma } from '../../lib/prisma.js';

vi.mock('../../lib/prisma.js', () => ({
  prisma: {
    exercise: {
      findMany: vi.fn(),
      count: vi.fn(),
    },
  },
}));

describe('ExerciseRepository', () => {
  let repository: ExerciseRepository;

  beforeEach(() => {
    vi.clearAllMocks();
    repository = new ExerciseRepository();
  });

  describe('findAll', () => {
    it('filtra por name y muscleGroup sin usar mode: insensitive (compatible con MySQL)', async () => {
      (prisma.exercise.findMany as ReturnType<typeof vi.fn>).mockResolvedValue(
        [],
      );

      await repository.findAll({
        filter: {
          name: 'press',
          muscleGroup: 'pecho',
          difficultyLevel: 'intermediate',
        },
        page: 1,
        limit: 10,
      });

      const callArg = (prisma.exercise.findMany as ReturnType<typeof vi.fn>)
        .mock.calls[0]?.[0];

      expect(callArg.where).toEqual({
        deletedAt: null,
        name: { contains: 'press' },
        muscleGroup: { contains: 'pecho' },
        difficultyLevel: 'INTERMEDIATE',
      });
      expect(callArg.where.name).not.toHaveProperty('mode');
      expect(callArg.where.muscleGroup).not.toHaveProperty('mode');
    });
  });

  describe('count', () => {
    it('cuenta filtrando por name y muscleGroup sin usar mode: insensitive', async () => {
      (prisma.exercise.count as ReturnType<typeof vi.fn>).mockResolvedValue(3);

      const total = await repository.count({
        name: 'sentadilla',
        muscleGroup: 'piernas',
        difficultyLevel: 'beginner',
      });

      expect(total).toBe(3);

      const callArg = (prisma.exercise.count as ReturnType<typeof vi.fn>).mock
        .calls[0]?.[0];

      expect(callArg.where).toEqual({
        deletedAt: null,
        name: { contains: 'sentadilla' },
        muscleGroup: { contains: 'piernas' },
        difficultyLevel: 'BEGINNER',
      });
      expect(callArg.where.name).not.toHaveProperty('mode');
      expect(callArg.where.muscleGroup).not.toHaveProperty('mode');
    });
  });
});
