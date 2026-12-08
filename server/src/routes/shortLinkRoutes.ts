import { Router, Request, Response, NextFunction } from "express";
import { prisma } from "../config/database";
import { sanitizeShortLinkSlug } from "../services/shortLinkService";

const router = Router();

/**
 * Public short-link redirect endpoint: GET /r/:slug
 * Mounted outside auth middleware so customers can open links on any phone.
 * Preserves query params and hash fragments (e.g. #ebo=1).
 */
router.get("/:slug", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const rawSlug = Array.isArray(req.params.slug) ? req.params.slug[0] : req.params.slug;
    const slug = sanitizeShortLinkSlug(rawSlug || "");
    if (!slug) {
      res.status(404).send("Short link not found");
      return;
    }

    const link = await prisma.shortLink.findUnique({
      where: { slug },
    });

    if (!link || !link.isActive) {
      res.status(404).send("Short link not found or inactive");
      return;
    }

    if (!/^https?:\/\//i.test(link.targetUrl)) {
      res.status(400).send("Invalid redirect target");
      return;
    }

    // Increment clickCount asynchronously without blocking the redirect
    void prisma.shortLink
      .update({
        where: { id: link.id },
        data: { clickCount: { increment: 1 } },
      })
      .catch(() => {
        // Non-fatal analytics error
      });

    res.setHeader("Cache-Control", "no-store");
    res.redirect(302, link.targetUrl);
  } catch (err) {
    next(err);
  }
});

export default router;
