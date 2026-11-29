import { notFound } from "next/navigation";
import { getDictionary, hasLocale } from "../../dictionaries";
import { cancelAction, confirmAction, declineAction, finishAction } from "../actions";
import { AutoRefresh } from "@/components/AutoRefresh";
import { Flash } from "@/components/Flash";
import { activeCrews } from "@/lib/clean";
import { dayString } from "@/lib/common";
import { db } from "@/lib/db";
import { CREW_DAY_HOURS, type Service } from "@/lib/rules";
import { requireUser } from "@/lib/session";
import { formatPrice } from "@/lib/site";

export const dynamic = "force-dynamic";

export default async function Jobs({ params, searchParams }: PageProps<"/[lang]/admin/jobs">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  await requireUser(lang, ["OWNER", "STAFF"]);
  const sp = await searchParams;
  const d = await getDictionary(lang);
  const t = d.admin.jb;
  const [rows, crews] = await Promise.all([
    db.job.findMany({ orderBy: [{ status: "asc" }, { date: "asc" }], take: 60, include: { crew: true } }),
    activeCrews(),
  ]);
  // Hours already confirmed per crew and day, shown next to the crew choice.
  const confirmed = await db.job.findMany({ where: { status: "CONFIRMED" }, select: { crewId: true, date: true, hours: true } });
  const used = (crewId: string, day: Date) => confirmed.filter((j) => j.crewId === crewId && dayString(j.date) === dayString(day)).reduce((s, j) => s + j.hours, 0);
  const day = (x: Date) => new Intl.DateTimeFormat(`${lang}-BE`, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(x);
  return (
    <div>
      <AutoRefresh seconds={20} />
      <h1 className="text-5xl">{t.title}</h1>
      <Flash sp={sp} errors={d.admin.errors} ok={d.admin.done} />
      <ul className="mt-6 grid gap-4" data-testid="jobs">
        {rows.map((r) => (
          <li key={r.id} className="card" data-testid="job-row" data-no={r.jobNo} data-status={r.status} data-name={r.name}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p><span className="font-mono font-bold">#{r.jobNo}</span> · <strong className="display text-xl">{r.name}</strong> <span className="text-muted">{r.email} · {r.phone}</span></p>
                <p className="text-sm text-muted">{d.svc[r.service as Service].name} · {r.area} m² · {r.street}, {r.postcode} {r.city}</p>
                <p className="mt-1 text-sm"><strong>{day(r.date)}</strong> · {t.hours}: {r.hours} · {formatPrice(r.totalCents, lang)}{r.crew ? ` · ${r.crew.name}` : ""}</p>
              </div>
              <span className="chip" data-testid="status">{d.job.status[r.status].split(":")[0]}</span>
            </div>
            <div className="mt-3 flex flex-wrap items-end gap-3">
              {r.status === "REQUESTED" && (
                <>
                  <form action={confirmAction.bind(null, lang, r.id)} className="flex flex-wrap items-end gap-2">
                    <div><label className="label" htmlFor={`crew-${r.id}`}>{t.assign}</label>
                      <select id={`crew-${r.id}`} name="crewId" className="field !min-h-[40px]">
                        {crews.map((c) => <option key={c.id} value={c.id}>{c.name} ({used(c.id, r.date)}/{CREW_DAY_HOURS} h)</option>)}
                      </select></div>
                    <button className="btn" data-testid="confirm">{t.confirm}</button>
                  </form>
                  <form action={declineAction.bind(null, lang, r.id)}><button className="btn btn-ghost" data-testid="decline">{t.decline}</button></form>
                </>
              )}
              {r.status === "CONFIRMED" && <form action={finishAction.bind(null, lang, r.id)}><button className="btn" data-testid="finish">{t.done}</button></form>}
              {(r.status === "REQUESTED" || r.status === "CONFIRMED") && <form action={cancelAction.bind(null, lang, r.id)}><button className="btn btn-ghost" data-testid="cancel">{t.cancel}</button></form>}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
