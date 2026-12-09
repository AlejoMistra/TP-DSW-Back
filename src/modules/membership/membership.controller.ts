import type { Request, Response } from 'express';
import { membershipService } from '../../shared/instances.js';
import type {
  CreateMembershipInput,
  SendBatchExpirationNoticesInput,
  UpdateMembershipInput,
} from './membership.schemas.js';

export const findAll = async (req: Request, res: Response) => {
  const page = req.query.page ? Number(req.query.page) : 1;
  const limit = req.query.limit ? Number(req.query.limit) : 10;
  const memberships = await membershipService.getAll(page, limit);
  res.status(200).json(memberships);
};

export const findOne = async (req: Request, res: Response) => {
  const { id } = req.params;
  const membership = await membershipService.getById(Number(id));
  res.status(200).json(membership);
};

export const getMe = async (req: Request, res: Response) => {
  const membership = await membershipService.getMe(req.user!.userId);
  res.status(200).json(membership);
};

export const findByMemberId = async (req: Request, res: Response) => {
  const { memberId } = req.params;
  const membership = await membershipService.getByMemberId(Number(memberId));
  res.status(200).json(membership);
};

export const create = async (req: Request, res: Response) => {
  const { body } = req.validated!;
  const membership = await membershipService.create(
    body as CreateMembershipInput,
  );
  res.status(201).json(membership);
};

export const update = async (req: Request, res: Response) => {
  const { id } = req.params;
  const { body } = req.validated!;
  const membership = await membershipService.update(
    Number(id),
    body as UpdateMembershipInput,
  );
  res.status(200).json(membership);
};

export const remove = async (req: Request, res: Response) => {
  const { id } = req.params;
  await membershipService.delete(Number(id));
  res.status(204).send();
};

export const sendExpirationNotice = async (req: Request, res: Response) => {
  const { id } = req.params;
  const result = await membershipService.sendExpirationNotice(Number(id));
  res.status(200).json(result);
};

export const sendBatchExpirationNotices = async (
  req: Request,
  res: Response,
) => {
  const body = (req.validated?.body ?? {}) as SendBatchExpirationNoticesInput;
  const result = await membershipService.sendBatchExpirationNotices(
    body.daysAhead,
    body.memberIds,
  );
  res.status(200).json(result);
};
