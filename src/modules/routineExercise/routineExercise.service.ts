import {
  type CreateRoutineExerciseInput,
  type UpdateRoutineExerciseInput,
  type RoutineExerciseResponse,
  RoutineExerciseResponseSchema,
} from './routineExercise.schemas.js';
import type { RoutineExercise } from '../../generated/prisma/client.js';
import type { RoutineExerciseRepository } from './routineExercise.repository.js';
import type { InstructorRepository } from '../instructor/instructor.repository.js';
import {
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from '../../utils/errors.js';
import { prisma } from '../../lib/prisma.js';

export class RoutineExerciseService {
  constructor(
    private readonly repository: RoutineExerciseRepository,
    private readonly instructorRepository: InstructorRepository,
  ) {}

  async findAll(routineId?: number, page?: number, limit?: number) {
    const items = await this.repository.findAll(
      routineId ? { routineId } : undefined,
      page,
      limit,
    );
    return items.map((i) => this.toResponse(i));
  }

  async findOne(id: number) {
    const re = await this.repository.findOne(id);
    if (!re)
      throw new NotFoundError(`RoutineExercise con ID ${id} no encontrado`);
    return this.toResponse(re);
  }

  async findByRoutine(routineId: number) {
    const items = await this.repository.findByRoutineId(routineId);
    return items.map((i) => this.toResponse(i));
  }

  async create(
    payload: CreateRoutineExerciseInput,
    user: { userId: number; role?: string },
  ) {
    if (!user || user.role?.toLowerCase() !== 'instructor') {
      throw new UnauthorizedError(
        'Solo instructores pueden agregar ejercicios a rutinas',
      );
    }

    const instructor = await this.instructorRepository.findByUserId(
      user.userId,
    );
    if (!instructor) {
      throw new NotFoundError('Instructor no encontrado');
    }

    const routine = await prisma.routine.findFirst({
      where: { id: payload.routineId, deletedAt: null },
    });
    if (!routine) throw new NotFoundError('Routine no encontrada');
    if (routine.instructorId !== instructor.id) {
      throw new ForbiddenError('No tienes permiso para modificar esta rutina');
    }

    const exercise = await prisma.exercise.findFirst({
      where: { id: payload.exerciseId, deletedAt: null },
    });
    if (!exercise) throw new NotFoundError('Exercise no encontrado');

    const created = await this.repository.create(payload);
    return this.toResponse(created);
  }

  async update(
    id: number,
    payload: UpdateRoutineExerciseInput,
    user: { userId: number; role?: string },
  ) {
    if (!user || user.role?.toLowerCase() !== 'instructor') {
      throw new UnauthorizedError(
        'Solo instructores pueden modificar ejercicios en rutinas',
      );
    }

    const existing = await prisma.routineExercise.findFirst({
      where: { id, deletedAt: null },
      include: { routine: true },
    });
    if (!existing || existing.routine.deletedAt !== null) {
      throw new NotFoundError(`RoutineExercise con ID ${id} no encontrado`);
    }

    const instructor = await this.instructorRepository.findByUserId(
      user.userId,
    );
    if (!instructor) {
      throw new NotFoundError('Instructor no encontrado');
    }
    if (existing.routine.instructorId !== instructor.id) {
      throw new ForbiddenError('No tienes permiso para modificar esta rutina');
    }

    const updated = await this.repository.update(id, payload);
    return this.toResponse(updated);
  }

  async remove(id: number, user: { userId: number; role?: string }) {
    if (!user || user.role?.toLowerCase() !== 'instructor') {
      throw new UnauthorizedError(
        'Solo instructores pueden eliminar ejercicios de rutinas',
      );
    }

    const existing = await prisma.routineExercise.findFirst({
      where: { id, deletedAt: null },
      include: { routine: true },
    });
    if (!existing || existing.routine.deletedAt !== null) {
      throw new NotFoundError(`RoutineExercise con ID ${id} no encontrado`);
    }

    const instructor = await this.instructorRepository.findByUserId(
      user.userId,
    );
    if (!instructor) {
      throw new NotFoundError('Instructor no encontrado');
    }
    if (existing.routine.instructorId !== instructor.id) {
      throw new ForbiddenError(
        'No tienes permiso para eliminar ejercicios de esta rutina',
      );
    }

    await this.repository.remove(id);
  }

  private toResponse(re: RoutineExercise): RoutineExerciseResponse {
    return RoutineExerciseResponseSchema.parse(re);
  }
}