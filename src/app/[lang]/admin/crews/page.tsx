import { notFound } from "next/navigation";
import { getDictionary, hasLocale } from "../../dictionaries";
import { createCrewAction, updateCrewAction } from "../actions";
import { Flash } from "@/components/Flash";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function Crews({ params, searchParams }: PageProps<"/[lang]/admin/crews">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  await requireUser(lang, ["OWNER"]);
  const sp = await searchParams;
  const d = await getDictionary(lang);
  const t = d.admin.cr;
  const crews = await db.crew.findMany({ orderBy: { name: "asc" } });
  return (
    <div>
      <h1 className="text-5xl">{t.title}</h1>
      <p className="mt-2 text-muted">{t.note}</p>
      <Flash sp={sp} errors={d.admin.errors} ok={d.admin.done} />
      <form action={createCrewAction.bind(null, lang)} className="card mt-6 flex flex-wrap items-end gap-3" aria-labelledby="newcr">
        <h2 id="newcr" className="w-full text-2xl">{t.new}</h2>
        <div><label className="label" htmlFor="newcr-name">{t.name}</label><input id="newcr-name" name="name" className="field" required minLength={2} maxLength={40} /></div>
        <button className="btn" data-testid="newcr-submit">{d.admin.create}</button>
      </form>
      <ul className="mt-8 grid gap-3">
        {crews.map((c) => (
          <li key={c.id} className="card" data-testid="crew-row" data-name={c.name}>
            <form action={updateCrewAction.bind(null, lang, c.id)} className="flex flex-wrap items-end gap-3">
              <div><label className="label" htmlFor={`n-${c.id}`}>{t.name}</label><input id={`n-${c.id}`} name="name" className="field" required minLength={2} maxLength={40} defaultValue={c.name} /></div>
              <label className="flex items-center gap-2 pb-3 font-bold"><input id={`a-${c.id}`} type="checkbox" name="active" defaultChecked={c.active} /> {t.active}</label>
              <button className="btn btn-ghost" data-testid="crew-save">{d.admin.save}</button>
            </form>
          </li>
        ))}
      </ul>
    </div>
  );
}
