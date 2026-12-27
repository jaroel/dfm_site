// @vitest-environment happy-dom
// @vitest-environment-options {"url": "https://www.dinxperfm.nl/uzg/"}
import { fireEvent, render, waitFor } from "@solidjs/testing-library";
import { Loading } from "solid-js";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import UZG from "./(uzg).tsx";

const mockFetchUzgListing = vi.hoisted(() => vi.fn());
const TITLE = "Dinxper FM - Uitzending gemist";
type FetchMock = (
  input: RequestInfo | URL,
  init?: RequestInit,
) => Promise<Response>;
const fetchMock = vi.fn<FetchMock>(
  async () => new Response(null, { status: 204 }),
);

function renderUzg() {
  return render(() => (
    <Loading fallback={null}>
      <UZG />
    </Loading>
  ));
}

vi.mock("~/uzg", async (importOriginal) => {
  const actual = await importOriginal<typeof import("~/uzg")>();
  return {
    ...actual,
    fetchUzgListing: mockFetchUzgListing,
  };
});

vi.mock("@solidjs/router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@solidjs/router")>();
  return {
    ...actual,
    query: <T,>(fn: T) => fn,
  };
});

beforeEach(() => {
  mockFetchUzgListing.mockReset();
  fetchMock.mockClear();
  vi.stubGlobal("fetch", fetchMock);
  document.title = TITLE;
});

afterEach(() => {
  vi.unstubAllGlobals();
});

test("renders header elements", async () => {
  mockFetchUzgListing.mockResolvedValue([]);

  const { getByRole, getByText, getByTitle, getByAltText } = renderUzg();

  await waitFor(() => {
    expect(getByRole("heading", { name: "Uitzending gemist" })).toBeTruthy();
  });

  const backLink = getByTitle("Terug naar homepage");
  expect(backLink.getAttribute("href")).toBe("/");

  expect(
    getByAltText("Dinxper FM - Het swingende geluid van Dinxperlo!"),
  ).toBeTruthy();
  expect(getByText("Het swingende geluid van Dinxperlo!")).toBeTruthy();
  await waitFor(() => {
    expect(
      getByText(
        "Dit zijn opnames van uitzendingen op de Dinxper FM stream. Gebruik de speler om de uitzending terug te luisteren of klik de link om de uitzending op te slaan.",
      ),
    ).toBeTruthy();
  });
});

test("renders recordings", async () => {
  mockFetchUzgListing.mockResolvedValue([
    new Date("2024-01-15T10:00:00+01:00").getTime(),
    new Date("2024-01-15T11:00:00+01:00").getTime(),
    new Date("2024-01-15T12:00:00+01:00").getTime(),
  ]);

  const { getAllByRole, container } = renderUzg();

  await waitFor(() => {
    const buttons = getAllByRole("button");
    expect(buttons.length).toBe(3);

    buttons.forEach((button, index) => {
      const hour = 12 - index;
      expect(button.title).toContain(`${hour}:00 uur`);
    });
  });

  await waitFor(() => {
    const links = container.querySelectorAll('a[rel="external"]');
    expect(
      [...links].map((link) => ({
        href: link.getAttribute("href"),
        text: link.textContent,
      })),
    ).toEqual([
      {
        href: "/uzg/15-01-2024-12-00.mp3",
        text: "download",
      },
      {
        href: "/uzg/15-01-2024-11-00.mp3",
        text: "download",
      },
      {
        href: "/uzg/15-01-2024-10-00.mp3",
        text: "download",
      },
    ]);
  });
});

test("tracks a download event with the target url", async () => {
  mockFetchUzgListing.mockResolvedValue([
    new Date("2024-01-15T12:00:00+01:00").getTime(),
  ]);

  const { container } = renderUzg();
  await waitFor(() => {
    expect(container.querySelector('a[rel="external"]')).toBeTruthy();
  });

  const link = container.querySelector<HTMLAnchorElement>('a[rel="external"]');
  if (!link) throw new Error("expected a download link");
  link.addEventListener("click", (event) => event.preventDefault());
  fireEvent.click(link);

  expect(fetchMock).toHaveBeenCalledTimes(1);
  const [url, init] = fetchMock.mock.calls[0];
  expect(url).toBe("https://umami.jaroel.nl/api/send");
  if (typeof init?.body !== "string") {
    throw new Error("expected a JSON string body");
  }
  expect(JSON.parse(init.body)).toEqual({
    type: "event",
    payload: {
      website: "79a249ec-dc93-44d7-ae24-39f8f955c0af",
      hostname: "www.dinxperfm.nl",
      url: "/uzg/",
      title: TITLE,
      name: "download",
      data: { url: "/uzg/15-01-2024-12-00.mp3" },
    },
  });
  expect(init.keepalive).toBe(true);
  expect(init.credentials).toBe("omit");
});

test("renders empty state", async () => {
  mockFetchUzgListing.mockResolvedValue([]);

  const { getByText } = renderUzg();

  await waitFor(() => {
    expect(
      getByText("Op dit moment zijn er geen uitzendingen beschikbaar."),
    ).toBeTruthy();
  });
});
