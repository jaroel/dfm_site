import type { Writable } from "node:stream";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { download } from "./ftp.ts";

const { mockDownloadTo, mockClose, MockFTPError } = vi.hoisted(() => {
  class FTPError extends Error {
    code: number;
    constructor(response: { code: number; message: string }) {
      super(response.message);
      this.code = response.code;
    }
  }
  return {
    mockDownloadTo: vi.fn().mockResolvedValue(undefined),
    mockClose: vi.fn(),
    MockFTPError: FTPError,
  };
});

vi.mock("basic-ftp", () => ({
  FTPError: MockFTPError,
  Client: class {
    access = vi.fn().mockResolvedValue({ code: 220, message: "Ready" });
    downloadTo = mockDownloadTo;
    close = mockClose;
  },
}));

describe("download", () => {
  beforeEach(() => {
    mockDownloadTo.mockClear();
    mockClose.mockClear();
  });

  test("exposes the download as a web stream", async () => {
    mockDownloadTo.mockImplementationOnce(async (destination: Writable) => {
      destination.write(new TextEncoder().encode("abc"));
      destination.end();
    });

    const result = await download("15-01-2024-11-00.mp3");
    if (!result) throw new Error("expected a stream");

    const reader = result.getReader();
    let text = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      text += new TextDecoder().decode(value);
    }

    expect(text).toBe("abc");
    expect(mockDownloadTo).toHaveBeenCalledWith(
      expect.anything(),
      "15-01-2024-11-00.mp3",
    );
  });

  test("starts the download at the requested offset", async () => {
    mockDownloadTo.mockImplementationOnce(async (destination: Writable) => {
      destination.end();
    });

    const result = await download("15-01-2024-11-00.mp3", 100);
    if (!result) throw new Error("expected a stream");
    await result.cancel();

    expect(mockDownloadTo).toHaveBeenCalledWith(
      expect.anything(),
      "15-01-2024-11-00.mp3",
      100,
    );
  });

  test("returns undefined when the file disappeared from the listing", async () => {
    mockDownloadTo.mockRejectedValueOnce(
      new MockFTPError({ code: 550, message: "550 File unavailable" }),
    );

    await expect(download("15-01-2024-11-00.mp3")).resolves.toBeUndefined();
    expect(mockClose).toHaveBeenCalled();
  });

  test("closes the connection and rethrows other transfer errors", async () => {
    mockDownloadTo.mockRejectedValueOnce(new Error("421 too many connections"));

    await expect(download("15-01-2024-11-00.mp3")).rejects.toThrow(
      "421 too many connections",
    );
    expect(mockClose).toHaveBeenCalled();
  });
});
