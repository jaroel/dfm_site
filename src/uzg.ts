import { getListing } from "~/uzg_listing.ts";

export async function fetchUzgListing() {
  "use server";
  return (await getListing()).keys;
}
