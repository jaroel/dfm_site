import { useBeforeLeave, useInRouter } from "@solidjs/router";
import { isServer } from "@solidjs/web";
import { createEffect, createSignal, onSettled } from "solid-js";

export type PlayerState = "stopped" | "loading" | "playing" | "error";

// Module state on purpose: playback is global across routes. Server writes
// are blocked in play/stop, so this cannot leak between SSR requests.
// oxlint-disable-next-line solid/no-module-scope-reactive-primitive
const [playRequest, setPlayRequest] = createSignal<{ src: string }>();
export { playRequest };

/** Start or retry `src`. Each call is a distinct request, even for the same
 * URL, so retrying after an error does not collapse into a no-op. */
export function play(src: string) {
  // Module state: a server-side write would leak across requests.
  if (isServer) return;
  setPlayRequest({ src });
}

export function stop() {
  if (isServer) return;
  setPlayRequest(undefined);
}

export const [playerState, setPlayerState] =
  // oxlint-disable-next-line solid/no-module-scope-reactive-primitive
  createSignal<PlayerState>("stopped");

/** Stop playback and abort the transfer: pause() alone keeps the resource
 * selected, so a live stream would keep buffering. */
function resetAudio(el: HTMLAudioElement) {
  el.pause();
  el.removeAttribute("src");
  el.load();
}

export default function Player() {
  let audio: HTMLAudioElement | undefined;

  // Audio is global: stop it when a navigation starts, not when the old route
  // finally disposes (a held navigation can take a while to commit).
  // useInRouter: the player is also rendered without a router in route tests.
  if (!isServer && useInRouter()) useBeforeLeave(stop);

  // Component lifecycle teardown, so onSettled with a returned cleanup rather
  // than onCleanup (which is for reactive cleanups inside computations).
  onSettled(() => {
    return () => {
      if (isServer) return;
      if (audio) resetAudio(audio);
      stop();
    };
  });

  // Playback is driven imperatively: toggling the `autoplay` attribute after
  // the element loaded does not start playback in every browser.
  createEffect(
    () => playRequest(),
    (src) => {
      if (isServer || !audio) return;
      if (src) {
        // After an error the element stays in its error state until a fresh
        // load; play() alone rejects without re-fetching.
        if (audio.error) audio.load();
        audio.play().catch(() => setPlayerState("error"));
      } else {
        resetAudio(audio);
      }
    },
  );

  return (
    <audio
      ref={(el) => (audio = el)}
      src={playRequest()?.src}
      onPlaying={() => setPlayerState("playing")}
      onPause={() => setPlayerState("stopped")}
      onError={({ currentTarget }) =>
        setPlayerState(currentTarget.currentSrc ? "error" : "stopped")
      }
      onLoadStart={() => setPlayerState("loading")}
    />
  );
}
