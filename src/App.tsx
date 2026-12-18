import cabinWoff2 from "@fontsource/cabin/files/cabin-latin-400-normal.woff2?url";
import { ResponsiveImage } from "@responsive-image/solid";
import { Link, Meta, Style, Title } from "@solidjs/meta";
import { Errored, Loading } from "solid-js";
import bgImage from "~/assets/dfm_studio-blurred.jpg?w=800;1600&format=avif;webp;jpeg&lqip=inline&responsive";
import favicon from "~/assets/favicon.ico?url";
import Player from "~/components/Player.tsx";
import responsiveImageCss from "~/responsive-image.css?raw";
import { Router } from "~/router";
import "./app.css";

export default function App() {
  return (
    <Router>
      {(props) => (
        <>
          <Link
            rel="preload"
            as="font"
            type="font/woff2"
            href={cabinWoff2}
            crossorigin="anonymous"
          />
          <Link rel="icon" href={favicon} />
          <Style key="backdrop-bg">
            {"html, body { background-color: #928874; }"}
          </Style>
          <Style key="responsive-image">{responsiveImageCss}</Style>
          <Title>Dinxper FM - Het swingende geluid van Dinxperlo</Title>
          <Meta
            name="description"
            content="Dinxper FM - Het swingende geluid van Dinxperlo"
          />
          <Meta
            property="og:title"
            content="Dinxper FM - Het swingende geluid van Dinxperlo"
          />
          <Meta
            property="og:description"
            content="Dinxper FM - Het swingende geluid van Dinxperlo"
          />
          <div class="relative h-screen bg-backdrop text-slate-50">
            <ResponsiveImage
              src={bgImage}
              alt=""
              width={800}
              loading="eager"
              fetchpriority="high"
              class="fixed inset-0 size-full object-cover"
            />
            <div class="relative h-screen overflow-auto bg-black/75">
              <div class="mx-auto max-w-6xl">
                <Errored
                  fallback={() => (
                    <main class="p-8 text-center">
                      Er ging iets mis. Probeer het later opnieuw.
                    </main>
                  )}
                >
                  <Loading fallback={null}>{props.children}</Loading>
                </Errored>
                <Player />
                <Nav />
              </div>
            </div>
          </div>
        </>
      )}
    </Router>
  );
}

function Nav() {
  return (
    <nav class="flex justify-center bg-gray-100 p-2 text-black">
      <ul class="flex flex-wrap gap-x-8 gap-y-2">
        <li>
          <a href={Router.paths()} title="DinxperFM home page">
            Home page
          </a>
        </li>
        <li>
          <a
            href="https://www.facebook.com/DinxperFM"
            title="DinxperFM Facebook pagina"
            class="flex flex-row items-center"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="16"
              height="16"
              fill="currentColor"
              class="bi bi-facebook mr-1"
              viewBox="0 0 16 16"
            >
              <title>DinxperFM Facebook pagina</title>
              <path d="M16 8.049c0-4.446-3.582-8.05-8-8.05C3.58 0-.002 3.603-.002 8.05c0 4.017 2.926 7.347 6.75 7.951v-5.625h-2.03V8.05H6.75V6.275c0-2.017 1.195-3.131 3.022-3.131.876 0 1.791.157 1.791.157v1.98h-1.009c-.993 0-1.303.621-1.303 1.258v1.51h2.218l-.354 2.326H9.25V16c3.824-.604 6.75-3.934 6.75-7.951z" />
            </svg>
            Facebook pagina
          </a>
        </li>
        <li>
          <a
            href="mailto:info@dinxperfm.nl"
            title="Stuur een email naar info@dinxperfm.nl"
            class="flex flex-row items-center"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="16"
              height="16"
              fill="currentColor"
              class="bi bi-envelope-fill mr-1"
              viewBox="0 0 16 16"
            >
              <title>Stuur een email naar info@dinxperfm.nl</title>
              <path d="M.05 3.555A2 2 0 0 1 2 2h12a2 2 0 0 1 1.95 1.555L8 8.414.05 3.555zM0 4.697v7.104l5.803-3.558L0 4.697zM6.761 8.83l-6.57 4.027A2 2 0 0 0 2 14h12a2 2 0 0 0 1.808-1.144l-6.57-4.027L8 9.586l-1.239-.757zm3.436-.586L16 11.801V4.697l-5.803 3.546z" />
            </svg>
            info@dinxperfm.nl
          </a>
        </li>
        <li>Bezoekadres: Europastraat 6, 7091 XC, Dinxperlo</li>
      </ul>
    </nav>
  );
}
