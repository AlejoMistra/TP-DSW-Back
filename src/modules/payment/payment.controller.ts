import type { Request, Response } from 'express';
import { paymentService, mercadoPagoService } from '../../shared/instances.js';
import type {
  CreatePaymentInput,
  UpdatePaymentInput,
  CreateCheckoutOrderInput,
} from './payment.schemas.js';

export const findAll = async (req: Request, res: Response) => {
  const membershipIdParam = req.params.membershipId ? Number(req.params.membershipId) : undefined;
  const membershipIdQuery = req.query.membershipId ? Number(req.query.membershipId) : undefined;
  const membershipId = membershipIdParam ?? membershipIdQuery;
  const page = req.query.page ? Number(req.query.page) : 1;
  const limit = req.query.limit ? Number(req.query.limit) : 10;

  const payments = await paymentService.findAll(membershipId, page, limit);
  res.status(200).json(payments);
};

export const findOne = async (req: Request, res: Response) => {
  const { id } = req.params;
  const payment = await paymentService.findOne(Number(id));
  res.status(200).json(payment);
};

export const getMe = async (req: Request, res: Response) => {
  const payments = await paymentService.getMe(req.user!.userId);
  res.status(200).json(payments);
};

export const getMyPaymentStatus = async (req: Request, res: Response) => {
  const { id } = req.params;
  const payment = await paymentService.getMyPaymentStatus(req.user!.userId, Number(id));
  res.status(200).json(payment);
};

export const create = async (req: Request, res: Response) => {
  const validated = req.validated as { body: CreatePaymentInput; params?: { membershipId?: number } };
  const membershipId = validated.params?.membershipId ?? validated.body.membershipId;

  const paymentData: CreatePaymentInput = {
    ...validated.body,
    membershipId,
  };

  const newPayment = await paymentService.create(paymentData);
  res.status(201).json(newPayment);
};

export const update = async (req: Request, res: Response) => {
  const { id } = req.params;
  const validated = req.validated as { body: UpdatePaymentInput };
  const updatedPayment = await paymentService.update(Number(id), validated.body);
  res.status(200).json(updatedPayment);
};

export const remove = async (req: Request, res: Response) => {
  const { id } = req.params;
  await paymentService.remove(Number(id));
  res.status(204).send();
};

export const createCheckoutOrder = async (req: Request, res: Response) => {
  const userId = req.user!.userId;
  const validated = req.validated as { body: CreateCheckoutOrderInput };
  const result = await paymentService.createCheckoutOrder(userId, validated.body);
  res.status(201).json(result);
};

export const handleWebhook = async (req: Request, res: Response) => {
  // Obtener los datos que envía Mercado Pago (soportando query params o body)
  const signature = req.headers['x-signature'] as string | undefined;
  const requestId = req.headers['x-request-id'] as string | undefined;
  const orderId = (req.query['data.id'] ?? req.body?.data?.id) as string | undefined;
  const type = (req.query.type ?? req.query.topic ?? req.body?.type ?? req.body?.topic) as string | undefined;

  // Validar que la x-signature sea correcta
  const isValid = mercadoPagoService.validateWebhookSignature({
    xSignature: signature,
    xRequestId: requestId,
    dataId: orderId,
  });

  if (!isValid) {
    return res.status(401).json({ error: 'Invalid webhook signature' });
  }

  const normalizedType = type?.toLowerCase();
  const isOrderTopic =
    normalizedType === 'order' ||
    normalizedType === 'orders' ||
    normalizedType === 'orders_v2';

  if (isOrderTopic && orderId) {
    await paymentService.processWebhookOrder(orderId);
  }

  return res.status(200).send();
};
