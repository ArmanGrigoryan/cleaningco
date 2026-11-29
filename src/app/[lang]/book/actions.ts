"use server";

import { redirect } from "next/navigation";
import { requestJob } from "@/lib/clean";
import { asLocale } from "@/lib/common";
import { AppError } from "@/lib/svc";

export type BookState = { error?: string } | null;

export async function bookAction(lang: string, _prev: BookState, fd: FormData): Promise<BookState> {
  const s = (k: string) => String(fd.get(k) ?? "").trim();
  const l = asLocale(lang);
  let token: string;
  try {
    // The form sends only the choices; hours and prices are computed on the server.
    token = (await requestJob({
      service: s("service"), area: s("area"), bathrooms: s("bathrooms"), extras: fd.getAll("extras").map(String), frequency: s("frequency"), date: s("date"),
      name: s("name"), email: s("email"), phone: s("phone"), street: s("street"), postcode: s("postcode"), city: s("city"), note: s("note"), locale: l, website: s("website"),
    })).token;
  } catch (e) {
    if (e instanceof AppError) return { error: e.code };
    throw e;
  }
  redirect(`/${l}/job/${token}?new=1`);
}
