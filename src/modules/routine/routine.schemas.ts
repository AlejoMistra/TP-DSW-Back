import { z } from 'zod';
import { RoutineSchema } from '../../generated/zod/schemas/models/Routine.schema.js';
import { RoutineExerciseResponseSchema } from '../routineExercise/routineExercise.schemas.js';

// Reuso parcial del modelo generado para la respuesta (omito campos internos)
export const RoutineResponseSchema = RoutineSchema.omit({ deletedAt: true });

import { PaginationQuerySchema } from '../../shared/pagination.js';

// Param id (coerciona "4" -> 4)
const IdParam = z.object({ id: z.coerce.number().int().positive() });

export const RoutineDetailResponseSchema = RoutineResponseSchema.extend({
  routineExercises: z.array(RoutineExerciseResponseSchema).optional(),
});

// Input para los items de routine (en body: exige number)
export const RoutineExerciseInput = z.object({
  exerciseId: z.number().int().positive(),
  order: z.number().int().nonnegative().optional().nullable(),
  reps: z.number().int().nonnegative().optional().nullable(),
  sets: z.number().int().nonnegative().optional().nullable(),
  weight: z.number().nonnegative().optional().nullable(),
  notes: z.string().max(500).optional().nullable(),
});

export const RoutineDifficultySchema = z.enum([
  'BEGINNER',
  'INTERMEDIATE',
  'ADVANCED',
]);
export type RoutineDifficulty = z.infer<typeof RoutineDifficultySchema>;

// Create: campos en body (IDs como number)
export const CreateRoutineSchema = z.object({
  body: z.object({
    name: z.string().min(1).max(200),
    description: z.string().max(1000).optional(),
    difficulty: RoutineDifficultySchema,
    exercises: z.array(RoutineExerciseInput).optional(),
  }),
});

// Get by id: params coercion
export const GetRoutineByIdSchema = z.object({
  params: IdParam,
});

// List: coercionar page/limit y filtro opcional de dificultad desde query strings
export const ListRoutinesSchema = z.object({
  query: PaginationQuerySchema.extend({
    difficulty: z.preprocess(
      (val) =>
        typeof val === 'string' && val.trim().length > 0
          ? val.trim().toUpperCase()
          : undefined,
      RoutineDifficultySchema.optional(),
    ),
  }),
});

// Update: params coercion + body (IDs en body como number)
export const UpdateRoutineSchema = z.object({
  params: IdParam,
  body: z.object({
    name: z.string().min(1).max(200).optional(),
    description: z.string().max(1000).optional(),
    difficulty: RoutineDifficultySchema.optional(),
    // replace completo de exercises si se envía
    exercises: z.array(RoutineExerciseInput).optional(),
  }),
});

export type ListRoutinesQuery = z.infer<typeof ListRoutinesSchema>['query'];

export type CreateRoutineInput = z.infer<typeof CreateRoutineSchema>['body'];
export type UpdateRoutineInput = z.infer<typeof UpdateRoutineSchema>['body'];
export type RoutineResponse = z.infer<typeof RoutineResponseSchema>;
export type RoutineDetailResponse = z.infer<typeof RoutineDetailResponseSchema>;
