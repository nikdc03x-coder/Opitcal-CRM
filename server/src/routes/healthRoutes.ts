import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { databaseHealthCheck, healthCheck } from "../controllers/healthController";

const dbHealthLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 30,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { success: false, message: "Too many health probe requests." },
});

// Routes connect API URLs with controller functions.
const router = Router();

router.get("/", healthCheck);
router.get("/db", dbHealthLimiter, databaseHealthCheck);

export default router;
