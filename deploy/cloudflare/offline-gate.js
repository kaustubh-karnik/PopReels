/**
 * Cloudflare Worker in front of a project subdomain (e.g. popreels.yourdomain.com).
 *
 * - During the nightly shutdown window it answers straight away with the "sleeping" page.
 * - Otherwise it forwards to the EC2 origin; if the origin is unreachable or nginx can't reach the
 *   app (a deploy restart, a crash, the minute after 8:00), it shows the "back in a moment" page.
 *
 * Pages come from the portfolio on Vercel (`/offline?app=&reason=`) and are returned with a 503 +
 * Retry-After so search engines don't index them. API calls get JSON 503s.
 * Settings are Worker variables (wrangler.toml); deploy with `npx wrangler deploy`.
 */

/** Statuses that mean "origin or app is down" (not an error the app chose to return). */
const DOWN_STATUSES = new Set([502, 504, 520, 521, 522, 523, 524, 525, 526, 530]);

export default {
  async fetch(request, env) {
    const cfg = config(env);
    const url = new URL(request.url);

    if (inOffWindow(cfg)) return offline(request, url, cfg, "night");

    try {
      const res = await fetch(request, { signal: AbortSignal.timeout(cfg.timeoutMs) });
      if (!DOWN_STATUSES.has(res.status)) return res;
    } catch {
      // Timeout or connection failure: fall through to the offline page
    }
    return offline(request, url, cfg, "unavailable");
  },
};

function config(env) {
  return {
    appName: env.APP_NAME || "PopReels",
    portfolio: (env.PORTFOLIO_URL || "").replace(/\/$/, ""),
    timeZone: env.TIME_ZONE || "Asia/Kolkata",
    offFrom: Number(env.OFF_FROM_HOUR ?? 1), // inclusive, local hour
    offUntil: Number(env.OFF_UNTIL_HOUR ?? 8), // exclusive, local hour
    timeoutMs: Number(env.ORIGIN_TIMEOUT_MS ?? 8000),
  };
}

/** { hour, minute, second } on the wall clock of `timeZone` (handles offsets like IST's +5:30). */
function localTime(timeZone, date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
    hourCycle: "h23",
    timeZone,
  }).formatToParts(date);
  const get = (type) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return { hour: get("hour"), minute: get("minute"), second: get("second") };
}

function localHour(timeZone, date = new Date()) {
  return localTime(timeZone, date).hour;
}

function inOffWindow({ timeZone, offFrom, offUntil }) {
  const h = localHour(timeZone);
  return offFrom < offUntil ? h >= offFrom && h < offUntil : h >= offFrom || h < offUntil;
}

/** Seconds until the window ends, for Retry-After. */
function secondsUntilBack({ timeZone, offUntil }, date = new Date()) {
  const { hour, minute, second } = localTime(timeZone, date);
  const hoursLeft = (offUntil - hour + 24) % 24 || 24;
  return Math.max(60, hoursLeft * 3600 - minute * 60 - second);
}

/** Static files of the offline page itself (the portfolio's /_next assets, favicon, images). */
function isPortfolioAsset(pathname) {
  return pathname.startsWith("/_next/") || /\.[a-z0-9]{2,5}$/i.test(pathname);
}

async function offline(request, url, cfg, reason) {
  const retryAfter = reason === "night" ? secondsUntilBack(cfg) : 30;
  const headers = { "Retry-After": String(retryAfter), "Cache-Control": "no-store" };

  if (url.pathname.startsWith("/api/")) {
    const error =
      reason === "night"
        ? `${cfg.appName} is offline until ${cfg.offUntil}:00 (${cfg.timeZone})`
        : `${cfg.appName} is temporarily unavailable, try again shortly`;
    return Response.json({ error }, { status: 503, headers });
  }

  if (cfg.portfolio) {
    try {
      // The offline page's own CSS/JS are requested from this subdomain: serve them from the portfolio
      if (isPortfolioAsset(url.pathname) && request.method === "GET") {
        const asset = await fetch(cfg.portfolio + url.pathname + url.search, { signal: AbortSignal.timeout(5000) });
        if (asset.ok) return asset;
      }
      const pageUrl = `${cfg.portfolio}/offline?app=${encodeURIComponent(cfg.appName)}&reason=${reason}`;
      const page = await fetch(pageUrl, { signal: AbortSignal.timeout(5000), cf: { cacheTtl: 300, cacheEverything: true } });
      if (page.ok) {
        const served = new Response(page.body, {
          status: 503,
          headers: { ...headers, "Content-Type": page.headers.get("Content-Type") || "text/html; charset=utf-8" },
        });
        // The browser's address bar still shows this subdomain's URL (no ?app=&reason=), so stamp
        // them onto <html>; the offline page reads data-offline-app / data-offline-reason first.
        return new HTMLRewriter()
          .on("html", {
            element(el) {
              el.setAttribute("data-offline-app", cfg.appName);
              el.setAttribute("data-offline-reason", reason);
            },
          })
          .transform(served);
      }
    } catch {
      // Portfolio unreachable too: use the built-in page below
    }
  }

  return new Response(fallbackHtml(cfg, reason), {
    status: 503,
    headers: { ...headers, "Content-Type": "text/html; charset=utf-8" },
  });
}

function fallbackHtml({ appName, offUntil, portfolio }, reason) {
  const night = reason === "night";
  const title = night ? `${appName} is sleeping 😴` : `${appName} is updating`;
  const body = night ? `Back at ${offUntil}:00 AM IST.` : "Refresh in a few seconds.";
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
${night ? "" : '<meta http-equiv="refresh" content="15">'}<title>${title}</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;font-family:system-ui,sans-serif;background:#fdf6e3;color:#111}
main{text-align:center;padding:2rem;border:3px solid #111;box-shadow:6px 6px 0 #111;background:#fff;max-width:28rem}h1{margin:0 0 .5rem}a{color:inherit}</style>
</head><body><main><h1>${title}</h1><p>${body}</p>${portfolio ? `<p><a href="${portfolio}">← Back to the portfolio</a></p>` : ""}</main></body></html>`;
}
