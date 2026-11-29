import "dotenv/config";
import pg from "pg";

const client = () => new pg.Client({ connectionString: process.env.DIRECT_URL ?? process.env.DATABASE_URL });

/** Removes what an e2e run created. */
export async function cleanup() {
  const c = client();
  await c.connect();
  try {
    await c.query(`delete from "Job" where email like '%@e2e.example'`);
    await c.query(`delete from "Crew" where name like 'E2E%'`);
    await c.query(`delete from "Message" where name like 'E2E%'`);
  } finally {
    await c.end();
  }
}
