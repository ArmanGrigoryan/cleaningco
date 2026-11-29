import type { Role } from "@/lib/session";

/** The one project-specific file of the shell: brand, public navigation and the admin menu per role. */
export const brand = { name: "Fresh Start", initial: "F", tagline: "Cleaning · Ghent" };

export const publicNav: { path: string; key: string }[] = [
  { path: "/services", key: "services" },
  { path: "/book", key: "book" },
  { path: "/contact", key: "contact" },
];

export function adminItems(role: Role): [string, string][] {
  const base: [string, string][] = [["", "dashboard"], ["/jobs", "jobs"], ["/messages", "messages"]];
  if (role === "OWNER") return [...base, ["/crews", "crews"], ["/activity", "activity"]];
  return base;
}
