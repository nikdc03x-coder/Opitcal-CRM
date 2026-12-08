import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { requireAdmin } from "../middleware/auth";
import {
  getReminderDashboardHandler,
  getDueRemindersHandler,
  getUpcomingRemindersHandler,
  getReminderHistoryHandler,
  getReminderSequencesHandler,
  syncRemindersHandler,
  confirmManualSendHandler,
  sendTestMetaApiHandler,
  sendDirectMetaTestHandler,
  pauseSequenceHandler,
  resumeSequenceHandler,
  cancelSequenceHandler,
  completeSequenceHandler,
  bulkCancelSequencesHandler,
  rescheduleAttemptHandler,
  updateReminderSettingsHandler,
  updateReminderTemplateHandler,
  restoreDefaultTemplateHandler,
  updateCustomerConsentHandler,
  getShortLinksHandler,
  createShortLinkHandler,
  updateShortLinkHandler,
  sendEarlyReminderHandler,
  searchCustomersForReminderHandler,
  getMetaWebhookHandler,
  postMetaWebhookHandler,
  scheduledCronHandler,
} from "../controllers/reminderController";

const router = Router();

const publicReminderLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 60,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { success: false, message: "Too many requests. Try again shortly." },
});

// Public webhook endpoints for Meta WhatsApp Cloud API
router.get("/webhook", publicReminderLimiter, getMetaWebhookHandler);
router.post("/webhook", publicReminderLimiter, postMetaWebhookHandler);

// Protected cron endpoint for GitHub Actions / external cron
router.post("/cron", publicReminderLimiter, scheduledCronHandler);

// Authenticated staff/admin endpoints
router.use(requireAdmin);

router.get("/dashboard", getReminderDashboardHandler);
router.get("/due", getDueRemindersHandler);
router.get("/upcoming", getUpcomingRemindersHandler);
router.get("/history", getReminderHistoryHandler);
router.get("/sequences", getReminderSequencesHandler);
router.get("/search-customers", searchCustomersForReminderHandler);
router.post("/send-early", sendEarlyReminderHandler);
router.post("/sync", syncRemindersHandler);
router.post("/confirm-manual", confirmManualSendHandler);
router.post("/send-test", sendTestMetaApiHandler);
router.post("/send-test-direct", sendDirectMetaTestHandler);
router.post("/attempts/:id/reschedule", rescheduleAttemptHandler);
router.post("/sequences/bulk-cancel", bulkCancelSequencesHandler);
router.post("/sequences/:id/pause", pauseSequenceHandler);
router.post("/sequences/:id/resume", resumeSequenceHandler);
router.post("/sequences/:id/cancel", cancelSequenceHandler);
router.post("/sequences/:id/complete", completeSequenceHandler);
router.get("/short-links", getShortLinksHandler);
router.post("/short-links", createShortLinkHandler);
router.put("/short-links/:id", updateShortLinkHandler);
router.put("/settings", updateReminderSettingsHandler);
router.put("/templates/:id", updateReminderTemplateHandler);
router.post("/templates/:id/restore-default", restoreDefaultTemplateHandler);
router.post("/consent", updateCustomerConsentHandler);

export default router;
