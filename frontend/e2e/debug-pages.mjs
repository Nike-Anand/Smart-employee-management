import puppeteer from "puppeteer-core";
const exe = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const b = await puppeteer.launch({ executablePath: exe, headless: true, args: ["--no-sandbox"] });
const p = await b.newPage();
await p.goto("http://localhost:5173/login", { waitUntil: "domcontentloaded" });
await p.waitForSelector('input[autocomplete="username"]');
await p.type('input[autocomplete="username"]', "ADMIN001");
await p.type('input[autocomplete="current-password"]', "Admin@123");
await Promise.all([p.click('button[type="submit"]'), p.waitForFunction(() => !location.pathname.startsWith("/login"))]);
for (const route of ["/admin/groups", "/admin/tasks"]) {
  await p.goto("http://localhost:5173" + route, { waitUntil: "domcontentloaded" });
  await new Promise((r) => setTimeout(r, 2500));
  const text = await p.evaluate(() => document.body.innerText);
  const hit = text.match(/.{0,120}(something went wrong|cannot read prop|is not defined|unexpected token|application error).{0,160}/i);
  console.log(route, "=>", hit ? hit[0].replace(/\s+/g, " ") : "no match", "| length", text.length);
}
await b.close();
