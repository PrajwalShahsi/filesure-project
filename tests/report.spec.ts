import { expect, type Page, test } from "@playwright/test";

/** Exercise local file loading through the public input. */
async function openFile(page: Page, content: string) {
  await page.locator('input[type="file"]').setInputFiles({
    name: "sample.json",
    mimeType: "application/json",
    buffer: Buffer.from(content),
  });
}

/** Check for horizontal overflow at the document boundary. */
async function fits(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
}

test.beforeEach(async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Tarangini Packaging Private Limited");
  await page.evaluate(() => document.fonts.ready);
  await fits(page);
  expect(errors).toEqual([]);
});

test("one chart selection updates both amounts and the table preserves precision", async ({ page }) => {
  const bar = page.getByRole("button", { name: /FY 2019–20, Revenue/ });
  await bar.click();
  await expect(page.locator(".revenue strong")).toHaveText("₹1.98 crore");
  await expect(page.locator(".profit strong")).toHaveText("−₹22.6 lakh");
  await expect(page.locator(".revenue .chart-caption")).toContainText("₹1,98,30,000");
  await expect(page.locator(".profit .chart-caption")).toContainText("−₹22,60,000");
  await page.getByRole("button", { name: "Table", exact: true }).click();
  await expect(page.locator("tbody tr")).toHaveCount(9);
  await expect(page.locator("tbody tr").last()).toContainText("11,24,60,000");
  await expect(page.locator("tbody tr").nth(4)).toContainText("No accounts");
  await expect(page.locator("tbody tr").nth(7)).toContainText("8,91,000");
  await page.getByRole("button", { name: "Check units" }).click();
  const modal = page.getByRole("dialog");
  await expect(modal).toContainText("S1239");
  await expect(modal).toContainText("S1190");
  await expect(modal).toContainText("S1081");
  await page.keyboard.press("Escape");
  await expect(modal).toBeHidden();
  await expect(page.getByRole("button", { name: "Check units" })).toBeFocused();
  await fits(page);
});

test("the overview, missing accounts, flagged units and note counts are clear", async ({ page }) => {
  await expect(page.getByRole("button", { name: /Print report/ })).toHaveCount(0);
  await expect(page.locator(".intro p")).toContainText("₹45 lakh");
  await expect(page.locator(".notice")).toContainText("Two issues need verification. Accounts for FY 2020–21 are unavailable.");
  await expect(page.locator(".hatch")).toHaveCount(2);
  await page.getByRole("button", { name: /FY 2020–21, Revenue/ }).click();
  await expect(page.locator(".revenue strong")).toHaveText("—");
  await expect(page.locator(".profit .chart-caption")).toContainText("No accounts");
  await page.getByRole("button", { name: /FY 2023–24, Profit/ }).click();
  await expect(page.locator(".chart-caption .check")).toHaveCount(2);
  await expect(page.locator(".revenue strong")).toHaveText("₹0.0891 crore");
  await expect(page.locator(".revenue h3")).toContainText("₹8.91 lakh");
  await expect(page.locator(".profit h3")).toContainText("₹77,000");
  await expect(page.locator(".profit strong")).toHaveText("₹0.77 lakh");
  await expect(page.locator(".profit .chart-caption")).toContainText("Uncertain units");
  await fits(page);
  await page.getByRole("button", { name: "See how we handled them" }).click();
  await expect(page.getByRole("dialog")).toContainText("S1239");
});

test("the flagged amount, unit and warning fit at 320px", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 840 });
  await page.getByRole("button", { name: /FY 2023–24, Revenue/ }).click();
  await expect(page.locator(".revenue strong")).toContainText("0.0891 crore");
  for (const el of await page.locator(".chart-header strong, .chart-caption .check").all()) {
    const fitsLine = await el.evaluate((node) => {
      const parent = node.parentElement;
      if (!parent) return false;
      return (
        node.getBoundingClientRect().height < parseFloat(getComputedStyle(node).lineHeight) * 1.5 &&
        node.scrollWidth <= parent.clientWidth + 1
      );
    });
    expect(fitsLine).toBe(true);
  }
  await fits(page);
});

test("the timeline is visible on laptops and one tap away on phones", async ({ page, isMobile }) => {
  const heading = page.getByRole("heading", { name: "Year by year" });
  if (isMobile) await page.getByRole("link", { name: "Year by year" }).tap();
  await expect(heading).toBeInViewport();
  await expect(page.locator(".chapter[data-milestone]")).toHaveCount(7);
});

test("timeline, sorting, revisions, and out-of-order loans are auditable", async ({ page }) => {
  const chapters = page.locator(".chapter");
  await expect(chapters).toHaveCount(9);
  await expect(chapters.nth(4)).toContainText("Farah Khan");
  const revised = chapters.nth(5);
  await revised.locator("summary").click();
  await expect(revised.getByText(/S1166/)).toBeVisible();
  await expect(revised.getByText(/S1171/)).toBeVisible();
  await expect(revised.getByText(/Superseded/)).toBeVisible();
  await page.getByRole("button", { name: "Oldest first" }).click();
  await expect(chapters.first().locator("summary")).toContainText("2024–25");
  const loans = chapters.nth(5);
  await loans.locator("summary").click();
  await expect(loans.locator(".source-row").first()).toContainText("30 Jun 2019");
  await expect(loans.locator(".source-row").nth(1)).toContainText("20 Jan 2020");
  await fits(page);
});

test("source dialog, broken JSON, missing fields, empty input and restore", async ({ page }) => {
  await expect(
    page
      .locator(".site-head, .hero, footer")
      .filter({ hasText: /Company story|18 filings|Sample company|every figure are fictional/ }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Source data" }).click();
  await expect(page.getByRole("dialog")).toContainText("19 source rows · 18 unique, usable filings");
  await expect(page.getByRole("dialog")).toContainText("This company and every figure are made up.");
  const choose = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Open JSON file" }).click();
  await (await choose).setFiles({ name: "bad.json", mimeType: "application/json", buffer: Buffer.from("{") });
  await expect(page.getByRole("alert")).toContainText("valid JSON");
  await openFile(page, "{}");
  await expect(page.getByRole("alert")).toContainText("company name");
  await openFile(page, JSON.stringify({ company: "Test", filings: [] }));
  await expect(page.getByRole("alert")).toContainText("no filings");
  await openFile(page, JSON.stringify({ company: "Test", filings: [{}] }));
  await expect(page.getByRole("alert")).toContainText("validation");
  await page.getByRole("button", { name: "Restore sample" }).click();
  await expect(page.locator(".chapter")).toHaveCount(9);
});

test("long names and many years are bounded, paged and safe to display", async ({ page }) => {
  const filings = Array.from({ length: 45 }, (_, i) => ({
    form: "Accounts",
    id: `A${i}`,
    filed: "2026-10-05",
    financial_year: `${1980 + i}-${String(1981 + i).slice(-2)}`,
    unit: "rupees",
    revenue: 10_000,
    profit: i - 20,
  }));
  await openFile(page, JSON.stringify({ company: `<b>Example</b>${"K".repeat(450)}`, filings }));
  await expect(page.locator("h1")).toContainText("<b>Example</b>");
  await expect(page.locator(".chapter")).toHaveCount(12);
  await page.getByRole("button", { name: "Show more years" }).click();
  await expect(page.locator(".chapter")).toHaveCount(24);
  await page.getByRole("button", { name: "Earlier" }).click();
  await expect(page.locator(".pager")).toContainText("2007–08");
  await fits(page);
});

test("tiny screens keep the chart readable and exact amounts accessible", async ({ page }) => {
  for (const width of [320, 360, 390, 768, 910, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    await fits(page);
    const labels = await page.locator(".profit .axis-label").evaluateAll((nodes) =>
      nodes
        .map((n) => {
          const b = n.getBoundingClientRect();
          return { left: b.left, right: b.right, visible: getComputedStyle(n).visibility !== "hidden" };
        })
        .filter((b) => b.visible),
    );
    expect(
      labels.every((a, i) => i === 0 || a.left > labels[i - 1].right + 1),
      `Axis labels at ${width}`,
    ).toBe(true);
    if (width >= 375) {
      const revenueLabels = page.locator(".revenue .bar-value");
      expect(
        await revenueLabels.evaluateAll((nodes) =>
          nodes.every((n) => n.clientHeight > 5 && getComputedStyle(n).visibility !== "hidden"),
        ),
      ).toBe(true);
    }
  }
});

test("the smallest table keeps amounts on a single line", async ({ page }) => {
  await page.getByRole("button", { name: "Table", exact: true }).click();
  for (const width of [320, 360, 375, 390, 412]) {
    await page.setViewportSize({ width, height: 800 });
    const wraps = await page.locator("tbody td:nth-child(2), tbody td:nth-child(3)").evaluateAll((cells) =>
      cells.some((cell) => {
        const range = document.createRange();
        range.selectNodeContents(cell);
        return range.getClientRects().length > 1;
      }),
    );
    expect(wraps, `Rupee amounts at ${width}px`).toBe(false);
    await fits(page);
  }
});

test("an events-only input has no fabricated financial data", async ({ page }) => {
  await openFile(
    page,
    JSON.stringify({
      company: "Only events",
      filings: [{ id: "1", form: "Director left", filed: "2024-04-30", name: "N. Test" }, null],
    }),
  );
  await expect(page.getByText("There are no usable accounts in this file.")).toBeVisible();
  await expect(page.getByText("The board changed")).toBeVisible();
  await page.getByRole("button", { name: "See how we handled them" }).click();
  await expect(page.getByRole("dialog")).toContainText("Skipped 1 invalid row");
});

test("the illustration never blocks the landscape timeline link", async ({ page, isMobile }) => {
  for (const width of [620, 655, 660, 680, 681]) {
    await page.setViewportSize({ width, height: 390 });
    await page.evaluate(() => window.scrollTo(0, 0));
    const jump = page.getByRole("link", { name: "Year by year" });
    if (isMobile) await jump.tap();
    else await jump.click();
    await expect(page.locator("#years-title")).toBeInViewport();
    await fits(page);
  }
});

test("each table link leads with the relevant explanation, once", async ({ page }) => {
  await page.getByRole("button", { name: "Table", exact: true }).click();
  for (const [label, title] of [
    ["Revised", "Revised accounts for FY 2021–22"],
    ["No accounts", "Accounts unavailable"],
    ["Check units", "Check the units for FY 2023–24"],
  ]) {
    const trigger = page.getByRole("button", { name: label, exact: true });
    await trigger.click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.locator("h3").first()).toHaveText(title);
    const heading = dialog.getByRole("heading", { name: title, exact: true });
    await expect(heading).toHaveCount(1);
    await expect(heading).toBeInViewport();
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
  }
});

test("conflicting IDs explain the empty report and a lone revision explains its source", async ({ page }) => {
  const row = { id: "Z1", form: "Accounts", filed: "2024-10-01", financial_year: "2023-24", revenue: 10, profit: 1, unit: "lakhs" };
  await openFile(page, JSON.stringify({ company: "Test", filings: [row, { ...row, profit: 2 }] }));
  await expect(page.getByRole("alert")).toContainText("Conflicting filing IDs");
  await expect(page.getByRole("alert")).toContainText("Z1");
  await openFile(page, JSON.stringify({ company: "Test", filings: [{ ...row, note: "Revised" }] }));
  await expect(page.locator(".event")).toContainText("Only the revised accounts");
  await page.getByRole("button", { name: "Table", exact: true }).click();
  await page.getByRole("button", { name: "Revised" }).click();
  await expect(page.locator(".notes.selected")).toContainText("original accounts are missing");
});

test("five-digit amounts never run together, even with eleven years of data", async ({ page }) => {
  const filings = Array.from({ length: 11 }, (_, i) => ({
    form: "Accounts", id: String(i), filed: `${2015 + i}-10-01`, financial_year: `${2014 + i}-${15 + i}`,
    unit: "rupees", revenue: 99999, profit: 10101,
  }));
  await openFile(page, JSON.stringify({ company: "Eleven years", filings }));
  await expect(page.locator(".revenue strong")).toContainText("₹99,999");
  for (const width of [320, 360, 375, 390, 480, 600, 901, 1366]) {
    await page.setViewportSize({ width, height: 800 });
    const fitsLabels = await page.locator(".plot").evaluateAll((plots) => plots.every((plot) => {
      const boxes = Array.from(plot.querySelectorAll(".bar-value"))
        .filter((node) => getComputedStyle(node).visibility !== "hidden")
        .map((node) => node.getBoundingClientRect());
      return boxes.length >= 2 && boxes.every((box, i) => i === 0 || box.left > boxes[i - 1].right + 1);
    }));
    expect(fitsLabels, `Labels at ${width}px`).toBe(true);
    await fits(page);
  }
  await page.getByRole("button", { name: "Earlier" }).click();
  await expect(page.locator(".pager")).toContainText("2014–15 to 2015–16");
});
