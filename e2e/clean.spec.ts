import { expect, test, type Browser, type Page } from "@playwright/test";
import { cleanup } from "./db";

const stamp = String(Date.now()).slice(-6);
const email = `customer-${stamp}@e2e.example`;
let jobUrl = "";

test.describe.configure({ mode: "serial" });
test.afterAll(async () => {
  await cleanup();
});

const login = async (page: Page, who: string) => {
  await page.goto("/en/login");
  await page.getByLabel("Email").fill(`${who}@cleaningco.demo`);
  await page.getByLabel("Password").fill("demo1234");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/en\/admin$/);
};
const newPage = async (browser: Browser) => (await browser.newContext()).newPage();

/** The first date with the given weekday (0 = Sunday ... 6 = Saturday) at least `min` days ahead. */
const nextWeekday = (weekday: number, min: number) => {
  const d = new Date(Date.now() + min * 86_400_000);
  while (d.getUTCDay() !== weekday) d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
};

test("public site: languages, SEO files, structured data and 404s", async ({ page, request }) => {
  await page.goto("/nl");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Ken je prijs voor je boekt");
  await page.goto("/fr");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Connaissez votre prix avant de réserver");
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toContain("Disallow: /*/job/");
  const sitemap = await (await request.get("/sitemap.xml")).text();
  expect(sitemap).toContain("/en/book");
  expect(sitemap).not.toContain("/job/");
  expect((await request.get("/en/job/not-a-real-token")).status()).toBe(404);
  await page.goto("/en");
  expect(await page.locator('script[type="application/ld+json"]').first().textContent()).toContain("HouseCleaningService");
  await page.goto("/en/services");
  await expect(page.getByTestId("service")).toHaveCount(4);
  await expect(page.getByTestId("extra")).toHaveCount(4);
});

test("the quote updates live: hours, extras, repeat discount, Saturday surcharge; deep cleans cannot repeat; unserved postcodes are flagged", async ({ page }) => {
  await page.goto("/en/book");
  await expect(page.getByTestId("q-hours")).toHaveText("2.5 hours of work");
  await expect(page.getByTestId("q-total")).toHaveText("€95.00");
  await page.getByTestId("extra-OVEN").check();
  await expect(page.getByTestId("q-total")).toHaveText("€120.00");
  await expect(page.getByTestId("q-hours")).toHaveText("3 hours of work");
  await page.getByTestId("extra-OVEN").uncheck();
  await page.getByTestId("frequency-select").selectOption("WEEKLY");
  await expect(page.getByTestId("q-discount")).toHaveText("−€14.25");
  await expect(page.getByTestId("q-total")).toHaveText("€80.75");
  await page.getByTestId("date").fill(nextWeekday(6, 10)); // a Saturday
  await expect(page.getByTestId("q-surcharge")).toHaveText("+€12.11");
  await expect(page.getByTestId("q-total")).toHaveText("€92.86");
  await page.getByTestId("date").fill(nextWeekday(3, 10)); // a Wednesday: no surcharge
  await expect(page.getByTestId("q-surcharge")).toHaveCount(0);
  await page.getByTestId("service-select").selectOption("DEEP");
  await expect(page.getByTestId("frequency-select")).toBeDisabled();
  await expect(page.getByTestId("q-discount")).toHaveCount(0);
  await expect(page.getByTestId("q-hours")).toHaveText("4 hours of work");
  await page.getByTestId("area").fill("5");
  await expect(page.getByTestId("q-invalid")).toBeVisible();
  await page.getByTestId("area").fill("90");
  await page.getByTestId("postcode").fill("8500");
  await expect(page.getByTestId("postcode-note")).toContainText("do not clean");
  await expect(page.getByTestId("book-submit")).toBeDisabled();
  await page.getByTestId("postcode").fill("9000");
  await expect(page.getByTestId("book-submit")).toBeEnabled();
});

test("booking: the saved job matches the shown price; the crew confirms; the customer sees it and cancels free", async ({ page, browser }) => {
  await page.goto("/en/book");
  await page.getByTestId("area").fill("120");
  await page.getByTestId("bathrooms").fill("2");
  await page.getByTestId("extra-WINDOWS").check();
  await page.getByTestId("date").fill(nextWeekday(3, 14));
  const shown = (await page.getByTestId("q-total").innerText()).trim();
  await page.getByLabel("Street and number").fill("Teststraat 12");
  await page.getByTestId("postcode").fill("9000");
  await page.getByLabel("City").fill("Ghent");
  await page.getByLabel("Full name").fill(`E2E Customer ${stamp}`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Phone").fill("+32 9 123 45 67");
  await page.getByTestId("book-submit").click();
  await expect(page).toHaveURL(/\/job\/[\w-]+\?new=1/);
  jobUrl = page.url().split("?")[0];
  await expect(page.getByTestId("new-note")).toBeVisible();
  await expect(page.getByTestId("job-status")).toHaveAttribute("data-status", "REQUESTED");
  // 120 m2 / 45 = 2.67 + 1 = 3.67 -> 4 h x 38 = 152 + windows 35 = 187
  await expect(page.getByTestId("job-price")).toHaveText("€187");
  expect(shown.replace(".00", "")).toBe("€187");
  // a bot is refused
  await page.goto("/en/book");
  await page.getByLabel("Street and number").fill("Teststraat 1");
  await page.getByTestId("postcode").fill("9000");
  await page.getByLabel("City").fill("Ghent");
  await page.getByLabel("Full name").fill("E2E Bot");
  await page.getByLabel("Email").fill(`bot-${stamp}@e2e.example`);
  await page.getByLabel("Phone").fill("+32 9 123 45 67");
  await page.getByTestId("date").fill(nextWeekday(3, 14));
  await page.evaluate(() => ((document.getElementById("website") as HTMLInputElement).value = "http://spam.example"));
  await page.getByTestId("book-submit").click();
  await expect(page.getByTestId("book-error")).toContainText("spam");
  // staff confirm on a crew
  const staff = await newPage(browser);
  await login(staff, "planner");
  await staff.goto("/en/admin/jobs");
  const row = staff.getByTestId("job-row").filter({ hasText: `E2E Customer ${stamp}` });
  await expect(row).toHaveAttribute("data-status", "REQUESTED");
  await row.getByLabel("Assign crew").selectOption({ label: "Crew Green (0/8 h)" });
  await row.getByTestId("confirm").click();
  await expect(staff.getByTestId("job-row").filter({ hasText: `E2E Customer ${stamp}` })).toHaveAttribute("data-status", "CONFIRMED");
  await page.goto(jobUrl);
  await expect(page.getByTestId("job-status")).toHaveAttribute("data-status", "CONFIRMED");
  await expect(page.getByTestId("job-crew")).toHaveText("Crew Green");
  await expect(page.getByTestId("job-policy")).toContainText("Free cancellation until 48 hours");
  // the planner screen now shows the crew's hours for that day
  await staff.goto("/en/admin/jobs");
  // free cancellation (more than 48 h ahead): nothing is due
  await page.getByTestId("job-cancel").click();
  await expect(page.getByTestId("flash-ok")).toContainText("Nothing is due");
  await expect(page.getByTestId("job-status")).toHaveAttribute("data-status", "CANCELLED");
  await expect(page.getByTestId("job-fee")).toHaveCount(0);
  await expect(page.getByTestId("job-cancel")).toHaveCount(0);
});

test("staff decline a request, and finishing waits for the day to start", async ({ page, browser }) => {
  // a second request to decline, and one far ahead that cannot be finished yet
  const customer = await newPage(browser);
  for (const [name, day] of [["Decline", nextWeekday(4, 15)], ["Finish", nextWeekday(2, 16)]]) {
    await customer.goto("/en/book");
    await customer.getByLabel("Street and number").fill("Teststraat 3");
    await customer.getByTestId("postcode").fill("9030");
    await customer.getByLabel("City").fill("Ghent");
    await customer.getByLabel("Full name").fill(`E2E ${name} ${stamp}`);
    await customer.getByLabel("Email").fill(`${name.toLowerCase()}-${stamp}@e2e.example`);
    await customer.getByLabel("Phone").fill("+32 9 123 45 67");
    await customer.getByTestId("date").fill(day);
    await customer.getByTestId("book-submit").click();
    await expect(customer).toHaveURL(/\/job\//);
  }
  await login(page, "planner");
  await page.goto("/en/admin/jobs");
  await page.getByTestId("job-row").filter({ hasText: `E2E Decline ${stamp}` }).getByTestId("decline").click();
  await expect(page.getByTestId("job-row").filter({ hasText: `E2E Decline ${stamp}` })).toHaveAttribute("data-status", "DECLINED");
  const fin = page.getByTestId("job-row").filter({ hasText: `E2E Finish ${stamp}` });
  await fin.getByLabel("Assign crew").selectOption({ label: "Crew Blue (0/8 h)" });
  await fin.getByTestId("confirm").click();
  await expect(page.getByTestId("job-row").filter({ hasText: `E2E Finish ${stamp}` })).toHaveAttribute("data-status", "CONFIRMED");
  await page.getByTestId("job-row").filter({ hasText: `E2E Finish ${stamp}` }).getByTestId("finish").click();
  await expect(page.getByTestId("flash-error")).toContainText("not started");
});

test("the owner adds a crew; staff cannot; a message reaches the inbox", async ({ page, browser }) => {
  const desk = await newPage(browser);
  await login(desk, "planner");
  await desk.goto("/en/admin/crews");
  await expect(desk).toHaveURL(/forbidden=1/);

  await login(page, "owner");
  await page.goto("/en/admin/crews");
  await page.locator("#newcr-name").fill(`E2E Crew ${stamp}`);
  await page.getByTestId("newcr-submit").click();
  await expect(page.locator(`[data-testid=crew-row][data-name="E2E Crew ${stamp}"]`)).toHaveCount(1);
  await page.goto("/en/admin/jobs");
  expect(await page.getByLabel("Assign crew").first().locator("option", { hasText: `E2E Crew ${stamp}` }).count()).toBe(1);
  await page.goto("/en/admin/crews");
  const row = page.locator(`[data-testid=crew-row][data-name="E2E Crew ${stamp}"]`);
  await row.getByLabel("Working").uncheck();
  await row.getByTestId("crew-save").click();
  await expect(page.getByTestId("flash-ok")).toBeVisible();

  const visitor = await newPage(browser);
  await visitor.goto("/en/contact");
  await visitor.getByLabel("Your name").fill(`E2E Asker ${stamp}`);
  await visitor.getByLabel("Email").fill(`asker-${stamp}@e2e.example`);
  await visitor.getByLabel("Topic").fill("Keys");
  await visitor.getByLabel("Your message").fill("Can we leave the key with the neighbour?");
  await visitor.getByTestId("contact-submit").click();
  await expect(visitor).toHaveURL(/\/contact\/thanks/);
  await page.goto("/en/admin/messages");
  const msg = page.getByTestId("message-row").filter({ hasText: `E2E Asker ${stamp}` });
  await expect(msg).toHaveAttribute("data-handled", "0");
  await msg.getByTestId("toggle-message").click();
  await expect(page.getByTestId("message-row").filter({ hasText: `E2E Asker ${stamp}` })).toHaveAttribute("data-handled", "1");
});
