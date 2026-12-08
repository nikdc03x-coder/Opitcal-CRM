import type { Request, Response } from "express";
import { z } from "zod";
import {
  createOrder,
  listOrders,
  getOrderById,
  updateOrderDetails,
  updateOrderStatus,
  getOrderSummary,
  getEligiblePurchases,
  deleteOrder,
} from "../services/orderService";
import {
  OrderInputError,
  validateCreateOrder,
  validateUpdateOrder,
  validateOrderStatus,
  validateOrderQuery,
  validateOrderCustomerId,
} from "../validators/orderValidator";

const uuidSchema = z.string().uuid();
function parseOrderId(raw: unknown): string {
  const parsed = uuidSchema.safeParse(raw);
  if (!parsed.success) {
    throw new OrderInputError("Invalid order ID.", 400);
  }
  return parsed.data;
}

// Express 5 forwards rejected controller promises to the shared error middleware.
export async function addOrder(req: Request, res: Response): Promise<void> {
  res.status(201).json({ success: true, data: await createOrder(validateCreateOrder(req.body)) });
}

export async function showOrders(req: Request, res: Response): Promise<void> {
  const { status, page, pageSize, search } = validateOrderQuery(req.query);
  res.json({ success: true, data: await listOrders(status, page, pageSize, search) });
}

export async function showEligiblePurchases(req: Request, res: Response): Promise<void> {
  const customerId = validateOrderCustomerId(req.query.customerId);
  res.json({ success: true, data: await getEligiblePurchases(customerId) });
}

export async function showOrder(req: Request, res: Response): Promise<void> {
  res.json({ success: true, data: await getOrderById(parseOrderId(req.params.id)) });
}

export async function removeOrder(req: Request, res: Response): Promise<void> {
  res.json({ success: true, data: await deleteOrder(parseOrderId(req.params.id)) });
}

export async function editOrder(req: Request, res: Response): Promise<void> {
  const input = validateUpdateOrder(req.body);
  res.json({ success: true, data: await updateOrderDetails(parseOrderId(req.params.id), input) });
}

export async function changeOrderStatus(req: Request, res: Response): Promise<void> {
  const input = validateOrderStatus(req.body);
  res.json({ success: true, data: await updateOrderStatus(parseOrderId(req.params.id), input) });
}

export async function showOrderSummary(_req: Request, res: Response): Promise<void> {
  res.json({ success: true, data: await getOrderSummary() });
}
