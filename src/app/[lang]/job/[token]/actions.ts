"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { cancelByCustomer } from "@/lib/clean";
import { AppError } from "@/lib/svc";

/** The customer cancels from the private link; the server decides whether a fee applies. */
export async function cancelAction(lang: string, token: string) {
  let fee = 0;
  try {
    fee = (await cancelByCustomer(token)).feeCents;
  } catch (e) {
    if (e instanceof AppError) redirect(`/${lang}/job/${token}?err=${e.code}`);
    throw e;
  }
  revalidatePath(`/${lang}/job/${token}`);
  redirect(`/${lang}/job/${token}?msg=${fee > 0 ? "late" : "free"}&fee=${fee}`);
}
