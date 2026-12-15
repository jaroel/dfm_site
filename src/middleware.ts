import type { StartMiddleware } from "@solidjs/vite-plugin";
import { createAPIHandler } from "filesystem-routing/api";
import routes from "virtual:file-routes";

const api = createAPIHandler(routes);

const handleAPI: StartMiddleware = (event, next) => api(event.request, next);

// Nitro prerenders by fetching the production handler. Settle every boundary
// for those requests so the static HTML has no fallback markup or swap scripts,
// while normal page requests keep streaming.
const prerenderAsync: StartMiddleware = (event, next) => {
  // Nitro internal request header; verify it still exists when upgrading Nitro.
  if (event.request.headers.get("x-nitro-prerender")) {
    event.renderMode = "async";
  }
  return next();
};

export default [prerenderAsync, handleAPI];
