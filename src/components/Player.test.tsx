// @vitest-environment happy-dom
import { render } from "@solidjs/testing-library";
import { flush } from "solid-js";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import Player, { play, playerState, setPlayerState, stop } from "./Player.tsx";

const LIVE = "https://stream.dinxperfm.nl/1";
const RECORDING = "/uzg/15-01-2024-12-00.mp3";
const CHUNK = new Uint8Array([1, 2, 3, 4]);

class FakeSourceBuffer extends EventTarget {
  appended: Uint8Array[] = [];
  buffered = { length: 0, start: () => 0, end: () => 0 };
  appendBuffer = vi.fn((data: Uint8Array) => {
    this.appended.push(data);
    this.dispatchEvent(new Event("updateend"));
  });

  remove = vi.fn(() => {
    this.dispatchEvent(new Event("updateend"));
  });
}

class FakeMediaSource extends EventTarget {
  static isTypeSupported = vi.fn(() => true);
  static instances: FakeMediaSource[] = [];
  readyState = "open";
  sourceBuffer = new FakeSourceBuffer();
  addSourceBuffer = vi.fn((_type: string) => this.sourceBuffer);
  endOfStream = vi.fn();

  constructor() {
    super();
    FakeMediaSource.instances.push(this);
    queueMicrotask(() => this.dispatchEvent(new Event("sourceopen")));
  }
}

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  stop();
  setPlayerState("stopped");
  FakeMediaSource.instances = [];
  FakeMediaSource.isTypeSupported.mockReset().mockReturnValue(true);
  fetchMock.mockReset().mockImplementation(async () => new Response(CHUNK));
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("MediaSource", FakeMediaSource);
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:mock");
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
});

afterEach(() => {
  stop();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test("live stream uses MSE audio/mpeg on supported browsers", async () => {
  const { container } = render(() => <Player />);
  play(LIVE, true);
  flush();

  await vi.waitFor(() =>
    expect(
      FakeMediaSource.instances[0]?.sourceBuffer.appendBuffer,
    ).toHaveBeenCalled(),
  );
  const mediaSource = FakeMediaSource.instances[0];
  if (!mediaSource) throw new Error("expected a MediaSource");
  expect(mediaSource.sourceBuffer.appendBuffer).toHaveBeenCalledTimes(1);
  expect([...mediaSource.sourceBuffer.appended[0]]).toEqual([...CHUNK]);
  expect(FakeMediaSource.isTypeSupported).toHaveBeenCalledWith("audio/mpeg");
  expect(mediaSource.addSourceBuffer).toHaveBeenCalledWith("audio/mpeg");
  expect(fetchMock).toHaveBeenCalledWith(
    LIVE,
    expect.objectContaining({
      cache: "no-store",
      signal: expect.any(AbortSignal),
    }),
  );
  const audio = container.querySelector("audio")!;
  expect(audio.getAttribute("src")).toBe("blob:mock");

  audio.dispatchEvent(new Event("playing"));
  flush();
  expect(playerState()).toBe("playing");

  stop();
  flush();
  expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:mock");
});

test("live stream falls back to native audio without MSE support", () => {
  FakeMediaSource.isTypeSupported.mockReturnValue(false);

  const { container } = render(() => <Player />);
  play(LIVE, true);
  flush();

  expect(FakeMediaSource.isTypeSupported).toHaveBeenCalledWith("audio/mpeg");
  expect(fetchMock).not.toHaveBeenCalled();
  expect(container.querySelector("audio")!.src).toBe(LIVE);
});

test("recordings stay on native audio even when MSE is supported", () => {
  const { container } = render(() => <Player />);
  play(RECORDING);
  flush();

  expect(fetchMock).not.toHaveBeenCalled();
  expect(FakeMediaSource.instances).toHaveLength(0);
  expect(container.querySelector("audio")!.src).toContain(RECORDING);
});
