import { render } from "@solidjs/testing-library";
import { flush } from "solid-js";
import { beforeEach, expect, test } from "vitest";
import Controls from "./Controls.tsx";
import { play, playRequest, setPlayerState, stop } from "./Player.tsx";

const SRC = "/uzg/15-01-2024-12-00.mp3";

beforeEach(() => {
  stop();
  setPlayerState("stopped");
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
});
