import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getDictionary, hasLocale } from "../../dictionaries";
import { cancelAction } from "./actions";
import { Flash } from "@/components/Flash";
import { jobByToken } from "@/lib/clean";
import { cancelFee, type Extra, type Frequency, type JobStatus, type Service } from "@/lib/rules";
import { formatPrice } from "@/lib/site";

export async function generateMetadata({ params }: PageProps<"/[lang]/job/[token]">): Promise<Metadata> {
  const { lang } = await params;
  const title = hasLocale(lang) ? (await getDictionary(lang)).job.title : "Fresh Start";
  return { title, robots: { index: false, follow: false } };
}
export const dynamic = "force-dynamic";

export default async function JobPage({ params, searchParams }: PageProps<"/[lang]/job/[token]">) {
  const { lang, token } = await params;
  if (!hasLocale(lang)) notFound();
  const job = await jobByToken(token);
  if (!job) notFound();
  const sp = await searchParams;
  const d = await getDictionary(lang);
  const t = d.job;
  const now = new Date();
  const status = job.status as JobStatus;
  const canCancel = (status === "REQUESTED" || status === "CONFIRMED") && cancelFee(job.totalCents, job.date, now).allowed;
  const day = new Intl.DateTimeFormat(`${lang}-BE`, { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(job.date);
  const msg = sp.msg === "free" ? t.cancelledFree : sp.msg === "late" && typeof sp.fee === "string" ? t.cancelledLate.replace("{fee}", formatPrice(Number(sp.fee) || 0, lang)) : undefined;
  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <p className="pill" data-testid="job-no">#{job.jobNo}</p>
      <h1 className="mt-3 text-5xl">{t.title}</h1>
      {sp.new && <p className="card mt-4 !bg-[#fffbe0]" data-testid="new-note">{t.newNote}</p>}
      <Flash sp={sp} errors={d.jerr} ok="" extra={msg} />
      <p className="mt-5 text-xl font-extrabold" data-testid="job-status" data-status={status}>{t.status[status]}</p>
      <dl className="card mt-4 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2">
        <dt className="text-muted">{t.when}</dt><dd className="font-bold" data-testid="job-day">{day}</dd>
        <dt className="text-muted"> </dt><dd className="text-sm">{t.arrival}</dd>
        {job.crew && <><dt className="text-muted">{t.crew}</dt><dd className="font-bold" data-testid="job-crew">{job.crew.name}</dd></>}
        <dt className="text-muted">{t.what}</dt><dd>{[d.svc[job.service as Service].name, `${job.area} m²`, ...job.extras.map((e) => d.svc.extra[e as Extra]), d.svc.freq[job.frequency as Frequency]].join(" · ")}</dd>
        <dt className="text-muted">{t.where}</dt><dd>{job.street}, {job.postcode} {job.city}</dd>
        <dt className="text-muted">{t.price}</dt><dd className="big-num !text-3xl" data-testid="job-price">{formatPrice(job.totalCents, lang)}</dd>
        {job.cancelFeeCents > 0 && <><dt className="text-muted">{t.fee}</dt><dd className="font-bold" data-testid="job-fee">{formatPrice(job.cancelFeeCents, lang)}</dd></>}
      </dl>
      {canCancel && (
        <form action={cancelAction.bind(null, lang, token)} className="mt-6">
          <button className="btn btn-ghost" data-testid="job-cancel">{t.cancel}</button>
        </form>
      )}
      <p className="mt-3 text-sm text-muted" data-testid="job-policy">{t.policy}</p>
    </div>
  );
}
