// @vitest-environment nitro
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { handleSiteResponse } from "./site.ts";

type FetchMock = (
  input: RequestInfo | URL,
  init?: RequestInit,
) => Promise<Response>;

const fetchMock = vi.fn<FetchMock>(async () => new Response("ok"));

beforeEach(() => {
  fetchMock.mockClear();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

interface RequestOptions {
  path?: string;
  method?: string;
  accept?: string | null;
  contentType?: string | null;
  status?: number;
  userAgent?: string | null;
  realIp?: string | null;
  headers?: Record<string, string>;
}

function callHook({
  path = "/",
  method = "GET",
  accept = "text/html",
  contentType = "text/html; charset=utf-8",
  status = 200,
  userAgent = "vitest-agent",
  realIp = "203.0.113.7",
  headers = {},
}: RequestOptions = {}) {
  const requestHeaders = new Headers(headers);
  if (accept !== null) requestHeaders.set("accept", accept);
  if (userAgent !== null) requestHeaders.set("user-agent", userAgent);
  if (realIp !== null) requestHeaders.set("x-real-ip", realIp);
  const req = new Request(`http://localhost${path}`, {
    method,
    headers: requestHeaders,
  });

  const responseHeaders = new Headers();
  if (contentType !== null) {
    responseHeaders.set("content-type", contentType);
  }
  const res = new Response(null, { status, headers: responseHeaders });
  handleSiteResponse(res, { req });
  return res;
}

describe("site plugin", () => {
  it("adds security headers to every response", () => {
    const res = callHook({
      path: "/assets/missing.js",
      accept: "text/javascript",
      contentType: "application/json",
      status: 404,
    });

    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("referrer-policy")).toBe(
      "strict-origin-when-cross-origin",
    );
  });

  it("sets no-cache only on the prerendered home HTML", () => {
    expect(callHook({ path: "/" }).headers.get("cache-control")).toBe(
      "no-cache",
    );
    expect(callHook({ path: "/uzg/" }).headers.get("cache-control")).toBeNull();
    expect(
      callHook({ path: "/", contentType: "application/json" }).headers.get(
        "cache-control",
      ),
    ).toBeNull();
  });

  it.each([
    ["/", "Dinxper FM - Het swingende geluid van Dinxperlo"],
    ["/uzg/", "Dinxper FM - Uitzending gemist"],
  ])("tracks a %s pageview", async (path, title) => {
    callHook({ path });
    await Promise.resolve();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(process.env.UMAMI_URL ?? "http://umami:3000/api/send");
    const headers = new Headers(init?.headers);
    expect(headers.get("user-agent")).toBe("vitest-agent");
    expect(headers.get("x-real-ip")).toBe("203.0.113.7");
    if (typeof init?.body !== "string") {
      throw new Error("expected a JSON string body");
    }
    expect(JSON.parse(init.body)).toEqual({
      type: "event",
      payload: {
        website: "79a249ec-dc93-44d7-ae24-39f8f955c0af",
        hostname: "www.dinxperfm.nl",
        url: path,
        title,
      },
    });
  });

  it.each([
    {
      name: "prerender request",
      options: { headers: { "x-nitro-prerender": "/" } },
    },
    {
      name: "non-HTML accept header",
      options: { accept: "application/json" },
    },
    { name: "HEAD request", options: { method: "HEAD" } },
    { name: "POST request", options: { method: "POST" } },
    { name: "non-200 response", options: { status: 404 } },
    {
      name: "non-HTML response",
      options: { contentType: "application/json" },
    },
    { name: "missing user agent", options: { userAgent: null } },
  ])("does not track a $name", async ({ options }) => {
    callHook(options);
    await Promise.resolve();

    expect(fetchMock).not.toHaveBeenCalled();
  });
});
