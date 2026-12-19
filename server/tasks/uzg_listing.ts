import { defineTask } from "nitro/task";
import { refreshListing } from "../../src/uzg_listing.ts";

export default defineTask({
  meta: {
    name: "uzg_listing",
    description: "Refresh the cached FTP recording listing",
  },
  async run() {
    await refreshListing();
    return {};
  },
});
