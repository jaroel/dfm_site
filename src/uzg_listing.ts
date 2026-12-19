import { listFiles, type FTPFile } from "~/ftp.ts";
import { servableRecordingKey } from "~/recordings.ts";

type Listing = { files: FTPFile[]; keys: number[] };

type ListingState = {
  cache: Listing | null;
  startupLoad: Promise<void> | null;
  gone: Map<string, number>;
};

declare global {
  var solidSiteUzgListingState: ListingState | undefined;
}

// Nitro runtime and Solid SSR bundle separate copies of this module; share one
// state through globalThis so the startup task fills the cache requests read.
const state = (globalThis.solidSiteUzgListingState ??= {
  cache: null,
  startupLoad: null,
  gone: new Map<string, number>(),
});

const GONE_TTL = 5 * 60_000;

/** Drop expired tombstones, then remove the files they still cover. */
function filterGone(files: FTPFile[], now: number) {
  for (const [name, until] of state.gone) {
    if (until <= now) state.gone.delete(name);
  }
  return files.filter(({ name }) => !state.gone.has(name));
}

function build(files: FTPFile[], now: number): Listing {
  const filtered = filterGone(files, now);
  const keys = filtered
    .flatMap(({ name }) => {
      const key = servableRecordingKey(name, now);
      return key === undefined ? [] : [key];
    })
    .toSorted((a, b) => b - a);
  return { files: filtered, keys };
}

/** Fetch the FTP listing and rebuild the cache. A failed fetch keeps stale data. */
export async function refreshListing(): Promise<void> {
  try {
    const files = await listFiles();
    if (!files) return;
    state.cache = build(files, Date.now());
    console.log(
      `FTP listing refreshed: ${state.cache.keys.length} recordings from ${files.length} files`,
    );
  } catch (error) {
    console.error("FTP listing refresh failed:", error);
  }
}

/** Track the startup load, awaited by early getListing calls until it settles. */
export function trackStartupLoad(load: Promise<unknown>) {
  const tracked = load.then(
    () => {
      state.startupLoad = null;
    },
    (error) => {
      state.startupLoad = null;
      console.error("Listing startup load failed:", error);
    },
  );
  state.startupLoad = tracked;
  return tracked;
}

/** The cached listing and servable keys. Never triggers an FTP fetch. */
export async function getListing(): Promise<Listing> {
  await state.startupLoad;
  return state.cache ?? { files: [], keys: [] };
}

/** Drop a file the host no longer has (FTP 550), so later requests 404 from
 * the cached listing instead of reopening FTP to rediscover it. */
export function forgetFile(name: string) {
  state.gone.set(name, Date.now() + GONE_TTL);
  if (!state.cache) return;
  state.cache = build(state.cache.files, Date.now());
}

export function resetListingCache() {
  state.cache = null;
  state.startupLoad = null;
  state.gone.clear();
}
