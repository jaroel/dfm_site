import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { trackEvent } from "./umami.ts";

type FetchMock = (
  input: RequestInfo | URL,
  init?: RequestInit,
) => Promise<Response>;
const fetchMock = vi.fn<FetchMock>(
  async () => new Response(null, { status: 204 }),
);

beforeEach(() => {
  fetchMock.mockClear();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

test("does not send events from non-production hosts", () => {
  expect(location.hostname).toBe("localhost");

  trackEvent("Player", "/uzg/15-01-2024-12-00.mp3");

  expect(fetchMock).not.toHaveBeenCalled();
});
