export const UMAMI_WEBSITE_ID = "79a249ec-dc93-44d7-ae24-39f8f955c0af";
export const UMAMI_HOSTNAME = "www.dinxperfm.nl";

const UMAMI_URL = "https://umami.jaroel.nl/api/send";
const PRODUCTION_HOSTNAMES = new Set([UMAMI_HOSTNAME, "dinxperfm.nl"]);

export type UmamiEventName = "Player" | "download";

/** Fire-and-forget custom event; tracking must never break playback or download. */
export function trackEvent(name: UmamiEventName, url: string) {
  if (
    typeof location === "undefined" ||
    !PRODUCTION_HOSTNAMES.has(location.hostname)
  ) {
    return;
  }

  void fetch(UMAMI_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      type: "event",
      payload: {
        website: UMAMI_WEBSITE_ID,
        hostname: UMAMI_HOSTNAME,
        url: location.pathname,
        title: document.title,
        name,
        data: { url },
      },
    }),
    keepalive: true,
    credentials: "omit",
  }).catch(() => {});
}
