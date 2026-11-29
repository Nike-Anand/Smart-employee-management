// Browser smoke test: signs in as each role through the real login form and opens every route in that portal.
// Requires the app running (frontend on :5173, backend on :8000) and Chrome or Edge installed.
// Usage: node e2e/smoke.mjs   (set CHROME_PATH to override the browser location)
import puppeteer from "puppeteer-core";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const BASE = process.env.APP_URL || "http://localhost:5173";
const CHROME = process.env.CHROME_PATH || [
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
].find((candidate) => fs.existsSync(candidate));

const ROLES = {
  admin: { id: "ADMIN001", pw: "Admin@123", routes: ["/admin/dashboard", "/admin/employees", "/admin/groups", "/admin/departments", "/admin/attendance", "/admin/leave", "/admin/payroll", "/admin/tasks", "/admin/holidays", "/admin/leave-admin", "/admin/settings", "/admin/profile", "/admin/chat", "/admin/recruitment", "/admin/reports", "/admin/audit", "/admin/permissions"] },
  hr: { id: "HR0001", pw: "Hr@001", routes: ["/hr/dashboard", "/hr/employees", "/hr/attendance", "/hr/leave-requests", "/hr/payroll", "/hr/departments", "/hr/holidays", "/hr/announcements", "/hr/recruitment", "/hr/reports", "/hr/tasks", "/hr/time-tracking", "/hr/settings", "/hr/chat", "/hr/profile"] },
  manager: { id: "EMPMGR001", pw: "Mgr@001", routes: ["/manager/dashboard", "/manager/leaves", "/manager/leave", "/manager/attendance", "/manager/employees", "/manager/chat", "/manager/tasks", "/manager/profile"] },
  employee: { id: "EMP0001", pw: "Emp@001", routes: ["/employee/dashboard", "/employee/leave", "/employee/attendance", "/employee/tasks", "/employee/salary-slip", "/employee/chat", "/employee/profile"] },
};

const ERROR_TEXT = /something went wrong|cannot read prop|is not defined|unexpected token|application error/i;
const onlyRole = process.env.ROLE;
const results = [];

async function signIn(page, role) {
  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForSelector('input[autocomplete="username"]', { timeout: 30000 });
  await page.type('input[autocomplete="username"]', role.id);
  await page.type('input[autocomplete="current-password"]', role.pw);
  await Promise.all([
    page.click('button[type="submit"]'),
    page.waitForFunction(() => !location.pathname.startsWith("/login"), { timeout: 30000 }),
  ]);
}

async function run() {
  if (!CHROME) throw new Error("No Chrome or Edge found. Set CHROME_PATH.");
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--no-sandbox", "--disable-gpu"] });
  try {
    for (const [name, role] of Object.entries(ROLES)) {
      if (onlyRole && onlyRole !== name) continue;
      const context = await browser.createBrowserContext();
      const page = await context.newPage();
      page.setDefaultTimeout(30000);
      await page.setViewport({ width: 1440, height: 900 });
      const consoleErrors = [];
      const pageErrors = [];
      page.on("pageerror", (err) => pageErrors.push(err.message));
      page.on("console", (msg) => { if (msg.type() === "error") consoleErrors.push(msg.text()); });
      try {
        await signIn(page, role);
      } catch (err) {
        results.push({ role: name, route: "(sign-in)", ok: false, problem: err.message.split("\n")[0] });
        await context.close();
        continue;
      }
      for (const route of role.routes) {
        consoleErrors.length = 0;
        pageErrors.length = 0;
        await page.goto(`${BASE}${route}`, { waitUntil: "domcontentloaded", timeout: 60000 }).catch(() => {});
        await new Promise((resolve) => setTimeout(resolve, 2500));
        const text = await page.evaluate(() => document.body.innerText || "");
        const problems = [];
        if (pageErrors.length) problems.push(`page error: ${pageErrors[0]}`);
        if (ERROR_TEXT.test(text)) problems.push("error text on page");
        if (text.trim().length < 40) problems.push("blank page");
        const relevantConsole = consoleErrors.filter((msg) => !/Failed to load resource|status of 40[13]/i.test(msg));
        if (relevantConsole.length) problems.push(`console: ${relevantConsole[0].slice(0, 120)}`);
        const shot = path.join(here, "screenshots", `${name}-${route.replace(/\//g, "_").replace(/^_/, "")}.png`);
        await page.screenshot({ path: shot });
        results.push({ role: name, route, ok: problems.length === 0, problem: problems.join("; ") });
      }
      await context.close();
    }
  } finally {
    await browser.close();
  }
  const failed = results.filter((r) => !r.ok);
  for (const r of results) console.log(`${r.ok ? "PASS" : "FAIL"}  ${r.role.padEnd(9)} ${r.route.padEnd(24)} ${r.problem || ""}`);
  console.log(`\n${results.length - failed.length}/${results.length} routes clean`);
  process.exitCode = failed.length ? 1 : 0;
}

run().catch((err) => { console.error(err); process.exitCode = 1; });
