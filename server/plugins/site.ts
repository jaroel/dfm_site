import { definePlugin } from "nitro";
import { trackPageview } from "../../src/umami_server.ts";

function shouldTrackPageview(
  req: Request,
  res: Response,
  contentType: string | null,
) {
  return (
    req.method === "GET" &&
    req.headers.get("accept")?.includes("text/html") === true &&
    // Nitro internal request header; don't count build prerenders as
    // pageviews. Verify it still exists when upgrading Nitro.
    !req.headers.get("x-nitro-prerender") &&
    res.status === 200 &&
    contentType?.includes("text/html")
  );
}

export function handleSiteResponse(
  res: Response,
  event: { req: Request; url?: { pathname: string } },
) {
  res.headers.set("x-content-type-options", "nosniff");
  res.headers.set("referrer-policy", "strict-origin-when-cross-origin");

  const pathname = event.url?.pathname ?? new URL(event.req.url).pathname;
  const contentType = res.headers.get("content-type");
  if (pathname === "/" && contentType?.includes("text/html")) {
    // Prerendered HTML changes on every deploy.
    res.headers.set("cache-control", "no-cache");
  }

  if (shouldTrackPageview(event.req, res, contentType)) {
    void trackPageview(event.req, pathname);
  }
}

export default definePlugin((nitroApp) => {
  nitroApp.hooks.hook("response", handleSiteResponse);
});
