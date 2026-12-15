import { definePlugin } from "nitro";

// Internal Podman network bypasses nginx so X-Real-IP keeps the visitor IP.
const UMAMI_URL = process.env.UMAMI_URL ?? "http://umami:3000/api/send";
const UMAMI_WEBSITE_ID = "79a249ec-dc93-44d7-ae24-39f8f955c0af";
const UMAMI_HOSTNAME = "www.dinxperfm.nl";
const PAGE_TITLES: Record<string, string> = {
  "/": "Dinxper FM - Het swingende geluid van Dinxperlo",
  "/uzg/": "Dinxper FM - Uitzending gemist",
};

const SECURITY_HEADERS = {
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
};

function shouldTrackPageview(req: Request, res: Response) {
  return (
    req.method === "GET" &&
    req.headers.get("accept")?.includes("text/html") === true &&
    // Nitro internal request header; don't count build prerenders as
    // pageviews. Verify it still exists when upgrading Nitro.
    !req.headers.get("x-nitro-prerender") &&
    res.status === 200 &&
    res.headers.get("content-type")?.includes("text/html")
  );
}

async function trackPageview(req: Request, pathname: string) {
  const userAgent = req.headers.get("user-agent");
  if (!userAgent) return;

  const realIp = req.headers.get("x-real-ip");
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "User-Agent": userAgent,
  };
  if (realIp) headers["X-Real-IP"] = realIp;

  await fetch(UMAMI_URL, {
    method: "POST",
    signal: AbortSignal.timeout(2000),
    headers,
    body: JSON.stringify({
      type: "event",
      payload: {
        website: UMAMI_WEBSITE_ID,
        hostname: UMAMI_HOSTNAME,
        url: pathname,
        title: PAGE_TITLES[pathname] ?? "Dinxper FM",
      },
    }),
  }).catch(() => {});
}

export function handleSiteResponse(res: Response, event: { req: Request }) {
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
    res.headers.set(name, value);
  }

  const { pathname } = new URL(event.req.url);
  if (
    pathname === "/" &&
    res.headers.get("content-type")?.includes("text/html")
  ) {
    // Prerendered HTML changes on every deploy.
    res.headers.set("cache-control", "no-cache");
  }

  if (shouldTrackPageview(event.req, res)) {
    void trackPageview(event.req, pathname);
  }
}

export default definePlugin((nitroApp) => {
  nitroApp.hooks.hook("response", handleSiteResponse);
});
