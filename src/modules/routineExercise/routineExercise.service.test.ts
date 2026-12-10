import { describe, it, expect, vi, beforeEach } from 'vitest';
import { RoutineExerciseService } from './routineExercise.service.js';
import type { RoutineExerciseRepository } from './routineExercise.repository.js';
import type { InstructorRepository } from '../instructor/instructor.repository.js';
import {
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from '../../utils/errors.js';
import { prisma } from '../../lib/prisma.js';

vi.mock('../../lib/prisma.js', () => ({
  prisma: {
    routine: {
      findFirst: vi.fn(),
    },
    exercise: {
      findFirst: vi.fn(),
    },
    routineExercise: {
      findFirst: vi.fn(),
    },
  },
}));

function buildRoutineExercise(overrides: Record<string, unknown> = {}) {
  return {
    id: 1,
    routineId: 10,
    exerciseId: 5,
    order: 1,
    reps: 12,
    sets: 3,
    weight: 40,
    notes: 'Controlado',
    createdAt: new Date(),
    updatedAt: new Date(),
    deletedAt: null,
    ...overrides,
  };
}

describe('RoutineExerciseService', () => {
  let repository: {
    [K in keyof RoutineExerciseRepository]: ReturnType<typeof vi.fn>;
  };
  let instructorRepository: {
    findByUserId: ReturnType<typeof vi.fn>;
  };
  let service: RoutineExerciseService;

  beforeEach(() => {
    vi.clearAllMocks();
    repository = {
      findAll: vi.fn(),
      findOne: vi.fn(),
      findByRoutineId: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      remove: vi.fn(),
    };
    instructorRepository = {
      findByUserId: vi.fn(),
    };
    service = new RoutineExerciseService(
      repository as unknown as RoutineExerciseRepository,
      instructorRepository as unknown as InstructorRepository,
    );
  });

  describe('create', () => {
    it('lanza UnauthorizedError si el rol no es INSTRUCTOR', async () => {
      await expect(
        service.create(
          { routineId: 10, exerciseId: 5 },
          { userId: 1, role: 'ADMIN' },
        ),
      ).rejects.toThrow(UnauthorizedError);
    });

    it('lanza NotFoundError si no existe instructor para el userId', async () => {
      instructorRepository.findByUserId.mockResolvedValue(null);

      await expect(
        service.create(
          { routineId: 10, exerciseId: 5 },
          { userId: 2, role: 'INSTRUCTOR' },
        ),
      ).rejects.toThrow(NotFoundError);
    });

    it('lanza ForbiddenError si el instructor autenticado no es dueño de la rutina', async () => {
      instructorRepository.findByUserId.mockResolvedValue({ id: 20, userId: 2 });
      (prisma.routine.findFirst as ReturnType<typeof vi.fn>).mockResolvedValue({
        id: 10,
        instructorId: 99,
        deletedAt: null,
      });

      await expect(
        service.create(
          { routineId: 10, exerciseId: 5 },
          { userId: 2, role: 'INSTRUCTOR' },
        ),
      ).rejects.toThrow(ForbiddenError);
    });

    it('crea el ejercicio en la rutina si el instructor autenticado es propietario', async () => {
      instructorRepository.findByUserId.mockResolvedValue({ id: 20, userId: 2 });
      (prisma.routine.findFirst as ReturnType<typeof vi.fn>).mockResolvedValue({
        id: 10,
        instructorId: 20,
        deletedAt: null,
      });
      (prisma.exercise.findFirst as ReturnType<typeof vi.fn>).mockResolvedValue({
        id: 5,
        deletedAt: null,
      });
      repository.create.mockResolvedValue(buildRoutineExercise());

      const result = await service.create(
        { routineId: 10, exerciseId: 5, sets: 3, reps: 12 },
        { userId: 2, role: 'INSTRUCTOR' },
      );

      expect(instructorRepository.findByUserId).toHaveBeenCalledWith(2);
      expect(repository.create).toHaveBeenCalledWith({
        routineId: 10,
        exerciseId: 5,
        sets: 3,
        reps: 12,
      });
      expect(result.id).toBe(1);
    });
  });

  describe('update', () => {
    it('lanza ForbiddenError si el instructor no es dueño de la rutina', async () => {
      (
        prisma.routineExercise.findFirst as ReturnType<typeof vi.fn>
      ).mockResolvedValue({
        id: 1,
        routineId: 10,
        deletedAt: null,
        routine: { id: 10, instructorId: 99, deletedAt: null },
      });
      instructorRepository.findByUserId.mockResolvedValue({ id: 20, userId: 2 });

      await expect(
        service.update(1, { sets: 4 }, { userId: 2, role: 'INSTRUCTOR' }),
      ).rejects.toThrow(ForbiddenError);
    });

    it('actualiza el ejercicio si el instructor es dueño de la rutina', async () => {
      (
        prisma.routineExercise.findFirst as ReturnType<typeof vi.fn>
      ).mockResolvedValue({
        id: 1,
        routineId: 10,
        deletedAt: null,
        routine: { id: 10, instructorId: 20, deletedAt: null },
      });
      instructorRepository.findByUserId.mockResolvedValue({ id: 20, userId: 2 });
      repository.update.mockResolvedValue(buildRoutineExercise({ sets: 4 }));

      const result = await service.update(
        1,
        { sets: 4 },
        { userId: 2, role: 'INSTRUCTOR' },
      );

      expect(repository.update).toHaveBeenCalledWith(1, { sets: 4 });
      expect(result.sets).toBe(4);
    });
  });

  describe('remove', () => {
    it('lanza ForbiddenError si el instructor no es dueño de la rutina', async () => {
      (
        prisma.routineExercise.findFirst as ReturnType<typeof vi.fn>
      ).mockResolvedValue({
        id: 1,
        routineId: 10,
        deletedAt: null,
        routine: { id: 10, instructorId: 99, deletedAt: null },
      });
      instructorRepository.findByUserId.mockResolvedValue({ id: 20, userId: 2 });

      await expect(
        service.remove(1, { userId: 2, role: 'INSTRUCTOR' }),
      ).rejects.toThrow(ForbiddenError);
    });

    it('elimina el ejercicio si el instructor es dueño de la rutina', async () => {
      (
        prisma.routineExercise.findFirst as ReturnType<typeof vi.fn>
      ).mockResolvedValue({
        id: 1,
        routineId: 10,
        deletedAt: null,
        routine: { id: 10, instructorId: 20, deletedAt: null },
      });
      instructorRepository.findByUserId.mockResolvedValue({ id: 20, userId: 2 });
      repository.remove.mockResolvedValue(undefined);

      await service.remove(1, { userId: 2, role: 'INSTRUCTOR' });

      expect(repository.remove).toHaveBeenCalledWith(1);
    });
  });
});
