import { definePlugin } from "nitro";
import { runTask } from "nitro/task";
import { trackStartupLoad } from "../../src/uzg_listing.ts";

export default definePlugin(() => {
  // Build prerender bundles this plugin too; don't fetch FTP during the build
  // or tests.
  if (import.meta.prerender || process.env.VITEST) return;

  void trackStartupLoad(runTask("uzg_listing"));
});
