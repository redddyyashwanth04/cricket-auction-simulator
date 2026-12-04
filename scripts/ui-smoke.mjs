import { chromium } from "playwright-core";

const browser = await chromium.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--disable-gpu", "--no-first-run", "--no-default-browser-check"],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
page.on("console", (message) => {
  if (message.type() === "error") errors.push(message.text());
});

await page.goto("http://localhost:3000", { waitUntil: "networkidle" });
await page.getByRole("button", { name: /create auction room/i }).click();
await page.getByPlaceholder("Your name").fill("Visual Admin");
await page.getByPlaceholder("Team name").fill("Golden Strikers");
await page.getByRole("button", { name: /sunrisers hyderabad/i }).click();
await page.getByRole("button", { name: /open floor/i }).click();
await page.getByRole("button", { name: /2 shared managers/i }).click();
await page.getByRole("button", { name: /fill open teams with ai/i }).click();
await page.locator('input[type="range"]').nth(1).evaluate((element) => {
  element.value = "8";
  element.dispatchEvent(new Event("input", { bubbles: true }));
});
await page.screenshot({
  path: "C:\\Users\\yashw\\AppData\\Local\\Temp\\auction-pro-create.png",
  fullPage: true,
});
await page.getByRole("button", { name: /open auction room/i }).click();
await page.getByText("Managers, take your seats.").waitFor();
await page.getByRole("tab", { name: /invite & join/i }).click();
await page.screenshot({
  path: "C:\\Users\\yashw\\AppData\\Local\\Temp\\auction-pro-invite.png",
  fullPage: true,
});
await page.getByRole("tab", { name: /franchise tables/i }).click({ force: true });
await page.screenshot({
  path: "C:\\Users\\yashw\\AppData\\Local\\Temp\\auction-pro-lobby.png",
  fullPage: true,
});

await page.getByRole("button", { name: /start the auction/i }).click();
await page.getByText("ON THE AUCTION BLOCK").waitFor();
await page.waitForTimeout(500);
await page.locator(".pool-spotlight").waitFor();
await page.screenshot({
  path: "C:\\Users\\yashw\\AppData\\Local\\Temp\\auction-pro-pool-slot.png",
});
await page.getByRole("button", { name: /return to auction floor/i }).click();
await page.getByRole("button", { name: /^Pool/i }).click();
await page.getByText("Explore every player pool").waitFor();
await page.getByRole("button", { name: /^Batsman - 1\b/i }).click();
await page.locator(".pool-roster-player").first().waitFor();
await page.locator(".target-player-btn").first().click();
await page.screenshot({
  path: "C:\\Users\\yashw\\AppData\\Local\\Temp\\auction-pro-pool-explorer.png",
  fullPage: true,
});
await page.getByRole("button", { name: /^Auction floor/i }).click();
await page.screenshot({
  path: "C:\\Users\\yashw\\AppData\\Local\\Temp\\auction-pro-auction.png",
  fullPage: true,
});
await page.setViewportSize({ width: 390, height: 844 });
const auctionMobileWidth = await page.evaluate(() => ({
  scrollWidth: document.documentElement.scrollWidth,
  clientWidth: document.documentElement.clientWidth,
}));
await page.screenshot({
  path: "C:\\Users\\yashw\\AppData\\Local\\Temp\\auction-pro-auction-mobile.png",
});
await page.setViewportSize({ width: 1440, height: 1000 });

const bidButton = page.getByRole("button", { name: /bid ₹/i }).first();
await bidButton.click();
await page.waitForTimeout(500);
await page.screenshot({
  path: "C:\\Users\\yashw\\AppData\\Local\\Temp\\auction-pro-auction-bid.png",
  fullPage: true,
});
await page.locator(".sale-celebration").waitFor({ timeout: 15000 });
await page.waitForTimeout(450);
await page.screenshot({
  path: "C:\\Users\\yashw\\AppData\\Local\\Temp\\auction-pro-sold.png",
  animations: "allow",
});
await page.waitForTimeout(3600);
await page.getByRole("button", { name: /squads/i }).click();
await page.screenshot({
  path: "C:\\Users\\yashw\\AppData\\Local\\Temp\\auction-pro-squads.png",
  fullPage: true,
});
await page.getByRole("button", { name: /^Admin/i }).click();
page.once("dialog", (dialog) => dialog.accept());
await page
  .getByRole("button", { name: /force close room without results/i })
  .click();
await page.getByText("No results were declared.").waitFor();
await page.screenshot({
  path: "C:\\Users\\yashw\\AppData\\Local\\Temp\\auction-pro-cancelled.png",
  fullPage: true,
});

await page.setViewportSize({ width: 390, height: 844 });
await page.goto("http://localhost:3000", { waitUntil: "networkidle" });
const documentWidth = await page.evaluate(() => ({
  scrollWidth: document.documentElement.scrollWidth,
  clientWidth: document.documentElement.clientWidth,
}));
await page.screenshot({
  path: "C:\\Users\\yashw\\AppData\\Local\\Temp\\auction-pro-mobile2.png",
  fullPage: false,
});

console.log(
  JSON.stringify(
    {
      errors,
      mobile: documentWidth,
      auctionMobile: auctionMobileWidth,
      screenshots: [
        "auction-pro-create.png",
        "auction-pro-lobby.png",
        "auction-pro-invite.png",
        "auction-pro-pool-slot.png",
        "auction-pro-pool-explorer.png",
        "auction-pro-auction.png",
        "auction-pro-auction-bid.png",
        "auction-pro-sold.png",
        "auction-pro-squads.png",
        "auction-pro-cancelled.png",
        "auction-pro-mobile2.png",
      ],
    },
    null,
    2,
  ),
);

await browser.close();
