// @vitest-environment happy-dom
// @vitest-environment-options {"url": "https://www.dinxperfm.nl/uzg/"}
import { render } from "@solidjs/testing-library";
import { flush } from "solid-js";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import Controls from "./Controls.tsx";
import { play, playRequest, setPlayerState, stop } from "./Player.tsx";

const SRC = "/uzg/15-01-2024-12-00.mp3";
const TITLE = "Dinxper FM - Uitzending gemist";
type FetchMock = (
  input: RequestInfo | URL,
  init?: RequestInit,
) => Promise<Response>;
const fetchMock = vi.fn<FetchMock>(
  async () => new Response(null, { status: 204 }),
);

beforeEach(() => {
  stop();
  setPlayerState("stopped");
  fetchMock.mockClear();
  vi.stubGlobal("fetch", fetchMock);
  document.title = TITLE;
});

afterEach(() => {
  vi.unstubAllGlobals();
});

test("a player in the error state retries the same source in one click", () => {
  play(SRC);
  setPlayerState("error");
  const errored = playRequest();

  const { getByRole } = render(() => (
    <Controls title="Uitzending" label="12:00" src={SRC} />
  ));
  getByRole("button").click();
  flush();

  // Same URL, new request: an unchanged request would not re-run the effect.
  expect(playRequest()?.src).toBe(SRC);
  expect(playRequest()).not.toBe(errored);
});

test("playing and loading stop the player", () => {
  for (const state of ["playing", "loading"] as const) {
    play(SRC);
    setPlayerState(state);

    const { getByRole } = render(() => (
      <Controls title="Uitzending" label="12:00" src={SRC} />
    ));
    getByRole("button").click();
    flush();

    expect(playRequest()).toBeUndefined();
  }
  expect(fetchMock).not.toHaveBeenCalled();
});

test("starting another source sets loading in the same flush", () => {
  play("/uzg/another.mp3");
  setPlayerState("playing");
  flush();

  const { getByRole } = render(() => (
    <Controls title="Uitzending" label="12:00" src={SRC} />
  ));
  play(SRC);
  flush();

  // Stale "playing" from the previous source must not leak into this one.
  expect(getByRole("button").className).toContain("bg-blue-100");
});

test("passes the live flag to the player request", () => {
  const { getByRole } = render(() => (
    <Controls title="Live" label="Live" src={SRC} live />
  ));
  getByRole("button").click();
  flush();

  expect(playRequest()).toEqual({ src: SRC, live: true });
});

test("tracks a Player event with the target url when playback starts", () => {
  const { getByRole } = render(() => (
    <Controls title="Uitzending" label="12:00" src={SRC} />
  ));
  getByRole("button").click();
  flush();

  expect(fetchMock).toHaveBeenCalledTimes(1);
  const [url, init] = fetchMock.mock.calls[0];
  expect(url).toBe("https://umami.jaroel.nl/api/send");
  if (typeof init?.body !== "string") {
    throw new Error("expected a JSON string body");
  }
  expect(JSON.parse(init.body)).toEqual({
    type: "event",
    payload: {
      website: "79a249ec-dc93-44d7-ae24-39f8f955c0af",
      hostname: "www.dinxperfm.nl",
      url: "/uzg/",
      title: TITLE,
      name: "Player",
      data: { url: SRC },
    },
  });
  expect(init.keepalive).toBe(true);
  expect(init.credentials).toBe("omit");
});
