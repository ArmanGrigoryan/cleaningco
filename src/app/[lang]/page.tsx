import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getDictionary, hasLocale } from "./dictionaries";
import { SERVICES } from "@/lib/rules";
import { alternates } from "@/lib/site";

export async function generateMetadata({ params }: PageProps<"/[lang]">): Promise<Metadata> {
  const { lang } = await params;
  if (!hasLocale(lang)) return {};
  const d = await getDictionary(lang);
  return { title: { absolute: d.meta.homeTitle }, description: d.meta.homeDesc, alternates: alternates(lang), openGraph: { title: d.meta.homeTitle, description: d.meta.homeDesc } };
}

export default async function Home({ params }: PageProps<"/[lang]">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const d = await getDictionary(lang);
  const h = d.home;
  const ld = { "@context": "https://schema.org", "@type": "HouseCleaningService", name: "Fresh Start Cleaning (demo)", description: d.meta.homeDesc, areaServed: "Ghent" };
  return (
    <div>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} />
      <section className="hero-aqua">
        <div className="mx-auto max-w-6xl px-4 py-16 md:py-24">
          <p className="eyebrow">{h.kicker}</p>
          <h1 className="mt-3 max-w-3xl text-5xl md:text-7xl">{h.title}</h1>
          <p className="mt-6 max-w-xl text-lg text-white/85">{h.lead}</p>
          <div className="mt-8 flex flex-wrap gap-4">
            <Link href={`/${lang}/book`} className="btn btn-accent" data-testid="cta-book">{h.cta}</Link>
            <Link href={`/${lang}/services`} className="btn btn-ghost !border-white !text-white">{h.ctaServices}</Link>
          </div>
        </div>
      </section>

      <section className="mx-auto mt-14 max-w-6xl px-4" aria-labelledby="why">
        <h2 id="why" className="sr-only">{h.title}</h2>
        <ul className="grid gap-4 md:grid-cols-3">
          {([["why1", "why1d"], ["why2", "why2d"], ["why3", "why3d"]] as const).map(([t, x]) => <li key={t} className="card"><h3 className="text-2xl">{h[t]}</h3><p className="mt-2 text-sm text-muted">{h[x]}</p></li>)}
        </ul>
      </section>

      <section className="mx-auto mt-14 max-w-6xl px-4" aria-labelledby="sv">
        <h2 id="sv" className="text-4xl">{h.servicesTitle}</h2>
        <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {SERVICES.map((s) => <li key={s} className="card"><h3 className="text-xl">{d.svc[s].name}</h3><p className="mt-2 text-sm text-muted">{d.svc[s].desc}</p></li>)}
        </ul>
      </section>

      <section className="mx-auto my-14 max-w-6xl px-4" aria-labelledby="ar">
        <div className="card flex flex-wrap items-center justify-between gap-4">
          <div><h2 id="ar" className="text-3xl">{h.areaTitle}</h2><p className="mt-2 text-muted">{h.areaText}</p></div>
          <Link href={`/${lang}/book`} className="btn">{h.cta}</Link>
        </div>
      </section>
    </div>
  );
}
