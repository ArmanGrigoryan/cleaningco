import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { quote, isSaturday, type QuoteInput } from "../src/lib/rules";

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DIRECT_URL ?? process.env.DATABASE_URL }) });
const DAY = 86_400_000;

/** A weekday (Mon-Fri) `n` or more days from today, as a UTC-midnight date. */
function weekday(n: number): Date {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() + n);
  while ([0, 6].includes(d.getUTCDay())) d.setUTCDate(d.getUTCDate() + 1);
  return d;
}

async function main() {
  await db.activityLog.deleteMany();
  await db.message.deleteMany();
  await db.job.deleteMany();
  await db.crew.deleteMany();
  await db.user.deleteMany();

  const hash = await bcrypt.hash("demo1234", 10);
  await db.user.create({ data: { email: "owner@cleaningco.demo", name: "Demo Owner", passwordHash: hash, role: "OWNER" } });
  await db.user.create({ data: { email: "planner@cleaningco.demo", name: "Demo Planner", passwordHash: hash, role: "STAFF" } });
  const crews = [];
  for (const name of ["Crew Blue", "Crew Green", "Crew Orange"]) crews.push(await db.crew.create({ data: { name } }));

  const jobs: { token: string; name: string; email: string; street: string; postcode: string; city: string; input: QuoteInput; day: Date; status: "REQUESTED" | "CONFIRMED" | "DONE"; crew?: number }[] = [
    { token: "demo-job-requested", name: "Sara Peeters", email: "sara@example.com", street: "Korenmarkt 10", postcode: "9000", city: "Ghent", input: { service: "STANDARD", area: 90, bathrooms: 1, extras: ["OVEN"], frequency: "WEEKLY", saturday: false }, day: weekday(5), status: "REQUESTED" },
    { token: "demo-job-requested-2", name: "Tom Jacobs", email: "tom@example.com", street: "Veldstraat 22", postcode: "9000", city: "Ghent", input: { service: "DEEP", area: 120, bathrooms: 2, extras: ["WINDOWS"], frequency: "ONCE", saturday: false }, day: weekday(6), status: "REQUESTED" },
    { token: "demo-job-confirmed", name: "Els Maes", email: "els@example.com", street: "Coupure Links 5", postcode: "9000", city: "Ghent", input: { service: "OFFICE", area: 240, bathrooms: 2, extras: [], frequency: "BIWEEKLY", saturday: false }, day: weekday(4), status: "CONFIRMED", crew: 0 },
    { token: "demo-job-done", name: "Jan Willems", email: "jan@example.com", street: "Brugsesteenweg 80", postcode: "9030", city: "Mariakerke", input: { service: "MOVE_OUT", area: 85, bathrooms: 1, extras: ["FRIDGE"], frequency: "ONCE", saturday: false }, day: new Date(new Date().setUTCHours(0, 0, 0, 0) - 6 * DAY), status: "DONE", crew: 1 },
  ];
  for (const j of jobs) {
    const q = quote({ ...j.input, saturday: isSaturday(j.day) });
    await db.job.create({
      data: {
        token: j.token, name: j.name, email: j.email, phone: "+32 9 123 45 67", street: j.street, postcode: j.postcode, city: j.city,
        service: j.input.service, area: j.input.area, bathrooms: j.input.bathrooms, extras: j.input.extras, frequency: j.input.frequency, date: j.day,
        hours: q.hours, subtotalCents: q.subtotalCents, discountCents: q.discountCents, surchargeCents: q.surchargeCents, totalCents: q.totalCents,
        status: j.status, crewId: j.crew === undefined ? null : crews[j.crew].id,
      },
    });
  }
  console.log("Seeded.");
}

main().then(() => db.$disconnect()).catch(async (e) => { console.error(e); await db.$disconnect(); process.exit(1); });
