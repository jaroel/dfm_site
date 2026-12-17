// @vitest-environment nitro
import { serverFetch } from "nitro/app";
import { expect, test } from "vitest";

test.each([
  ["/index.html", "/"],
  ["/uzg", "/uzg/"],
])("redirects %s to %s", async (from, to) => {
  const res = await serverFetch(from);

  expect(res.status).toBe(308);
  expect(res.headers.get("location")).toBe(to);
});
