import { prisma } from "../config/database";
import { HttpError } from "../utils/errors";
import { cachedRead, invalidateReadCache, isReadCacheEnabled } from "../utils/readCache";

export const DEFAULT_SHORT_LINKS = [
  {
    slug: "review",
    title: "Google Review Link",
    targetUrl:
      "https://www.google.com/search?sca_esv=078d804104b4ad34&rlz=1C1ONGR_enIN1133IN1133&sxsrf=AKL5yDhsTJ27cIfTVCcdg0Cgq9XD527HUA:1796584426351&q=harshu+opticals+silvassa+reviews&si=AE1YtOqiKPb2pdLXAi8quZ9vbH4aVq_aX8-3H9iFBLpRNK95cyalxZOLIKvhUV_CSwqdVqKBakESt9cTNlPHi2YFVjPpKfQyNVESl05ifIfz-IWwU6SdtlJLBVmEPc1Af2W_hSD3CVuEKe1RHuHToOgGXsT28AZ7tg%3D%3D&sa=X&sqi=2&ved=2ahUKEwirqarEvr-YAxWMlOEIHZTmANIQyNoBKAB6BAgdEAA&ictx=1&biw=1440&bih=731&dpr=2#ebo=1",
  },
  {
    slug: "insta",
    title: "Instagram Profile",
    targetUrl: "https://www.instagram.com/harshu.chasma.ghar/",
  },
] as const;

/**
 * Sanitizes a short-link slug to lowercase alphanumeric + hyphens ([a-z0-9-]).
 */
export function sanitizeShortLinkSlug(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, "-")
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Validates that a target URL is a safe http/https URL, preserving query params & hash fragments.
 */
export function validateShortLinkTargetUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new HttpError("Target URL is required", 400);
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      throw new HttpError("Target URL must start with http:// or https://", 400);
    }
    return trimmed;
  } catch (err) {
    if (err instanceof HttpError) throw err;
    throw new HttpError("Invalid Target URL format", 400);
  }
}

/**
 * Resolves PUBLIC_APP_URL for building customer-facing /r/:slug short links.
 * Reports isLocalhost=true when PUBLIC_APP_URL is unset or points to localhost/127.0.0.1.
 */
export function getPublicAppBaseUrl(): { baseUrl: string; isLocalhost: boolean } {
  const configured = process.env.PUBLIC_APP_URL?.trim();
  const raw = configured || process.env.CLIENT_URL?.trim() || "http://localhost:5000";
  const baseUrl = raw.replace(/\/+$/, "");
  const isLocalhost =
    !configured || /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(baseUrl);
  return { baseUrl, isLocalhost };
}

export function buildShortUrl(slug: string): string {
  const { baseUrl } = getPublicAppBaseUrl();
  return `${baseUrl}/r/${slug}`;
}

const ensuredShortLinkShops = new Set<string>();
const ensuringShortLinkShops = new Map<string, Promise<void>>();

/**
 * Ensures the default 'review' and 'insta' short links exist for a shop.
 * Memoized per process so GET endpoints avoid repeating upsert writes.
 */
export async function ensureDefaultShortLinks(shopId: string) {
  if (isReadCacheEnabled() && ensuredShortLinkShops.has(shopId)) {
    return;
  }
  const existingPromise = ensuringShortLinkShops.get(shopId);
  if (existingPromise) {
    return existingPromise;
  }

  const run = (async () => {
    const existing = await prisma.shortLink.findMany({
      where: { shopId, slug: { in: DEFAULT_SHORT_LINKS.map((d) => d.slug) } },
      select: { slug: true },
    });
    const present = new Set(existing.map((e) => e.slug));
    for (const item of DEFAULT_SHORT_LINKS) {
      if (present.has(item.slug)) continue;
      await prisma.shortLink.upsert({
        where: { slug: item.slug },
        create: {
          shopId,
          slug: item.slug,
          title: item.title,
          targetUrl: item.targetUrl,
          isActive: true,
        },
        update: {},
      });
    }
    if (isReadCacheEnabled()) {
      ensuredShortLinkShops.add(shopId);
    }
  })().finally(() => {
    ensuringShortLinkShops.delete(shopId);
  });

  ensuringShortLinkShops.set(shopId, run);
  return run;
}

export function invalidateShortLinkVariablesCache(shopId: string): void {
  ensuredShortLinkShops.delete(shopId);
  invalidateReadCache(`shortlinks:${shopId}`);
}

/**
 * Returns active short link URLs for template placeholder substitution.
 */
export async function getShopShortLinkVariables(shopId: string): Promise<{
  reviewLink: string;
  instaLink: string;
  isLocalhost: boolean;
  baseUrl: string;
}> {
  return cachedRead(`shortlinks:${shopId}`, 60_000, async () => {
    await ensureDefaultShortLinks(shopId);
    const { baseUrl, isLocalhost } = getPublicAppBaseUrl();
    const links = await prisma.shortLink.findMany({
      where: { shopId, isActive: true, slug: { in: ["review", "insta"] } },
      select: { slug: true },
    });
    const activeSlugs = new Set(links.map((l) => l.slug));

    return {
      reviewLink: activeSlugs.has("review") ? `${baseUrl}/r/review` : "",
      instaLink: activeSlugs.has("insta") ? `${baseUrl}/r/insta` : "",
      isLocalhost,
      baseUrl,
    };
  });
}
