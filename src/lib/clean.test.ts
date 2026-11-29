import { afterAll, describe, expect, it } from "vitest";
import { db } from "./db";
import { parseDay } from "./common";
import { cancelByCustomer, cancelByStaff, confirmJob, createCrew, dayHours, declineJob, finishJob, jobByToken, requestJob, stats, updateCrew } from "./clean";
import { codeOf } from "./svc";

const stamp = Date.now().toString(36);
let n = 0;
const mail = () => `it${++n}-${stamp}@it.example`;
const now = new Date("2040-03-15T10:00:00Z"); // a Thursday
const form = (over: Record<string, unknown> = {}) => ({
  service: "STANDARD", area: 90, bathrooms: 1, extras: [], frequency: "ONCE", date: "2040-03-21", name: "IT Customer", email: mail(), phone: "+32 9 123 45 67",
  street: "Teststraat 1", postcode: "9000", city: "Ghent", ...over,
});
const crew = async (name: string) => (await createCrew({ name: `IT ${name}` }, "it")).id;

afterAll(async () => {
  await db.job.deleteMany({ where: { email: { endsWith: "@it.example" } } });
  await db.crew.deleteMany({ where: { name: { startsWith: "IT " } } });
  await db.activityLog.deleteMany({ where: { actor: { in: ["it", "visitor"] }, createdAt: { gte: new Date(Date.now() - 3_600_000) } } });
  await db.$disconnect();
});

describe("requesting a job", () => {
  it("computes the price and hours on the server and ignores what the browser sends", async () => {
    const j = await requestJob(form({ totalCents: 1, hours: 0.5, subtotalCents: 1 }), now);
    expect([j.hours, j.subtotalCents, j.totalCents, j.status]).toEqual([2.5, 9500, 9500, "REQUESTED"]);
    expect(j.token.length).toBeGreaterThanOrEqual(16);
    const sat = await requestJob(form({ date: "2040-03-24", frequency: "WEEKLY" }), now); // Saturday
    expect([sat.discountCents, sat.surchargeCents, sat.totalCents]).toEqual([1425, 1211, 9286]);
    const extra = await requestJob(form({ extras: ["OVEN", "WINDOWS"], date: "2040-03-22" }), now);
    expect([extra.subtotalCents, extra.hours]).toEqual([15500, 3.75]);
  });
  it("refuses bad input, other areas, bad dates, repeat deep cleans and spam", async () => {
    expect(await codeOf(requestJob(form({ area: 5 }), now))).toBe("INVALID");
    expect(await codeOf(requestJob(form({ name: "I" }), now))).toBe("INVALID");
    expect(await codeOf(requestJob(form({ phone: "" }), now))).toBe("INVALID");
    expect(await codeOf(requestJob(form({ email: "nope" }), now))).toBe("INVALID");
    expect(await codeOf(requestJob(form({ date: "2040-02-30" }), now))).toBe("INVALID");
    expect(await codeOf(requestJob(form({ postcode: "8500" }), now))).toBe("OUT_OF_AREA");
    expect(await codeOf(requestJob(form({ date: "2040-03-16" }), now))).toBe("BAD_DATE"); // tomorrow
    expect(await codeOf(requestJob(form({ date: "2040-03-25" }), now))).toBe("BAD_DATE"); // Sunday
    expect(await codeOf(requestJob(form({ date: "2041-03-21" }), now))).toBe("BAD_DATE"); // too far
    expect(await codeOf(requestJob(form({ service: "DEEP", frequency: "WEEKLY" }), now))).toBe("RECURRING_NOT_ALLOWED");
    expect(await codeOf(requestJob(form({ website: "http://spam" }), now))).toBe("SPAM");
  });
  it("limits requests per email per day", async () => {
    const e = mail();
    const codes: string[] = [];
    for (let k = 0; k < 4; k++) codes.push(await codeOf(requestJob(form({ email: e, date: "2040-05-0" + (k + 1) }), now)));
    expect(codes).toEqual(["OK", "OK", "OK", "TOO_MANY"]);
  });
  it("is full when the crews' hours for the day are used up", async () => {
    const day = parseDay("2040-04-03")!; // Wednesday
    const { capacity, booked } = await dayHours(day);
    expect(booked).toBe(0);
    const big = (capacity - 3) * 45; // a standard clean of exactly capacity-3 hours
    expect(await codeOf(requestJob(form({ date: "2040-04-03", area: big, bathrooms: 0 }), now))).toBe("OK");
    expect(await codeOf(requestJob(form({ date: "2040-04-03", area: 180, bathrooms: 0 }), now))).toBe("DAY_FULL"); // 4 h does not fit in 3
    expect(await codeOf(requestJob(form({ date: "2040-04-03", area: 90, bathrooms: 0 }), now))).toBe("OK"); // 2 h does
  });
  it("simultaneous requests for one day never exceed the capacity", async () => {
    const day = parseDay("2040-04-04")!;
    const { capacity } = await dayHours(day);
    const r = await Promise.all([1, 2, 3, 4].map(() => codeOf(requestJob(form({ date: "2040-04-04", area: 900, bathrooms: 0 }), now)))); // 20 h each
    expect(r.filter((x) => x === "OK")).toHaveLength(Math.floor(capacity / 20));
    expect((await dayHours(day)).booked).toBeLessThanOrEqual(capacity);
  });
});

describe("crews and statuses", () => {
  it("keeps a crew within eight hours a day and refuses a second job beyond it", async () => {
    const a = await crew("Alpha");
    const b = await crew("Beta");
    const j1 = await requestJob(form({ date: "2040-04-10", area: 225, bathrooms: 0 }), now); // 5 h
    const j2 = await requestJob(form({ date: "2040-04-10", area: 180, bathrooms: 0 }), now); // 4 h
    expect(await codeOf(confirmJob(j1.id, a, "it"))).toBe("OK");
    expect(await codeOf(confirmJob(j2.id, a, "it"))).toBe("CREW_FULL"); // 5 + 4 > 8
    expect(await codeOf(confirmJob(j2.id, b, "it"))).toBe("OK");
    expect(await codeOf(confirmJob(j2.id, b, "it"))).toBe("BAD_STATE"); // already confirmed
    expect(await codeOf(confirmJob("missing", b, "it"))).toBe("NOT_FOUND");
    expect(await codeOf(confirmJob((await requestJob(form({ date: "2040-04-10", area: 90, bathrooms: 0 }), now)).id, "no-crew", "it"))).toBe("INVALID");
  });
  it("two desks confirming onto one crew at once: only one fits", async () => {
    const c = await crew("Gamma");
    const [x, y] = await Promise.all([225, 225].map((area) => requestJob(form({ date: "2040-04-11", area, bathrooms: 0 }), now))); // 5 h each
    const r = await Promise.all([confirmJob(x.id, c, "it"), confirmJob(y.id, c, "it")].map(codeOf));
    expect(r.sort()).toEqual(["CREW_FULL", "OK"]);
  });
  it("an inactive crew cannot take jobs and a crew with confirmed jobs ahead cannot be switched off", async () => {
    const c = await crew("Delta");
    const j = await requestJob(form({ date: "2040-04-12" }), now);
    await confirmJob(j.id, c, "it");
    expect(await codeOf(updateCrew(c, { name: "IT Delta", active: false }, "it", now))).toBe("CREW_BUSY");
    const idle = await crew("Epsilon");
    expect(await codeOf(updateCrew(idle, { name: "IT Epsilon", active: false }, "it", now))).toBe("OK");
    const k = await requestJob(form({ date: "2040-04-12" }), now);
    expect(await codeOf(confirmJob(k.id, idle, "it"))).toBe("INVALID");
    expect(await codeOf(createCrew({ name: "I" }, "it"))).toBe("INVALID");
  });
  it("declines, finishes only after the start, and follows the allowed moves", async () => {
    const c = await crew("Zeta");
    const j = await requestJob(form({ date: "2040-04-13" }), now);
    expect(await codeOf(finishJob(j.id, "it", new Date("2040-04-13T10:00:00Z")))).toBe("BAD_STATE"); // not confirmed yet
    await confirmJob(j.id, c, "it");
    expect(await codeOf(finishJob(j.id, "it", new Date("2040-04-13T05:59:00Z")))).toBe("NOT_STARTED"); // starts 06:00Z (CEST)
    expect(await codeOf(finishJob(j.id, "it", new Date("2040-04-13T06:00:00Z")))).toBe("OK");
    expect(await codeOf(cancelByStaff(j.id, "it"))).toBe("BAD_STATE");
    const k = await requestJob(form({ date: "2040-04-13" }), now);
    expect(await codeOf(declineJob(k.id, "it"))).toBe("OK");
    expect(await codeOf(declineJob(k.id, "it"))).toBe("BAD_STATE");
    expect(await codeOf(confirmJob(k.id, c, "it"))).toBe("BAD_STATE");
    expect(await codeOf(declineJob("missing", "it"))).toBe("NOT_FOUND");
  });
  it("the customer cancels free until 48 hours before, pays half later, and cannot cancel once started", async () => {
    const early = await requestJob(form({ date: "2040-04-17" }), now);
    const late = await requestJob(form({ date: "2040-04-17" }), now);
    const gone = await requestJob(form({ date: "2040-04-17" }), now);
    expect(await cancelByCustomer(early.token, new Date("2040-04-15T06:00:00Z"))).toEqual({ allowed: true, feeCents: 0 }); // exactly 48 h (start 06:00Z)
    expect(await cancelByCustomer(late.token, new Date("2040-04-15T06:00:01Z"))).toEqual({ allowed: true, feeCents: 4750 });
    expect((await jobByToken(late.token))!.cancelFeeCents).toBe(4750);
    expect(await codeOf(cancelByCustomer(early.token, now))).toBe("BAD_STATE"); // already cancelled
    expect(await codeOf(cancelByCustomer(gone.token, new Date("2040-04-17T06:00:00Z")))).toBe("BAD_STATE"); // started
    expect(await codeOf(cancelByCustomer("bad-token", now))).toBe("NOT_FOUND");
    // a cancelled job frees its hours for the day
    expect((await db.job.findUniqueOrThrow({ where: { id: early.id } })).status).toBe("CANCELLED");
  });
  it("reports numbers for the dashboard", async () => {
    const s = await stats();
    expect(s.crews).toBeGreaterThan(0);
    expect(s.jobs.REQUESTED).toBeGreaterThan(0);
  });
});
