// @vitest-environment node
import { createServer, type Server, type Socket } from "node:net";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { download, listFiles } from "./ftp.ts";

const { state } = vi.hoisted(() => ({ state: { port: 0 } }));

vi.mock("node:net", async (importOriginal) => {
  const net = await importOriginal<typeof import("node:net")>();
  return {
    ...net,
    connect: (options: { host?: string; port: number }) => {
      if (options.port === 21) {
        return net.connect({ host: "127.0.0.1", port: state.port });
      }
      return net.connect(options);
    },
  };
});

type Behavior = {
  loginFail?: boolean;
  listing?: string;
  content?: string;
  retrError?: { code: number; message: string };
  holdData?: boolean;
};

let behavior: Behavior = {};
const commands: string[] = [];
let server: Server;
let dataServer: Server | undefined;
let controlSocket: Socket | undefined;
let dataSocket: Socket | undefined;
let pendingData: Promise<Socket> | undefined;
let resolvePendingData: ((socket: Socket) => void) | undefined;

async function listenData() {
  dataServer?.close();
  dataSocket?.destroy();
  dataSocket = undefined;
  pendingData = new Promise<Socket>((resolve) => {
    resolvePendingData = resolve;
  });
  const listening = createServer((socket) => {
    dataSocket = socket;
    resolvePendingData?.(socket);
  });
  dataServer = listening;
  await new Promise<void>((resolve) =>
    listening.listen(0, "127.0.0.1", resolve),
  );
  const address = listening.address();
  if (!address || typeof address === "string") {
    throw new Error("expected a TCP address");
  }
  return address.port;
}

async function sendData(text: string, end = true) {
  const socket = dataSocket ?? (await pendingData);
  if (!socket) throw new Error("expected a data connection");
  socket.write(text);
  if (end) socket.end();
}

function handleControl(socket: Socket) {
  controlSocket = socket;
  let buffer = "";
  let rest = 0;

  const handleLine = async (line: string) => {
    commands.push(line);
    const gap = line.indexOf(" ");
    const command = gap === -1 ? line : line.slice(0, gap);
    const argument = gap === -1 ? "" : line.slice(gap + 1);

    switch (command) {
      case "USER":
        socket.write("331 Password required\r\n");
        return;
      case "PASS":
        socket.write(
          behavior.loginFail ? "530 Login incorrect\r\n" : "230 Logged in\r\n",
        );
        return;
      case "TYPE":
        socket.write("200 Type set\r\n");
        return;
      case "EPSV": {
        const port = await listenData();
        socket.write(`229 Entering Extended Passive Mode (|||${port}|)\r\n`);
        return;
      }
      case "MLSD":
        socket.write("150 Opening data for MLSD\r\n");
        await sendData(behavior.listing ?? "");
        socket.write("226 Transfer complete\r\n");
        return;
      case "REST":
        rest = Number(argument);
        socket.write("350 Restarting\r\n");
        return;
      case "RETR": {
        if (behavior.retrError) {
          const { code, message } = behavior.retrError;
          socket.write(`${code} ${message}\r\n`);
          return;
        }
        socket.write(`150 Opening data for ${argument}\r\n`);
        await sendData(
          (behavior.content ?? "").slice(rest),
          !behavior.holdData,
        );
        if (!behavior.holdData) socket.write("226 Transfer complete\r\n");
        return;
      }
      default:
        socket.write("500 Unknown command\r\n");
    }
  };

  socket.write("220 Ready\r\n");
  socket.on("data", (chunk) => {
    buffer += chunk.toString();
    for (;;) {
      const end = buffer.indexOf("\r\n");
      if (end === -1) break;
      const line = buffer.slice(0, end);
      buffer = buffer.slice(end + 2);
      void handleLine(line);
    }
  });
}

async function readText(stream: ReadableStream<Uint8Array>) {
  const reader = stream.getReader();
  let text = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    text += new TextDecoder().decode(value);
  }
  return text;
}

beforeEach(async () => {
  behavior = { listing: "", content: "" };
  commands.length = 0;
  dataSocket = undefined;
  controlSocket = undefined;
  resolvePendingData = undefined;
  pendingData = undefined;
  dataServer = undefined;
  server = createServer(handleControl);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("expected a TCP address");
  }
  state.port = address.port;
});

afterEach(async () => {
  vi.restoreAllMocks();
  dataSocket?.destroy();
  controlSocket?.destroy();
  dataServer?.close();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

describe("listFiles", () => {
  test("parses names and sizes from an MLSD listing", async () => {
    behavior.listing = [
      "type=cdir;modify=20260101000000; .",
      "type=file;modify=20261201185917;size=123; 15-01-2024-11-00.mp3",
      "type=file;modify=20261201195917;size=456; 16-01-2024-11-00.mp3",
      "type=pdir;modify=20260101000000; ..",
    ].join("\r\n");

    await expect(listFiles()).resolves.toEqual([
      { name: "15-01-2024-11-00.mp3", size: 123 },
      { name: "16-01-2024-11-00.mp3", size: 456 },
    ]);
    expect(commands).toContain("MLSD");
  });

  test("returns null when the login fails", async () => {
    behavior.loginFail = true;
    const error = vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(listFiles()).resolves.toBeNull();
    expect(error).toHaveBeenCalled();
  });
});

describe("download", () => {
  test("exposes the download as a web stream", async () => {
    behavior.content = "abc";

    const result = await download("15-01-2024-11-00.mp3");
    if (!result) throw new Error("expected a stream");

    await expect(readText(result)).resolves.toBe("abc");
    expect(commands).toContain("RETR 15-01-2024-11-00.mp3");
  });

  test("starts the download at the requested offset", async () => {
    behavior.content = "abcdef";

    const result = await download("15-01-2024-11-00.mp3", 3);
    if (!result) throw new Error("expected a stream");

    await expect(readText(result)).resolves.toBe("def");
    expect(commands).toContain("REST 3");
  });

  test("returns undefined when the file disappeared from the listing", async () => {
    behavior.retrError = { code: 550, message: "File unavailable" };

    await expect(download("15-01-2024-11-00.mp3")).resolves.toBeUndefined();
  });

  test("closes the connection and rethrows other transfer errors", async () => {
    behavior.retrError = { code: 421, message: "too many connections" };

    await expect(download("15-01-2024-11-00.mp3")).rejects.toThrow(
      "421 too many connections",
    );
  });

  test("closes the control socket when the reader cancels", async () => {
    behavior.content = "abc";
    behavior.holdData = true;

    const result = await download("15-01-2024-11-00.mp3");
    if (!result) throw new Error("expected a stream");
    const closed = new Promise<void>((resolve) => {
      controlSocket?.once("close", () => resolve());
    });

    const reader = result.getReader();
    const first = await reader.read();
    expect(first.done).toBe(false);
    expect(new TextDecoder().decode(first.value)).toBe("abc");
    await reader.cancel();
    await closed;

    expect(controlSocket?.destroyed).toBe(true);
  });
});
