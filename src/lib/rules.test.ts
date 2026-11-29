import { describe, expect, it } from "vitest";
import { parseDay } from "./common";
import { bookableDay, canFinish, cancelFee, checkMove, checkQuoteInput, fitsCrew, jobStart, quote, servedPostcode, validPostcode, type QuoteInput } from "./rules";

const d = (s: string) => parseDay(s)!;
const base: QuoteInput = { service: "STANDARD", area: 90, bathrooms: 1, extras: [], frequency: "ONCE", saturday: false };

describe("quote", () => {
  it("prices a standard clean from the area and bathrooms, rounded up to the half hour", () => {
    // 90 m2 / 45 = 2 h + 0.5 h bathroom = 2.5 h -> 2.5 x 38 = 95
    expect(quote(base)).toMatchObject({ baseHours: 2.5, hours: 2.5, subtotalCents: 9500, discountCents: 0, surchargeCents: 0, totalCents: 9500 });
    // 100 m2 / 45 = 2.22 + 0.5 = 2.72 -> 3 h
    expect(quote({ ...base, area: 100 }).baseHours).toBe(3);
  });
  it("never charges less than two hours", () => {
    expect(quote({ ...base, area: 20, bathrooms: 0 })).toMatchObject({ baseHours: 2, totalCents: 7600 });
  });
  it("cleans slower for deep and move-out cleans", () => {
    expect(quote({ ...base, service: "DEEP" }).baseHours).toBe(4); // 90/28 = 3.21 + 0.5 = 3.71 -> 4
    expect(quote({ ...base, service: "MOVE_OUT" }).baseHours).toBe(4.5); // 90/24 = 3.75 + 0.5 = 4.25 -> 4.5
    expect(quote({ ...base, service: "OFFICE", area: 300, bathrooms: 2 }).baseHours).toBe(6); // 300/60 = 5 + 1
  });
  it("adds extras at a fixed price and adds their time, but only the labour is hourly", () => {
    const q = quote({ ...base, extras: ["OVEN", "WINDOWS"] });
    expect(q.subtotalCents).toBe(9500 + 2500 + 3500);
    expect(q.hours).toBe(2.5 + 0.5 + 0.75);
    expect(q.baseHours).toBe(2.5);
  });
  it("gives a repeat discount on the subtotal and the Saturday surcharge on the discounted amount", () => {
    expect(quote({ ...base, frequency: "WEEKLY" })).toMatchObject({ subtotalCents: 9500, discountCents: 1425, totalCents: 8075 });
    expect(quote({ ...base, frequency: "BIWEEKLY" }).discountCents).toBe(950);
    expect(quote({ ...base, frequency: "MONTHLY" }).discountCents).toBe(475);
    const sat = quote({ ...base, frequency: "WEEKLY", saturday: true });
    expect(sat.surchargeCents).toBe(Math.round(8075 * 0.15)); // 1211
    expect(sat.totalCents).toBe(8075 + 1211);
    expect(quote({ ...base, saturday: true }).totalCents).toBe(9500 + 1425);
  });
  it("shows the VAT part of the price", () => {
    expect(quote(base).vatCents).toBe(Math.round((9500 * 21) / 121)); // 1649
  });
  it("accepts only sensible requests", () => {
    expect(checkQuoteInput(base)).toBeNull();
    expect(checkQuoteInput({ ...base, area: 9 })).toBe("INVALID");
    expect(checkQuoteInput({ ...base, area: 2001 })).toBe("INVALID");
    expect(checkQuoteInput({ ...base, area: 50.5 })).toBe("INVALID");
    expect(checkQuoteInput({ ...base, bathrooms: -1 })).toBe("INVALID");
    expect(checkQuoteInput({ ...base, bathrooms: 11 })).toBe("INVALID");
    expect(checkQuoteInput({ ...base, extras: ["OVEN", "OVEN"] })).toBe("INVALID");
    expect(checkQuoteInput({ ...base, extras: ["PIANO" as never] })).toBe("INVALID");
    expect(checkQuoteInput({ ...base, service: "MAGIC" as never })).toBe("INVALID");
    expect(checkQuoteInput({ ...base, service: "DEEP", frequency: "WEEKLY" })).toBe("RECURRING_NOT_ALLOWED");
    expect(checkQuoteInput({ ...base, service: "MOVE_OUT", frequency: "MONTHLY" })).toBe("RECURRING_NOT_ALLOWED");
    expect(checkQuoteInput({ ...base, service: "OFFICE", frequency: "WEEKLY" })).toBeNull();
  });
});

describe("dates, area and crews", () => {
  const today = d("2040-03-19"); // a Monday
  it("books Monday to Saturday, two days ahead up to 120 days", () => {
    expect(bookableDay(d("2040-03-20"), today)).toBe(false); // tomorrow: too soon
    expect(bookableDay(d("2040-03-21"), today)).toBe(true); // Wednesday
    expect(bookableDay(d("2040-03-24"), today)).toBe(true); // Saturday
    expect(bookableDay(d("2040-03-25"), today)).toBe(false); // Sunday
    expect(bookableDay(d("2040-07-17"), today)).toBe(true); // exactly 120 days (a Wednesday)
    expect(bookableDay(d("2040-07-18"), today)).toBe(false);
  });
  it("serves Ghent and a few neighbours only", () => {
    for (const ok of ["9000", "9030", "9052", "9820", "9830", "9840"]) expect(servedPostcode(ok)).toBe(true);
    for (const no of ["9053", "8500", "1000", "0900", "90000", "abcd", ""]) expect(servedPostcode(no)).toBe(false);
    expect(validPostcode("1000")).toBe(true);
    expect(validPostcode("0123")).toBe(false);
  });
  it("lets a crew take jobs up to eight hours a day", () => {
    expect(fitsCrew(0, 8)).toBe(true);
    expect(fitsCrew(5, 3)).toBe(true);
    expect(fitsCrew(5, 3.25)).toBe(false);
    expect(fitsCrew(8, 0.5)).toBe(false);
  });
  it("starts at 08:00 Brussels time, also after the clock change", () => {
    expect(jobStart(d("2040-03-19")).toISOString()).toBe("2040-03-19T07:00:00.000Z"); // CET
    expect(jobStart(d("2040-03-26")).toISOString()).toBe("2040-03-26T06:00:00.000Z"); // CEST
    expect(canFinish(d("2040-03-19"), new Date("2040-03-19T06:59:59Z"))).toBe(false);
    expect(canFinish(d("2040-03-19"), new Date("2040-03-19T07:00:00Z"))).toBe(true);
  });
  it("is free to cancel 48 hours ahead, costs half later, and is closed once started", () => {
    const day = d("2040-03-21"); // starts 2040-03-21T07:00Z
    expect(cancelFee(10000, day, new Date("2040-03-19T07:00:00Z"))).toEqual({ allowed: true, feeCents: 0 }); // exactly 48 h
    expect(cancelFee(10000, day, new Date("2040-03-19T07:00:01Z"))).toEqual({ allowed: true, feeCents: 5000 });
    expect(cancelFee(9999, day, new Date("2040-03-21T06:00:00Z"))).toEqual({ allowed: true, feeCents: 5000 }); // rounded
    expect(cancelFee(10000, day, new Date("2040-03-21T07:00:00Z"))).toEqual({ allowed: false, feeCents: 0 });
  });
  it("allows the documented job moves", () => {
    expect(checkMove("REQUESTED", "CONFIRMED")).toBe(true);
    expect(checkMove("REQUESTED", "DONE")).toBe(false);
    expect(checkMove("CONFIRMED", "DONE")).toBe(true);
    expect(checkMove("CONFIRMED", "DECLINED")).toBe(false);
    expect(checkMove("DONE", "CANCELLED")).toBe(false);
    expect(checkMove("CANCELLED", "CONFIRMED")).toBe(false);
  });
});
