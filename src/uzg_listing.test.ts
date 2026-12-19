import { beforeEach, describe, expect, test, vi } from "vitest";

const { mockListFiles } = vi.hoisted(() => ({
  mockListFiles: vi.fn(),
}));

vi.mock("~/ftp.ts", () => ({
  listFiles: mockListFiles,
}));

import type { FTPFile } from "./ftp.ts";
import { toRecordings } from "./recordings.ts";
import {
  forgetFile,
  getListing,
  refreshListing,
  resetListingCache,
  trackStartupLoad,
} from "./uzg_listing.ts";

/** Epoch ms for an Amsterdam wall-clock time in winter (UTC+1). */
const at = (hour: number, minute = 0) =>
  new Date(Date.UTC(2024, 0, 15, hour - 1, minute)).getTime();

const file = (name: string): FTPFile => ({ name, size: 1024 });

beforeEach(() => {
  mockListFiles.mockReset();
  resetListingCache();
});

describe("getListing", () => {
  test("drops malformed names and the not-yet-complete current hour, newest first", async () => {
    mockListFiles.mockResolvedValue(
      [
        "readme.txt",
        "1-01-2024-10-00.mp3",
        "15-01-2024-10-00.mp3",
        "16-01-2024-10-00.mp3",
        "01-01-2030-00-00.mp3",
      ].map(file),
    );

    await refreshListing();
    const listing = await getListing();

    expect(
      toRecordings(listing.keys).map((recording) => recording.src),
    ).toEqual(["/uzg/16-01-2024-10-00.mp3", "/uzg/15-01-2024-10-00.mp3"]);
  });

  test("derives the listing on refresh and serves the cache on requests", async () => {
    mockListFiles.mockResolvedValue([file("15-01-2024-10-00.mp3")]);
    const formatToParts = vi.spyOn(
      Intl.DateTimeFormat.prototype,
      "formatToParts",
    );

    await refreshListing();
    const parses = formatToParts.mock.calls.length;
    expect(parses).toBeGreaterThan(0);
    await getListing();
    await getListing();

    expect(formatToParts.mock.calls.length).toBe(parses);
    expect(mockListFiles).toHaveBeenCalledTimes(1);
    formatToParts.mockRestore();
  });

  test("does not trigger a fetch before the first refresh", async () => {
    expect(await getListing()).toEqual({ files: [], keys: [] });
    expect(mockListFiles).not.toHaveBeenCalled();
  });

  test("forgetFile drops a name from the files and keys without re-listing", async () => {
    mockListFiles.mockResolvedValue([
      file("15-01-2024-10-00.mp3"),
      file("15-01-2024-11-00.mp3"),
    ]);
    await refreshListing();
    expect((await getListing()).keys).toHaveLength(2);

    forgetFile("15-01-2024-10-00.mp3");
    const listing = await getListing();

    expect(listing.files).toEqual([file("15-01-2024-11-00.mp3")]);
    expect(listing.keys).toHaveLength(1);
    expect(mockListFiles).toHaveBeenCalledTimes(1);
  });

  test("a stale in-flight listing cannot resurrect an evicted name", async () => {
    let resolveFiles!: (files: FTPFile[] | null) => void;
    mockListFiles.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveFiles = resolve;
      }),
    );

    const pending = refreshListing();
    forgetFile("15-01-2024-10-00.mp3");
    resolveFiles([file("15-01-2024-10-00.mp3"), file("15-01-2024-11-00.mp3")]);

    await pending;
    const listing = await getListing();

    expect(listing.files).toEqual([file("15-01-2024-11-00.mp3")]);
  });

  test("serves the stale listing when the refresh fails", async () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date("2024-01-15T10:30:00Z"));
      mockListFiles.mockResolvedValueOnce([file("15-01-2024-10-00.mp3")]);
      await refreshListing();

      vi.setSystemTime(new Date("2024-01-15T12:30:00Z"));
      mockListFiles.mockResolvedValueOnce(null);
      await refreshListing();

      expect(await getListing()).toEqual({
        files: [file("15-01-2024-10-00.mp3")],
        keys: [at(10)],
      });
    } finally {
      vi.useRealTimers();
    }
  });

  test("returns an empty listing when the initial fetch fails", async () => {
    mockListFiles.mockResolvedValueOnce(null);
    await refreshListing();

    expect(await getListing()).toEqual({ files: [], keys: [] });
  });

  test("a tombstone expires on the next refresh", async () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date("2024-01-15T10:30:00Z"));
      const entry = file("15-01-2024-10-00.mp3");
      mockListFiles.mockResolvedValue([entry]);
      await refreshListing();

      forgetFile(entry.name);
      expect((await getListing()).files).toEqual([]);

      vi.setSystemTime(new Date("2024-01-15T12:30:00Z"));
      expect((await getListing()).files).toEqual([]);
      await refreshListing();
      expect((await getListing()).files).toEqual([entry]);
    } finally {
      vi.useRealTimers();
    }
  });

  test("shares the startup listing with another module copy", async () => {
    let resolveFiles!: (files: FTPFile[] | null) => void;
    mockListFiles.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveFiles = resolve;
      }),
    );

    const load = trackStartupLoad(refreshListing());
    vi.resetModules();
    const fresh = await import("./uzg_listing.ts");
    const listing = fresh.getListing();
    resolveFiles([file("15-01-2024-10-00.mp3")]);

    await load;
    expect(globalThis.solidSiteUzgListingState?.startupLoad).toBeNull();
    expect((await listing).keys).toEqual([at(10)]);
  });

  test("clears the startup load once it settles", async () => {
    mockListFiles.mockResolvedValueOnce([file("15-01-2024-10-00.mp3")]);
    const load = trackStartupLoad(refreshListing());
    expect(globalThis.solidSiteUzgListingState?.startupLoad).not.toBeNull();

    await load;
    expect(globalThis.solidSiteUzgListingState?.startupLoad).toBeNull();
  });
});
