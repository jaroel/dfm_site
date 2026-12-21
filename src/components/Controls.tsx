import { dynamic } from "@solidjs/web";
import { createMemo, type Component } from "solid-js";
import { trackEvent } from "~/umami.ts";
import {
  type PlayerState,
  play,
  playRequest,
  playerState,
  stop,
} from "./Player.tsx";

const BUTTON_CLASS: Record<PlayerState, string> = {
  error: "border-red-800 bg-red-100 text-red-800",
  playing: "border-green-800 bg-green-100 text-green-800",
  loading: "border-blue-800 bg-blue-100 text-blue-800",
  stopped:
    "border-gray-800 bg-gray-100 text-gray-800 hover:bg-gray-800 hover:text-white",
};

const ICON_CLASS: Record<PlayerState, string> = {
  error: "bi-stop-circle",
  playing: "bi-stop-circle",
  loading: "bi-hourglass-split",
  stopped: "bi-play",
};

const LABEL: Record<PlayerState, string> = {
  error: "Er is een fout opgetreden.",
  playing: "Speelt.",
  loading: "Laden...",
  stopped: "Speelt niet.",
};

const ErrorIcon: Component = () => (
  <>
    <path d="M8 15A7 7 0 1 1 8 1a7 7 0 0 1 0 14zm0 1A8 8 0 1 0 8 0a8 8 0 0 0 0 16z" />
    <path d="M5 6.5A1.5 1.5 0 0 1 6.5 5h3A1.5 1.5 0 0 1 11 6.5v3A1.5 1.5 0 0 1 9.5 11h-3A1.5 1.5 0 0 1 5 9.5v-3z" />
  </>
);

const PlayingIcon: Component = () => (
  <>
    <path d="M8 15A7 7 0 1 1 8 1a7 7 0 0 1 0 14zm0 1A8 8 0 1 0 8 0a8 8 0 0 0 0 16z" />
    <path d="M5 6.5A1.5 1.5 0 0 1 6.5 5h3A1.5 1.5 0 0 1 11 6.5v3A1.5 1.5 0 0 1 9.5 11h-3A1.5 1.5 0 0 1 5 9.5v-3z" />
  </>
);

const LoadingIcon: Component = () => (
  <path d="M2.5 15a.5.5 0 1 1 0-1h1v-1a4.5 4.5 0 0 1 2.557-4.06c.29-.139.443-.377.443-.59v-.7c0-.213-.154-.451-.443-.59A4.5 4.5 0 0 1 3.5 3V2h-1a.5.5 0 0 1 0-1h11a.5.5 0 0 1 0 1h-1v1a4.5 4.5 0 0 1-2.557 4.06c-.29.139-.443.377-.443.59v.7c0 .213.154.451.443.59A4.5 4.5 0 0 1 12.5 13v1h1a.5.5 0 0 1 0 1h-11zm2-13v1c0 .537.12 1.045.337 1.5h6.326c.216-.455.337-.963.337-1.5V2h-7zm3 6.35c0 .701-.478 1.236-1.011 1.492A3.5 3.5 0 0 0 4.5 13s.866-1.299 3-1.48V8.35zm1 0v3.17c2.134.181 3 1.48 3 1.48a3.5 3.5 0 0 0-1.989-3.158C8.978 9.586 8.5 9.052 8.5 8.351z" />
);

const StoppedIcon: Component = () => (
  <path d="M10.804 8 5 4.633v6.734L10.804 8zm.792-.696a.802.802 0 0 1 0 1.392l-6.363 3.692C4.713 12.69 4 12.345 4 11.692V4.308c0-.653.713-.998 1.233-.696l6.363 3.692z" />
);

const ICONS: Record<PlayerState, Component> = {
  error: ErrorIcon,
  playing: PlayingIcon,
  loading: LoadingIcon,
  stopped: StoppedIcon,
};

export default function Controls(props: {
  title: string;
  label: string;
  src: string;
  live?: boolean;
}) {
  const buttonState = createMemo<PlayerState>(() =>
    playRequest()?.src === props.src ? playerState() : "stopped",
  );
  const Icon = dynamic(() => ICONS[buttonState()]);

  return (
    <button
      type="button"
      onClick={() => {
        // Playing or loading stops; stopped starts and error retries.
        const current = buttonState();
        if (current === "playing" || current === "loading") {
          stop();
        } else {
          trackEvent("Player", props.src);
          play(props.src, props.live);
        }
      }}
      title={props.title}
      class={[
        "my-1 flex cursor-pointer items-center rounded-full border px-4 py-2",
        BUTTON_CLASS[buttonState()],
      ]}
    >
      <span class="mr-2">{props.label}</span>
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width="16"
        height="16"
        fill="currentColor"
        class={["bi", ICON_CLASS[buttonState()], "inline"]}
        viewBox="0 0 16 16"
      >
        <title>{LABEL[buttonState()]}</title>
        <Icon />
      </svg>
    </button>
  );
}
