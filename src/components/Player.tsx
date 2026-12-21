import { useBeforeLeave, useInRouter } from "@solidjs/router";
import { isServer } from "@solidjs/web";
import { createEffect, createSignal, onSettled } from "solid-js";

export type PlayerState = "stopped" | "loading" | "playing" | "error";

export type PlayRequest = { src: string; live: boolean };

// Module state on purpose: playback is global across routes. Server writes
// are blocked in play/stop, so this cannot leak between SSR requests.
// oxlint-disable-next-line solid/no-module-scope-reactive-primitive
const [playRequest, setPlayRequest] = createSignal<PlayRequest>();
export { playRequest };

/** Start or retry `src`. Each call is a distinct request, even for the same
 * URL, so retrying after an error does not collapse into a no-op. `live`
 * avoids the Chromium FFmpeg demuxer probe delay on open-ended MP3 streams. */
export function play(src: string, live = false) {
  // Module state: a server-side write would leak across requests.
  if (isServer) return;
  setPlayRequest({ src, live });
  // Same flush as the request: buttonState must not see the new src with the
  // previous playback state.
  setPlayerState("loading");
}

export function stop() {
  if (isServer) return;
  setPlayRequest(undefined);
  setPlayerState("stopped");
}

export const [playerState, setPlayerState] =
  // oxlint-disable-next-line solid/no-module-scope-reactive-primitive
  createSignal<PlayerState>("stopped");

/** Chromium's progressive MP3 demuxer waits for ~60s of audio on a live stream
 * without a Content-Length; MSE with audio/mpeg bypasses that probe. */
function canUseMse() {
  return (
    typeof MediaSource !== "undefined" &&
    MediaSource.isTypeSupported("audio/mpeg")
  );
}

function waitForSourceOpen(mediaSource: MediaSource, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const cleanup = () => {
      mediaSource.removeEventListener("sourceopen", onOpen);
      signal.removeEventListener("abort", onAbort);
    };
    const onOpen = () => {
      cleanup();
      resolve();
    };
    const onAbort = () => {
      cleanup();
      reject(signal.reason);
    };
    mediaSource.addEventListener("sourceopen", onOpen);
    signal.addEventListener("abort", onAbort);
  });
}

function sourceBufferAction(sourceBuffer: SourceBuffer, action: () => void) {
  return new Promise<void>((resolve, reject) => {
    const cleanup = () => {
      sourceBuffer.removeEventListener("updateend", onEnd);
      sourceBuffer.removeEventListener("error", onError);
    };
    const onEnd = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error("SourceBuffer operation failed"));
    };
    sourceBuffer.addEventListener("updateend", onEnd);
    sourceBuffer.addEventListener("error", onError);
    action();
  });
}

/** Stop playback and abort the transfer: pause() alone keeps the resource
 * selected, so a live stream would keep buffering. */
function resetAudio(el: HTMLAudioElement) {
  el.pause();
  el.removeAttribute("src");
  el.load();
}

export default function Player() {
  let audio: HTMLAudioElement | undefined;
  let abort: AbortController | undefined;
  let objectUrl: string | undefined;

  function cleanup() {
    abort?.abort();
    abort = undefined;
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
      objectUrl = undefined;
    }
  }

  async function startMse(src: string) {
    if (!audio) return;
    const controller = new AbortController();
    abort = controller;
    const mediaSource = new MediaSource();
    objectUrl = URL.createObjectURL(mediaSource);
    audio.src = objectUrl;

    // Call play() synchronously in the click gesture so autoplay is allowed.
    const playPromise = audio.play();
    playPromise.catch((error: unknown) => {
      if (controller.signal.aborted) return;
      if (error instanceof DOMException && error.name === "AbortError") return;
      setPlayerState("error");
    });

    try {
      await waitForSourceOpen(mediaSource, controller.signal);
      if (controller.signal.aborted) return;
      const sourceBuffer = mediaSource.addSourceBuffer("audio/mpeg");
      const response = await fetch(src, {
        cache: "no-store",
        signal: controller.signal,
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      if (!response.body) throw new Error("Empty response body");

      const reader = response.body.getReader();
      while (!controller.signal.aborted) {
        const { value, done } = await reader.read();
        if (done) {
          if (mediaSource.readyState === "open") mediaSource.endOfStream();
          break;
        }
        if (!value?.length) continue;

        await sourceBufferAction(sourceBuffer, () =>
          sourceBuffer.appendBuffer(value),
        );

        const currentTime = audio.currentTime;
        if (
          sourceBuffer.buffered.length &&
          sourceBuffer.buffered.start(0) < currentTime - 10
        ) {
          await sourceBufferAction(sourceBuffer, () =>
            sourceBuffer.remove(0, currentTime - 2),
          );
        }
      }
    } catch {
      if (controller.signal.aborted) return;
      setPlayerState("error");
    }
  }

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
      cleanup();
      stop();
    };
  });

  // Playback is driven imperatively: toggling the `autoplay` attribute after
  // the element loaded does not start playback in every browser.
  createEffect(
    () => playRequest(),
    (request) => {
      if (isServer || !audio) return cleanup;
      cleanup();
      if (!request) {
        resetAudio(audio);
      } else if (request.live && canUseMse()) {
        void startMse(request.src);
      } else {
        // After an error the element stays in its error state until a fresh
        // load; play() alone rejects without re-fetching.
        if (audio.error) audio.load();
        audio.src = request.src;
        audio.play().catch((error: unknown) => {
          if (request !== playRequest()) return;
          if (error instanceof DOMException && error.name === "AbortError") {
            return;
          }
          setPlayerState("error");
        });
      }
      return cleanup;
    },
  );

  return (
    <audio
      ref={(el) => (audio = el)}
      onPlaying={() => setPlayerState("playing")}
      onPause={() => setPlayerState("stopped")}
      onEnded={() => setPlayerState("stopped")}
      onError={({ currentTarget }) =>
        setPlayerState(currentTarget.currentSrc ? "error" : "stopped")
      }
      onLoadStart={() => {
        if (playRequest()) setPlayerState("loading");
      }}
    />
  );
}
