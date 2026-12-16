import { definePlugin } from "nitro";
import { trackPageview } from "../../src/umami_server.ts";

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
