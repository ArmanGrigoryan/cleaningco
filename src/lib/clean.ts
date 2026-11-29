// The cleaning company's service layer: job requests with a server-side quote, crew assignment under capacity locks, cancellation and crews.
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { db } from "@/lib/db";
import { dayString, isSpam, parseDay, todayIn, validEmail, validName, validPhone } from "@/lib/common";
import { AppError, inTx, lock, log, text } from "@/lib/svc";
import {
  CREW_DAY_HOURS, EXTRAS, FREQUENCIES, SERVICES, bookableDay, canFinish, cancelFee, checkMove, checkQuoteInput, fitsCrew, isSaturday, quote, servedPostcode,
  type Extra, type Frequency, type Service,
} from "@/lib/rules";

export const activeCrews = () => db.crew.findMany({ where: { active: true }, orderBy: { name: "asc" } });
export const jobByToken = (token: string) => db.job.findUnique({ where: { token }, include: { crew: true } });

const requestInput = z.object({
  service: z.string(), area: z.coerce.number(), bathrooms: z.coerce.number(), extras: z.array(z.string()).default([]), frequency: z.string(), date: z.string(),
  name: z.string().trim(), email: z.string().trim(), phone: z.string().trim(), street: text(3, 80), postcode: z.string().trim(), city: text(2, 60),
  note: z.string().trim().max(300).optional(), locale: z.enum(["en", "nl", "fr"]).default("en"), website: z.string().optional(),
});

/** Hours booked on a day (requested and confirmed jobs) against what the active crews can do: the day is full when one more job would not fit. */
export async function dayHours(day: Date, tx = db) {
  const [jobs, crews] = await Promise.all([
    tx.job.findMany({ where: { date: day, status: { in: ["REQUESTED", "CONFIRMED"] } }, select: { hours: true } }),
    tx.crew.count({ where: { active: true } }),
  ]);
  return { booked: jobs.reduce((s, j) => s + j.hours, 0), capacity: crews * CREW_DAY_HOURS };
}

/** The price and the hours are computed here from the form's choices; any price the browser might send is ignored. */
export async function requestJob(raw: unknown, now = new Date()) {
  const p = requestInput.safeParse(raw);
  if (!p.success) throw new AppError("INVALID");
  const i = p.data;
  if (isSpam(i.website)) throw new AppError("SPAM");
  if (!validName(i.name) || !validEmail(i.email) || !i.phone || !validPhone(i.phone)) throw new AppError("INVALID");
  const day = parseDay(i.date);
  if (!day) throw new AppError("INVALID");
  const input = { service: i.service as Service, area: i.area, bathrooms: i.bathrooms, extras: i.extras as Extra[], frequency: i.frequency as Frequency, saturday: isSaturday(day) };
  const bad = checkQuoteInput(input);
  if (bad) throw new AppError(bad);
  if (!servedPostcode(i.postcode)) throw new AppError("OUT_OF_AREA");
  if (!bookableDay(day, todayIn(now))) throw new AppError("BAD_DATE");
  const q = quote(input);
  const email = i.email.toLowerCase();
  if ((await db.job.count({ where: { email, createdAt: { gte: new Date(now.getTime() - 86_400_000) } } })) >= 3) throw new AppError("TOO_MANY");
  return inTx(async (tx) => {
    await lock(tx, `day:${dayString(day)}`); // simultaneous requests for a day are counted one by one
    const load = await dayHours(day, tx as typeof db);
    if (load.booked + q.hours > load.capacity) throw new AppError("DAY_FULL");
    const job = await tx.job.create({
      data: {
        token: randomBytes(12).toString("base64url"), name: i.name, email, phone: i.phone, street: i.street, postcode: i.postcode, city: i.city,
        service: input.service, area: input.area, bathrooms: input.bathrooms, extras: input.extras, frequency: input.frequency, date: day, note: i.note || null,
        hours: q.hours, subtotalCents: q.subtotalCents, discountCents: q.discountCents, surchargeCents: q.surchargeCents, totalCents: q.totalCents, locale: i.locale, createdAt: now,
      },
    });
    await log(tx, "visitor", "job.requested", "Job", job.id, `#${job.jobNo}`);
    return job;
  });
}

/** Staff confirm a job on a crew. Runs under a lock per crew and day, so two desks cannot overfill the crew's eight hours. */
export async function confirmJob(id: string, crewId: string, actor: string) {
  const first = await db.job.findUnique({ where: { id } });
  if (!first) throw new AppError("NOT_FOUND");
  return inTx(async (tx) => {
    await lock(tx, `crew:${crewId}:${dayString(first.date)}`);
    const crew = await tx.crew.findFirst({ where: { id: crewId, active: true } });
    if (!crew) throw new AppError("INVALID");
    const job = await tx.job.findUnique({ where: { id } });
    if (!job || !checkMove(job.status, "CONFIRMED")) throw new AppError("BAD_STATE");
    const used = (await tx.job.findMany({ where: { crewId, date: job.date, status: "CONFIRMED" }, select: { hours: true } })).reduce((s, j) => s + j.hours, 0);
    if (!fitsCrew(used, job.hours)) throw new AppError("CREW_FULL");
    const r = await tx.job.updateMany({ where: { id, status: "REQUESTED" }, data: { status: "CONFIRMED", crewId } });
    if (r.count === 0) throw new AppError("BAD_STATE");
    await log(tx, actor, "job.confirmed", "Job", id, crew.name);
  });
}

export async function declineJob(id: string, actor: string) {
  const r = await db.job.updateMany({ where: { id, status: "REQUESTED" }, data: { status: "DECLINED" } });
  if (r.count === 0) throw new AppError((await db.job.findUnique({ where: { id } })) ? "BAD_STATE" : "NOT_FOUND");
  await log(db, actor, "job.declined", "Job", id);
}

export async function finishJob(id: string, actor: string, now = new Date()) {
  const j = await db.job.findUnique({ where: { id } });
  if (!j) throw new AppError("NOT_FOUND");
  if (!checkMove(j.status, "DONE")) throw new AppError("BAD_STATE");
  if (!canFinish(j.date, now)) throw new AppError("NOT_STARTED");
  const r = await db.job.updateMany({ where: { id, status: "CONFIRMED" }, data: { status: "DONE" } });
  if (r.count === 0) throw new AppError("BAD_STATE");
  await log(db, actor, "job.done", "Job", id);
}

/** Staff cancel without a fee (the company's own reason). */
export async function cancelByStaff(id: string, actor: string) {
  const j = await db.job.findUnique({ where: { id } });
  if (!j) throw new AppError("NOT_FOUND");
  if (!checkMove(j.status, "CANCELLED")) throw new AppError("BAD_STATE");
  const r = await db.job.updateMany({ where: { id, status: j.status }, data: { status: "CANCELLED", cancelFeeCents: 0 } });
  if (r.count === 0) throw new AppError("BAD_STATE");
  await log(db, actor, "job.cancelled.staff", "Job", id);
}

/** The customer cancels from the private link: free until 48 hours before the start, half the price later, closed once started. */
export async function cancelByCustomer(token: string, now = new Date()) {
  const j = await db.job.findUnique({ where: { token } });
  if (!j) throw new AppError("NOT_FOUND");
  if (!checkMove(j.status, "CANCELLED")) throw new AppError("BAD_STATE");
  const f = cancelFee(j.totalCents, j.date, now);
  if (!f.allowed) throw new AppError("BAD_STATE");
  const r = await db.job.updateMany({ where: { id: j.id, status: j.status }, data: { status: "CANCELLED", cancelFeeCents: f.feeCents } });
  if (r.count === 0) throw new AppError("BAD_STATE");
  await log(db, j.email, f.feeCents ? "job.cancelled.late" : "job.cancelled", "Job", j.id);
  return f;
}

const crewInput = z.object({ name: text(2, 40), active: z.boolean().default(true) });
export async function createCrew(raw: unknown, actor: string) {
  const p = crewInput.safeParse(raw);
  if (!p.success) throw new AppError("INVALID");
  const c = await db.crew.create({ data: p.data });
  await log(db, actor, "crew.created", "Crew", c.id);
  return c;
}
/** A crew with confirmed jobs ahead cannot be switched off. */
export async function updateCrew(id: string, raw: unknown, actor: string, now = new Date()) {
  const p = crewInput.safeParse(raw);
  if (!p.success) throw new AppError("INVALID");
  if (!(await db.crew.findUnique({ where: { id } }))) throw new AppError("NOT_FOUND");
  if (!p.data.active && (await db.job.count({ where: { crewId: id, status: "CONFIRMED", date: { gte: todayIn(now) } } })) > 0) throw new AppError("CREW_BUSY");
  await db.crew.update({ where: { id }, data: p.data });
  await log(db, actor, "crew.updated", "Crew", id);
}

export async function stats(now = new Date()) {
  const today = todayIn(now);
  const [byStatus, todayJobs, crews] = await Promise.all([
    db.job.groupBy({ by: ["status"], _count: true }),
    db.job.count({ where: { date: today, status: "CONFIRMED" } }),
    db.crew.count({ where: { active: true } }),
  ]);
  return { jobs: Object.fromEntries(byStatus.map((s) => [s.status, s._count])) as Record<string, number>, today: todayJobs, crews };
}

export { EXTRAS, FREQUENCIES, SERVICES };
