import { Request, Response, NextFunction } from 'express';
import { routineExerciseService } from '../../shared/instances.js';
import type {
  CreateRoutineExerciseInput,
  UpdateRoutineExerciseInput,
} from './routineExercise.schemas.js';
import { BadRequestError, UnauthorizedError } from '../../utils/errors.js';

function getIdFromReq(req: Request): number | null {
  const validatedParams = req.validated?.params as { id?: number } | undefined;
  const id =
    validatedParams?.id ?? (req.params.id ? Number(req.params.id) : NaN);
  if (!Number.isFinite(id)) return null;
  return Number(id);
}

function getAuthUser(req: Request) {
  if (!req.user) {
    throw new UnauthorizedError('Usuario no autenticado');
  }
  return req.user;
}

export const findAll = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const routineId = req.query.routineId
      ? Number(req.query.routineId)
      : undefined;
    const page = req.query.page ? Number(req.query.page) : undefined;
    const limit = req.query.limit ? Number(req.query.limit) : undefined;

    const items = await routineExerciseService.findAll(routineId, page, limit);
    res.status(200).json(items);
  } catch (err) {
    next(err);
  }
};

export const findOne = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const id = getIdFromReq(req);
    if (id === null) {
      throw new BadRequestError('ID inválido');
    }

    const item = await routineExerciseService.findOne(id);
    res.status(200).json(item);
  } catch (err) {
    next(err);
  }
};

export const findByRoutine = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const routineId =
      (req.validated?.params as { routineId?: number } | undefined)
        ?.routineId ??
      (req.params.routineId ? Number(req.params.routineId) : NaN);

    if (!Number.isFinite(routineId)) {
      throw new BadRequestError('Routine ID inválido');
    }

    const items = await routineExerciseService.findByRoutine(Number(routineId));
    res.status(200).json(items);
  } catch (err) {
    next(err);
  }
};

export const create = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const body = (req.validated?.body ?? req.body) as CreateRoutineExerciseInput;
    const user = getAuthUser(req);

    const created = await routineExerciseService.create(body, user);
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
};

export const update = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const id = getIdFromReq(req);
    if (id === null) {
      throw new BadRequestError('ID inválido');
    }

    const payload = (req.validated?.body ??
      req.body) as UpdateRoutineExerciseInput;
    const user = getAuthUser(req);

    const updated = await routineExerciseService.update(id, payload, user);
    res.status(200).json(updated);
  } catch (err) {
    next(err);
  }
};

export const remove = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const id = getIdFromReq(req);
    if (id === null) {
      throw new BadRequestError('ID inválido');
    }

    const user = getAuthUser(req);

    await routineExerciseService.remove(id, user);
    res.status(204).send();
  } catch (err) {
    next(err);
  }
};
