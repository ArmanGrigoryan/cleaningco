import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getDictionary, hasLocale } from "../dictionaries";
import { BookForm } from "./BookForm";
import { alternates } from "@/lib/site";

export async function generateMetadata({ params }: PageProps<"/[lang]/book">): Promise<Metadata> {
  const { lang } = await params;
  if (!hasLocale(lang)) return {};
  const d = await getDictionary(lang);
  return { title: d.meta.bookTitle, description: d.meta.bookDesc, alternates: alternates(lang, "/book") };
}

export default async function Book({ params }: PageProps<"/[lang]/book">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const d = await getDictionary(lang);
  const labels = { svc: d.svc, bk: d.bk, q: d.q };
  return (
    <div className="mx-auto max-w-5xl px-4 py-12">
      <h1 className="text-5xl">{d.bk.title}</h1>
      <p className="mt-3 max-w-2xl text-lg text-muted">{d.bk.lead}</p>
      <div className="mt-8"><BookForm lang={lang} labels={labels} errors={d.bkerr} /></div>
    </div>
  );
}
