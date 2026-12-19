import { ResponsiveImage } from "@responsive-image/solid";
import { For } from "solid-js";
import dedriesprong from "~/assets/sponsors/dedriesprong.jpg?w=250;500&format=avif;webp;png&lqip=inline&responsive";
import harmtakke from "~/assets/sponsors/logo-harmtakke.jpg?w=250;500&format=avif;webp;png&lqip=inline&responsive";
import logo15 from "~/assets/sponsors/logo15.jpg?w=250;500&format=avif;webp;png&lqip=inline&responsive";
import logo16 from "~/assets/sponsors/logo16.jpg?w=250;500&format=avif;webp;png&lqip=inline&responsive";
import logo23 from "~/assets/sponsors/logo23.jpg?w=250;500&format=avif;webp;png&lqip=inline&responsive";
import makt from "~/assets/sponsors/makt.jpg?w=250;500&format=avif;webp;png&lqip=inline&responsive";
import tibatek from "~/assets/sponsors/tibatek_logo_web.png?w=250;500&format=avif;webp;png&lqip=inline&responsive";
import logo from "~/assets/logodinxperfm.png?w=320;384;640;768&format=avif;webp;png&responsive";
import programmering from "~/assets/programmering.jpg?w=360;560;640;721;824;918&format=avif;webp;jpeg&lqip=color&responsive";
import Controls from "~/components/Controls.tsx";

const SPONSORS = [
  {
    href: "https://www.facebook.com/markt.dinxperlo/",
    alt: "Logo van de markt van Dinxperlo",
    image: makt,
  },
  {
    href: "https://podesta.nl/",
    alt: "Logo van Podesta",
    image: logo15,
  },
  {
    href: "https://www.facebook.com/Adviesbureau-Roenhorst-Dinxperlo-234893600009274/",
    alt: "Logo van Adviesbureau Roenhorst",
    image: logo16,
  },
  {
    href: "http://www.vvnf.nl/home",
    alt: "Logo van VVNF",
    image: logo23,
  },
  {
    href: "https://harmtakke.nl",
    alt: "Logo van Harm Takke",
    image: harmtakke,
  },
  {
    href: "https://tibatek.de",
    alt: "Logo van Tibatek",
    image: tibatek,
    class: "bg-white p-2",
  },
  {
    href: "https://www.facebook.com/CafetariadeDriesprongDinxperlo/?locale=nl_NL",
    alt: "Logo van Cafetaria de Driesprong",
    image: dedriesprong,
  },
];

export default function Home() {
  return (
    <>
      <div class="my-10 flex justify-evenly">
        <div class="w-full max-w-[clamp(20rem,80vw,24rem)]">
          <ResponsiveImage
            src={logo}
            alt="Dinxper FM - Het swingende geluid van Dinxperlo!"
            sizes="(min-width: 480px) 384px, (min-width: 400px) 80vw, (min-width: 320px) 320px, 100vw"
            fetchpriority="high"
          />
          <p class="mt-4 text-center">Het swingende geluid van Dinxperlo!</p>
        </div>
      </div>
      <nav class="flex justify-evenly bg-gray-100">
        <ul class="my-1 flex list-none flex-wrap gap-4">
          <li>
            <Controls
              title="Luister naar Dinxper FM - Het swingende geluid van Dinxperlo!"
              label="Luister live!"
              src="https://stream.dinxperfm.nl/1"
            />
          </li>
          <li>
            <a
              class="my-1 flex cursor-pointer items-center rounded-full border border-gray-800 bg-gray-100 px-4 py-2 text-gray-800 no-underline hover:bg-gray-800 hover:text-white"
              href="/uzg/"
              title="Uitzending gemist? Luister ze terug!"
            >
              Uitzending gemist?
            </a>
          </li>
        </ul>
      </nav>
      <div class="mt-10 flex justify-center">
        <ResponsiveImage
          src={programmering}
          alt="Programmering van Dinxperlo FM"
          sizes="(min-width: 1084px) 1084px, 100vw"
          fetchpriority="high"
          loading="eager"
          class="max-w-[1084px]"
        />
      </div>
      <div class="text-center">
        <a
          target="_blank"
          rel="noopener noreferrer"
          class="text-blue-400"
          href={programmering.imageUrlFor(1084)}
          title="Bekijk het programma in een nieuw scherm"
        >
          In nieuwe pagina openen
        </a>
      </div>
      <div class="mt-10 text-center">
        <h2 class="mb-8 text-2xl">
          Dinxper FM wordt mede mogelijk gemaakt door
        </h2>
        <div
          class="flex flex-row flex-wrap justify-evenly"
          data-testid="sponsors"
        >
          <For each={SPONSORS}>
            {(sponsor) => (
              <div class="mb-2 p-1">
                <a
                  href={sponsor.href}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <ResponsiveImage
                    src={sponsor.image}
                    alt={sponsor.alt}
                    loading="lazy"
                    width={250}
                    class={sponsor.class}
                  />
                </a>
              </div>
            )}
          </For>
        </div>
      </div>
    </>
  );
}
