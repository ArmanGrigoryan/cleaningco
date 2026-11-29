import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getDictionary, hasLocale } from "../dictionaries";
import { EXTRAS, EXTRA_INFO, FREQUENCIES, FREQ_DISCOUNT, M2_PER_HOUR, SERVICES, canRepeat } from "@/lib/rules";
import { alternates, formatPrice } from "@/lib/site";

export async function generateMetadata({ params }: PageProps<"/[lang]/services">): Promise<Metadata> {
  const { lang } = await params;
  if (!hasLocale(lang)) return {};
  const d = await getDictionary(lang);
  return { title: d.meta.servicesTitle, description: d.meta.servicesDesc, alternates: alternates(lang, "/services") };
}

export default async function Services({ params }: PageProps<"/[lang]/services">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const d = await getDictionary(lang);
  const t = d.svc;
  return (
    <div className="mx-auto max-w-5xl px-4 py-12">
      <h1 className="text-5xl">{t.title}</h1>
      <p className="mt-3 max-w-2xl text-lg text-muted">{t.lead}</p>
      <ul className="mt-8 grid gap-4 md:grid-cols-2">
        {SERVICES.map((s) => (
          <li key={s} className="card" data-testid="service">
            <h2 className="text-2xl">{t[s].name}</h2>
            <p className="mt-2 text-muted">{t[s].desc}</p>
            <p className="mt-3 text-sm font-bold">{t.speed.replace("{n}", String(M2_PER_HOUR[s]))}</p>
            <p className="text-sm text-muted">{canRepeat(s) ? t.repeatYes : t.repeatNo}</p>
          </li>
        ))}
      </ul>
      <h2 className="mt-12 text-3xl">{t.extrasTitle}</h2>
      <ul className="mt-4 flex flex-wrap gap-3">
        {EXTRAS.map((e) => <li key={e} className="pill" data-testid="extra"><strong>{t.extra[e]}</strong> {t.extraPrice.replace("{price}", formatPrice(EXTRA_INFO[e].cents, lang)).replace("{min}", String(Math.round(EXTRA_INFO[e].hours * 60)))}</li>)}
      </ul>
      <h2 className="mt-12 text-3xl">{t.discountsTitle}</h2>
      <ul className="mt-4 grid gap-2 sm:grid-cols-2">
        {FREQUENCIES.filter((f) => FREQ_DISCOUNT[f] > 0).map((f) => <li key={f} className="card !p-3 font-bold">{t.freq[f]}</li>)}
      </ul>
      <p className="mt-3 text-muted">{t.surcharge}</p>
      <Link href={`/${lang}/book`} className="btn mt-8">{t.cta}</Link>
    </div>
  );
}
