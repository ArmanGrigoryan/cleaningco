"use server";

import { STAFF, on, run, str } from "@/lib/admin-run";
import { cancelByStaff, confirmJob, createCrew, declineJob, finishJob, updateCrew } from "@/lib/clean";

export async function confirmAction(lang: string, id: string, fd: FormData) {
  await run(lang, "/jobs", STAFF, (a) => confirmJob(id, str(fd, "crewId"), a));
}
export async function declineAction(lang: string, id: string) {
  await run(lang, "/jobs", STAFF, (a) => declineJob(id, a));
}
export async function finishAction(lang: string, id: string) {
  await run(lang, "/jobs", STAFF, (a) => finishJob(id, a));
}
export async function cancelAction(lang: string, id: string) {
  await run(lang, "/jobs", STAFF, (a) => cancelByStaff(id, a));
}

export async function createCrewAction(lang: string, fd: FormData) {
  await run(lang, "/crews", ["OWNER"], (a) => createCrew({ name: str(fd, "name"), active: true }, a));
}
export async function updateCrewAction(lang: string, id: string, fd: FormData) {
  await run(lang, "/crews", ["OWNER"], (a) => updateCrew(id, { name: str(fd, "name"), active: on(fd, "active") }, a));
}
