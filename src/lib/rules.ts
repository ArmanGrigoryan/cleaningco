// Pure cleaning-company rules (no database): the quote, which dates can be booked, the service area, crew day capacity and cancellation fees.
import { addDays, brusselsToUtc, dayString, weekdayOf } from "./common";

export const SERVICES = ["STANDARD", "DEEP", "MOVE_OUT", "OFFICE"] as const;
export type Service = (typeof SERVICES)[number];
export const FREQUENCIES = ["ONCE", "WEEKLY", "BIWEEKLY", "MONTHLY"] as const;
export type Frequency = (typeof FREQUENCIES)[number];
export const EXTRAS = ["OVEN", "FRIDGE", "WINDOWS", "BALCONY"] as const;
export type Extra = (typeof EXTRAS)[number];

export const HOURLY_CENTS = 3800;                 // price of one cleaning hour, VAT included
export const M2_PER_HOUR: Record<Service, number> = { STANDARD: 45, DEEP: 28, MOVE_OUT: 24, OFFICE: 60 };
export const BATHROOM_HOURS = 0.5;
export const MIN_HOURS = 2;
export const EXTRA_INFO: Record<Extra, { cents: number; hours: number }> = { OVEN: { cents: 2500, hours: 0.5 }, FRIDGE: { cents: 1500, hours: 0.25 }, WINDOWS: { cents: 3500, hours: 0.75 }, BALCONY: { cents: 2000, hours: 0.5 } };
export const FREQ_DISCOUNT: Record<Frequency, number> = { ONCE: 0, WEEKLY: 15, BIWEEKLY: 10, MONTHLY: 5 };
export const SATURDAY_PERCENT = 15;
export const VAT_PERCENT = 21;
export const CREW_DAY_HOURS = 8;
export const MIN_DAYS_AHEAD = 2;
export const MAX_DAYS_AHEAD = 120;
export const FREE_CANCEL_HOURS = 48;
export const LATE_FEE_PERCENT = 50;

export type QuoteInput = { service: Service; area: number; bathrooms: number; extras: Extra[]; frequency: Frequency; saturday: boolean };
export type Quote = { baseHours: number; hours: number; subtotalCents: number; discountCents: number; surchargeCents: number; totalCents: number; vatCents: number };

const halfHourUp = (h: number) => Math.ceil(h * 2) / 2;

/** Only the everyday services can repeat; a deep clean or a move-out clean is a single visit. */
export const canRepeat = (s: Service) => s === "STANDARD" || s === "OFFICE";

/** Returns an error code, or null when the input is a valid quote request. */
export function checkQuoteInput(i: QuoteInput): "INVALID" | "RECURRING_NOT_ALLOWED" | null {
  if (!SERVICES.includes(i.service) || !FREQUENCIES.includes(i.frequency)) return "INVALID";
  if (!Number.isInteger(i.area) || i.area < 10 || i.area > 2000) return "INVALID";
  if (!Number.isInteger(i.bathrooms) || i.bathrooms < 0 || i.bathrooms > 10) return "INVALID";
  if (new Set(i.extras).size !== i.extras.length || i.extras.some((e) => !EXTRAS.includes(e))) return "INVALID";
  if (i.frequency !== "ONCE" && !canRepeat(i.service)) return "RECURRING_NOT_ALLOWED";
  return null;
}

/**
 * Price per visit. Labour = base hours (area ÷ speed + bathrooms, at least 2 h, rounded up to the half hour) × the hourly price;
 * extras have fixed prices and add time. A repeat discount applies to the subtotal; the Saturday surcharge to the discounted amount.
 * All prices include 21% VAT (the VAT part is shown for information).
 */
export function quote(i: QuoteInput): Quote {
  const baseHours = halfHourUp(Math.max(MIN_HOURS, i.area / M2_PER_HOUR[i.service] + i.bathrooms * BATHROOM_HOURS));
  const extraHours = i.extras.reduce((s, e) => s + EXTRA_INFO[e].hours, 0);
  const extraCents = i.extras.reduce((s, e) => s + EXTRA_INFO[e].cents, 0);
  const subtotalCents = Math.round(baseHours * HOURLY_CENTS) + extraCents;
  const discountCents = Math.round((subtotalCents * FREQ_DISCOUNT[i.frequency]) / 100);
  const surchargeCents = i.saturday ? Math.round(((subtotalCents - discountCents) * SATURDAY_PERCENT) / 100) : 0;
  const totalCents = subtotalCents - discountCents + surchargeCents;
  return { baseHours, hours: baseHours + extraHours, subtotalCents, discountCents, surchargeCents, totalCents, vatCents: Math.round((totalCents * VAT_PERCENT) / (100 + VAT_PERCENT)) };
}

export const isSaturday = (day: Date) => weekdayOf(day) === 6;

/** Cleaning runs Monday to Saturday, from 2 days ahead to 120 days ahead. */
export function bookableDay(day: Date, today: Date): boolean {
  if (weekdayOf(day) === 7) return false;
  return day.getTime() >= addDays(today, MIN_DAYS_AHEAD).getTime() && day.getTime() <= addDays(today, MAX_DAYS_AHEAD).getTime();
}

export const validPostcode = (s: string) => /^[1-9][0-9]{3}$/.test(s);
/** The service area: Ghent (9000-9052) plus De Pinte, Sint-Martens-Latem and Destelbergen-side neighbours. */
export function servedPostcode(s: string): boolean {
  if (!validPostcode(s)) return false;
  const n = Number(s);
  return (n >= 9000 && n <= 9052) || n === 9820 || n === 9830 || n === 9840;
}

/** Does a job of `jobHours` fit a crew that already has `usedHours` booked on that day? */
export const fitsCrew = (usedHours: number, jobHours: number) => usedHours + jobHours <= CREW_DAY_HOURS;

/** Crews start at 08:00 Brussels time. */
export const jobStart = (day: Date) => brusselsToUtc(`${dayString(day)}T08:00`)!;
export const canFinish = (day: Date, now: Date) => now.getTime() >= jobStart(day).getTime();

/** Free until 48 hours before the start; later the customer pays half of the job price. */
export function cancelFee(totalCents: number, day: Date, now: Date): { allowed: boolean; feeCents: number } {
  const hours = (jobStart(day).getTime() - now.getTime()) / 3_600_000;
  if (hours <= 0) return { allowed: false, feeCents: 0 };
  return { allowed: true, feeCents: hours >= FREE_CANCEL_HOURS ? 0 : Math.round((totalCents * LATE_FEE_PERCENT) / 100) };
}

export type JobStatus = "REQUESTED" | "CONFIRMED" | "DONE" | "DECLINED" | "CANCELLED";
export const JOB_STATUSES: JobStatus[] = ["REQUESTED", "CONFIRMED", "DONE", "DECLINED", "CANCELLED"];
const NEXT: Record<JobStatus, JobStatus[]> = { REQUESTED: ["CONFIRMED", "DECLINED", "CANCELLED"], CONFIRMED: ["DONE", "CANCELLED"], DONE: [], DECLINED: [], CANCELLED: [] };
export const checkMove = (from: JobStatus, to: JobStatus) => NEXT[from].includes(to);
export const nextStatuses = (from: JobStatus) => NEXT[from];
