import { connect as netConnect, type Socket } from "node:net";
import { PassThrough, Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

// ponytail: credentials hardcoded on purpose, the container gets no env.
const FTP_HOST = "dinxperfm.freeddns.org";
const FTP_USER = "UZG";
const FTP_PASSWORD = "4862KpZ2";

const FTP_TIMEOUT = 10_000;

export type FTPFile = { name: string; size: number };

type Reply = { code: number; message: string };

class FTPError extends Error {
  readonly code: number;

  constructor(reply: Reply) {
    super(`${reply.code} ${reply.message}`);
    this.name = "FTPError";
    this.code = reply.code;
  }
}

function check(reply: Reply, ...codes: number[]) {
  if (!codes.includes(reply.code)) throw new FTPError(reply);
}

/** One FTP control connection: turns incoming lines into code/message replies. */
class Control {
  #socket: Socket;
  #buffer = "";
  #multiline: string[] | null = null;
  #queued: Reply[] = [];
  #waiters: Array<{
    resolve: (reply: Reply) => void;
    reject: (error: Error) => void;
  }> = [];
  #failure: Error | null = null;

  constructor() {
    const socket = netConnect({ host: FTP_HOST, port: 21 });
    this.#socket = socket;
    socket.setEncoding("utf8");
    socket.on("data", (chunk: string) => this.#receive(chunk));
    socket.on("error", (error) => this.#fail(error));
    socket.on("close", () => this.#fail(new Error("FTP connection closed")));
  }

  get remoteAddress() {
    return (this.#socket.remoteAddress ?? FTP_HOST).replace(/^::ffff:/i, "");
  }

  close() {
    this.#socket.destroy();
  }

  send(command: string, timeout = FTP_TIMEOUT) {
    this.#socket.write(`${command}\r\n`);
    return this.next(timeout);
  }

  next(timeout = FTP_TIMEOUT): Promise<Reply> {
    const ready = this.#queued.shift();
    if (ready) return Promise.resolve(ready);
    if (this.#failure) return Promise.reject(this.#failure);
    return new Promise<Reply>((resolve, reject) => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const waiter = {
        resolve: (reply: Reply) => {
          if (timer !== undefined) clearTimeout(timer);
          resolve(reply);
        },
        reject: (error: Error) => {
          if (timer !== undefined) clearTimeout(timer);
          reject(error);
        },
      };
      if (timeout > 0) {
        timer = setTimeout(() => {
          this.#waiters = this.#waiters.filter((entry) => entry !== waiter);
          reject(new Error("FTP timeout"));
        }, timeout);
      }
      this.#waiters.push(waiter);
    });
  }

  #fail(error: Error) {
    if (this.#failure) return;
    this.#failure = error;
    for (const waiter of this.#waiters) waiter.reject(error);
    this.#waiters = [];
  }

  #deliver(reply: Reply) {
    const waiter = this.#waiters.shift();
    if (waiter) waiter.resolve(reply);
    else this.#queued.push(reply);
  }

  #receive(chunk: string) {
    this.#buffer += chunk;
    for (;;) {
      const end = this.#buffer.indexOf("\n");
      if (end === -1) return;
      const line = this.#buffer.slice(0, end).replace(/\r$/, "");
      this.#buffer = this.#buffer.slice(end + 1);
      this.#line(line);
    }
  }

  #line(line: string) {
    if (this.#multiline) {
      this.#multiline.push(line);
      const code = this.#multiline[0].slice(0, 3);
      if (line.startsWith(`${code} `)) {
        const message = this.#multiline
          .map((entry) => entry.slice(4))
          .join("\n");
        this.#multiline = null;
        this.#deliver({ code: Number(code), message });
      }
      return;
    }
    const match = /^(\d{3})([ -])(.*)$/.exec(line);
    if (!match) return;
    if (match[2] === "-") {
      this.#multiline = [line];
      return;
    }
    this.#deliver({ code: Number(match[1]), message: match[3] });
  }
}

async function connect() {
  const control = new Control();
  try {
    check(await control.next(), 220);
    const user = await control.send(`USER ${FTP_USER}`);
    if (user.code === 331) {
      check(await control.send(`PASS ${FTP_PASSWORD}`), 230, 202);
    } else {
      check(user, 230);
    }
    check(await control.send("TYPE I"), 200);
    return control;
  } catch (error) {
    control.close();
    throw error;
  }
}

async function connectData(host: string, port: number) {
  const socket = netConnect({ host, port });
  socket.setTimeout(FTP_TIMEOUT);
  try {
    await new Promise<void>((resolve, reject) => {
      const onError = (error: Error) => reject(error);
      const onTimeout = () => {
        socket.destroy();
        reject(
          new Error(`Timeout opening FTP data connection to ${host}:${port}`),
        );
      };
      socket.once("error", onError);
      socket.once("timeout", onTimeout);
      socket.once("connect", () => {
        socket.off("error", onError);
        socket.off("timeout", onTimeout);
        resolve();
      });
    });
  } finally {
    socket.setTimeout(0);
  }
  return socket;
}

async function openData(control: Control) {
  const epsv = await control.send("EPSV");
  if (epsv.code === 229) {
    const port = /\|{3}(\d+)\|/.exec(epsv.message)?.[1];
    if (!port) throw new Error(`Malformed EPSV response: ${epsv.message}`);
    return connectData(control.remoteAddress, Number(port));
  }

  const pasv = await control.send("PASV");
  if (pasv.code !== 227) throw new FTPError(pasv);
  const match = /(\d+),(\d+),(\d+),(\d+),(\d+),(\d+)/.exec(pasv.message);
  if (!match) throw new Error(`Malformed PASV response: ${pasv.message}`);
  const host = `${match[1]}.${match[2]}.${match[3]}.${match[4]}`;
  const controlHost = control.remoteAddress;
  if (host !== controlHost && !(isLoopback(host) && isLoopback(controlHost))) {
    throw new Error(`PASV returned data host ${host}, expected ${controlHost}`);
  }
  return connectData(host, Number(match[5]) * 256 + Number(match[6]));
}

function isLoopback(host: string) {
  return host === "127.0.0.1" || host === "::1";
}

/** Parse an MLSD listing into the name and size of every entry. */
function parseMlsd(text: string): FTPFile[] {
  const files: FTPFile[] = [];
  for (const line of text.split(/\r?\n/)) {
    const gap = line.indexOf(" ");
    if (gap === -1) continue;
    const facts = line.slice(0, gap).split(";");
    const name = line.slice(gap + 1);
    if (!name || name === "." || name === "..") continue;
    if (facts.includes("type=cdir") || facts.includes("type=pdir")) continue;
    const size = facts.find((fact) => fact.startsWith("size="))?.slice(5);
    files.push({ name, size: Number(size ?? 0) });
  }
  return files;
}

/** Raw entries in the FTP root, or `null` when the host is unreachable. */
export async function listFiles() {
  let control: Control | undefined;
  let data: Socket | undefined;
  try {
    control = await connect();
    const socket = await openData(control);
    data = socket;
    const started = await control.send("MLSD");
    if (started.code !== 125 && started.code !== 150) {
      throw new FTPError(started);
    }
    const chunks: Buffer[] = [];
    socket.on("data", (chunk: Buffer) => chunks.push(chunk));
    socket.setTimeout(FTP_TIMEOUT, () => {
      socket.destroy(new Error("FTP listing timed out"));
    });
    await new Promise<void>((resolve, reject) => {
      socket.once("end", resolve);
      socket.once("error", reject);
    });
    const done = await control.next();
    if (done.code !== 226 && done.code !== 250) throw new FTPError(done);
    return parseMlsd(Buffer.concat(chunks).toString("utf8"));
  } catch (error) {
    // Missing credentials or an unreachable host must not take the server
    // down: an unhandled rejection from the SSR preload would exit Bun.
    console.error("FTP listing failed:", error);
    return null;
  } finally {
    data?.destroy();
    control?.close();
  }
}

/**
 * Destroy the socket when the server stops sending data while we are ready to
 * receive. Backpressure from a slow consumer is not a stalled transfer.
 */
function watchStall(socket: Socket, onStall: (error: Error) => void) {
  const interval = 1_000;
  let lastBytes = socket.bytesRead;
  let idle = 0;
  const timer = setInterval(() => {
    if (socket.isPaused()) {
      idle = 0;
      return;
    }
    if (socket.bytesRead !== lastBytes) {
      lastBytes = socket.bytesRead;
      idle = 0;
      return;
    }
    idle += interval;
    if (idle >= FTP_TIMEOUT) onStall(new Error("FTP transfer stalled"));
  }, interval);
  timer.unref();
  return () => clearInterval(timer);
}

/**
 * Open `name` for reading, from `startAt` bytes when given. `undefined` when
 * the file vanished between the cached listing and this request (FTP 550).
 */
export async function download(name: string, startAt = 0) {
  const control = await connect();
  const stream = new PassThrough();
  stream.once("error", () => {
    // Consumed by the caller through the response body; without a listener
    // node treats it as an unhandled 'error' and exits.
  });
  // A client that stops playback cancels the response body, which destroys
  // this stream. Close the control and data sockets with it.
  let data: Socket | undefined;
  stream.once("close", () => {
    data?.destroy();
    control.close();
  });

  try {
    data = await openData(control);
    if (startAt > 0) {
      check(await control.send(`REST ${startAt}`), 350);
    }
    const reply = await control.send(`RETR ${name}`);
    if (reply.code !== 125 && reply.code !== 150) throw new FTPError(reply);

    const dataSocket = data;
    const transfer = Promise.all([
      pipeline(dataSocket, stream),
      control.next(0).then((done) => {
        if (done.code !== 226 && done.code !== 250) throw new FTPError(done);
      }),
    ]).then(() => undefined);
    const stopped = transfer.catch((error: unknown) => {
      stream.destroy(error instanceof Error ? error : new Error(String(error)));
      throw error;
    });
    const cleanup = () => {
      dataSocket.destroy();
      control.close();
    };
    void stopped.then(cleanup, cleanup);

    try {
      // Resolve once buffered bytes are readable, or if the transfer ended
      // first (empty file). An error before any byte rejects here instead.
      await new Promise<void>((resolve, reject) => {
        stream.once("readable", resolve);
        stopped.then(resolve, reject);
      });
    } catch (error) {
      dataSocket.destroy();
      control.close();
      stream.destroy();
      throw error;
    }

    const stopStall = watchStall(dataSocket, (error) => {
      stream.destroy(error);
    });
    void stopped.then(stopStall, stopStall);

    // Node's ReadableStream is structurally distinct from the DOM one that
    // BodyInit expects, though the runtime object is the same.
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion
    return Readable.toWeb(stream) as unknown as ReadableStream<Uint8Array>;
  } catch (error) {
    data?.destroy();
    control.close();
    stream.destroy();
    // The caller's allow-list is a cached listing, but the file can
    // disappear since. Anything else is a real failure.
    if (error instanceof FTPError && error.code === 550) return undefined;
    throw error;
  }
}
