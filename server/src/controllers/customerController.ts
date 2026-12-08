import type { Request, Response } from "express";

import {
  searchCustomers,
  getCustomerById,
  createCustomer,
  updateCustomer,
  checkCustomerIdentityMatch,
} from "../services/customerService";

import {
  customerSearchSchema,
  customerIdSchema,
  customerIdentityMatchQuerySchema,
} from "../validators/customerValidator";

import { createCustomerSchema, updateCustomerSchema } from "../validators/customerWriteValidator";

// GET /api/customers
// Return all matching customers by name or phone.
export async function listCustomers(req: Request, res: Response) {
  const result = customerSearchSchema.safeParse(req.query);

  if (!result.success) {
    res.status(400).json({
      success: false,
      message: "Invalid search parameters.",
      errors: result.error.flatten(),
    });
    return;
  }

  const { phone, name, page = 1, limit = 50 } = result.data;
  const { customers, totalCount } = await searchCustomers(phone, name, page, limit);

  res.status(200).json({
    success: true,
    count: customers.length,
    totalCount,
    page,
    limit,
    syncedAt: new Date().toISOString(),
    data: customers,
  });
}

// GET /api/customers/identity-match
// Preview whether (firstName + phone) matches an existing person or family member.
export async function identityMatch(req: Request, res: Response) {
  const result = customerIdentityMatchQuerySchema.safeParse(req.query);
  if (!result.success) {
    res.status(400).json({
      success: false,
      message: "Invalid identity check parameters.",
    });
    return;
  }

  const match = await checkCustomerIdentityMatch(result.data.phone, result.data.name);
  res.status(200).json({
    success: true,
    data: match,
  });
}

// GET /api/customers/:id
// Return one customer with their complete details.
export async function showCustomer(req: Request, res: Response) {
  const id = customerIdSchema.safeParse(req.params.id);

  if (!id.success) {
    res.status(400).json({
      success: false,
      message: "Invalid customer ID.",
    });
    return;
  }

  const customer = await getCustomerById(id.data);

  if (!customer) {
    res.status(404).json({
      success: false,
      message: "Customer not found.",
    });
    return;
  }

  res.status(200).json({
    success: true,
    data: customer,
  });
}

// POST /api/customers
// Validate and register the customer in PostgreSQL.
export async function addCustomer(req: Request, res: Response) {
  const result = createCustomerSchema.safeParse(req.body);

  if (!result.success) {
    res.status(400).json({
      success: false,
      // nik - Keep age validation readable for clients that display only the response message.
      message:
        result.error.flatten().fieldErrors.ageAtRecording?.[0] ?? "Invalid customer information.",
      errors: result.error.flatten(),
    });
    return;
  }

  const customer = await createCustomer(result.data);

  res.status(customer.merged ? 200 : 201).json({
    success: true,
    merged: customer.merged,
    message: customer.merged
      ? "Existing customer profile updated and new visit added."
      : "Customer created successfully.",
    data: customer,
  });
}

// PATCH /api/customers/:id
// Update an existing customer and return the result.
export async function editCustomer(req: Request, res: Response) {
  const id = customerIdSchema.safeParse(req.params.id);

  if (!id.success) {
    res.status(400).json({
      success: false,
      message: "Invalid customer ID.",
    });
    return;
  }

  const result = updateCustomerSchema.safeParse(req.body);

  if (!result.success) {
    res.status(400).json({
      success: false,
      message:
        result.error.flatten().fieldErrors.ageAtRecording?.[0] ?? "Invalid update information.",
      errors: result.error.flatten(),
    });
    return;
  }

  const customer = await updateCustomer(id.data, result.data);

  if (!customer) {
    res.status(404).json({
      success: false,
      message: "Customer not found.",
    });
    return;
  }

  res.status(200).json({
    success: true,
    message: "Customer updated successfully.",
    data: customer,
  });
}
