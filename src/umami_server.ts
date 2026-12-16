import { UMAMI_HOSTNAME, UMAMI_WEBSITE_ID } from "./umami.ts";

// Internal Podman network bypasses nginx so X-Real-IP keeps the visitor IP.
const UMAMI_URL = process.env.UMAMI_URL ?? "http://umami:3000/api/send";
const PAGE_TITLES: Record<string, string> = {
  "/": "Dinxper FM - Het swingende geluid van Dinxperlo",
  "/uzg/": "Dinxper FM - Uitzending gemist",
};

export async function trackPageview(req: Request, pathname: string) {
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
