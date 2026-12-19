import { listFiles, type FTPFile } from "~/ftp.ts";
import { servableRecordingKey } from "~/recordings.ts";

type Listing = { files: FTPFile[]; keys: number[] };

/** The FTP listing and its parsed, sorted recording keys, cached per window. */
let cache: Listing | null = null;

let expiration: Date | null = null;

/** Names the host said are gone (FTP 550), until the tombstone expires. */
const gone = new Map<string, number>();

const GONE_TTL = 5 * 60_000;

/** Cache window ends at the next :02 past the hour. */
function getExpirationDate() {
  const now = Date.now();
  const end = new Date(now);
  end.setMinutes(2, 0, 0);
  if (now > end.getTime()) {
    end.setHours(end.getHours() + 1);
  }
  return end;
}

/** Drop expired tombstones, then remove the files they still cover. */
function filterGone(files: FTPFile[], now: number) {
  for (const [name, until] of gone) {
    if (until <= now) gone.delete(name);
  }
  return files.filter(({ name }) => !gone.has(name));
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

/** The cached listing and servable keys, refreshed once per cache window. */
export async function getListing(): Promise<Listing> {
  const now = new Date();
  if (cache && expiration && expiration > now) {
    return cache;
  }
  const files = await listFiles();
  if (!files) {
    // Don't cache a failed fetch: a transient FTP error must not blank the
    // listing until the next cache window. Serve stale data when we have it.
    return cache ?? { files: [], keys: [] };
  }
  cache = build(files, Date.now());
  expiration = getExpirationDate();
  return cache;
}

/** Drop a file the host no longer has (FTP 550), so later requests 404 from
 * the cached listing instead of reopening FTP to rediscover it. */
export function forgetFile(name: string) {
  gone.set(name, Date.now() + GONE_TTL);
  if (!cache) return;
  cache = build(cache.files, Date.now());
}

export function resetListingCache() {
  cache = null;
  expiration = null;
  gone.clear();
}
