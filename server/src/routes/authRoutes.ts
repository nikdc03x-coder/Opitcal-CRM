import { Router } from "express";
import {
  authConfig,
  currentAdmin,
  googleLogin,
  login,
  logout,
  verifyTwoFactor,
} from "../controllers/authController";
import { requireTrustedOrigin } from "../middleware/auth";
import { loginLimiter } from "../middleware/loginLimiter";

const router = Router();
router.use((_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
});
router.use(requireTrustedOrigin);
router.get("/config", authConfig);
router.post("/google", loginLimiter, googleLogin);
router.post("/login", loginLimiter, login);
router.post("/login/verify-2fa", loginLimiter, verifyTwoFactor);
router.get("/me", currentAdmin);
router.post("/logout", logout);

export default router;
