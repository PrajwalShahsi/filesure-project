import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { buildStory } from "../src/story.ts";
import { chapters, overview } from "../src/narrative.ts";
import { fy, money } from "../src/format.ts";
import type { Input } from "../src/filings.ts";

const input: Input = JSON.parse(readFileSync(new URL("../public/filings.json", import.meta.url), "utf8"));
const story = buildStory(input);
const account = {
  id: "A",
  form: "Accounts",
  filed: "2024-10-31",
  unit: "lakhs",
  financial_year: "2023-24",
  revenue: 1,
  profit: 0,
};

/** Isolate fixtures from the main dataset. */
function sample(...filings: unknown[]) {
  return buildStory({ company: "Example", filings });
}

test("all nine years match a hand calculation in rupees", () => {
  assert.equal(story.input.filings.length, 19);
  assert.equal(story.rows.length, 18);
  assert.deepEqual(
    story.years.map((y) => [y.start, y.figures?.revenue, y.figures?.profit]),
    [
      [2016, 1840000, -310000],
      [2017, 9640000, 410000],
      [2018, 21470000, 1820000],
      [2019, 19830000, -2260000],
      [2020, undefined, undefined],
      [2021, 41290000, 2980000],
      [2022, 63800000, 5400000],
      [2023, 891000, 77000],
      [2024, 112460000, 10230000],
    ],
  );
});

test("the narrative avoids growth rates across missing or suspect data", () => {
  const history = chapters(story.years);
  assert.match(history[6].title, /54.52%/);
  for (const i of [4, 5, 7, 8]) assert.doesNotMatch(history[i].title, /%/);
  assert.match(history[1].detail, /₹3.1 lakh loss/);
  assert.match(overview(history), /₹1.02 crore profit/);
});

test("the story follows the recorded investment, setback and recovery", () => {
  const history = chapters(story.years);
  assert.deepEqual(
    history.map((c) => c.milestone),
    ["start", "profit", "funding", "loss", "board", "recovery", undefined, undefined, "record"],
  );
  const summary = overview(history);
  assert.match(overview(history, input.company), /^Tarangini Packaging started in 2016/);
  assert.match(history[3].title, /₹18.2 lakh profit turned into a ₹22.6 lakh loss/);
  assert.match(history[3].detail, /Revenue fell 7.64%/);
  for (const fact of [
    "₹1 lakh in capital",
    "second year",
    "₹45 lakh",
    "₹22.6 lakh loss in FY 2019–20",
    "back in profit by FY 2021–22",
    "Revenue grew from ₹18.4 lakh in its first year to ₹11.25 crore",
    "₹11.25 crore",
  ])
    assert.ok(summary.includes(fact), fact);
  assert.match(history[8].title, /crossed ₹1 crore/);
});

test("the story adapts to other data without assuming a founding year or recovery", () => {
  const other = sample({ ...account, financial_year: "2022-23", profit: -4 }, { ...account, id: "B", profit: 10 });
  const summary = overview(chapters(other.years));
  assert.match(summary, /₹10 lakh profit/);
  assert.doesNotMatch(summary, /second year|₹45 lakh|back in profit|Tarangini/);
  assert.match(overview(chapters(sample(account).years)), /break-even/);
});

test("data notes explain the dates, revision and both types of gap", () => {
  const notes = story.findings.map((f) => f.detail).join("\\n");
  for (const clue of [
    "29/10/2019",
    "2019-10-29",
    "S1129",
    "S1166",
    "S1171",
    "S1190",
    "S1102",
    "S1239",
    "No accounts in this file for FY 2020–21",
    "No return in this file for FY 2018–19",
  ]) {
    assert.ok(notes.includes(clue), clue);
  }
});

test("reversing input cannot change the story", () => {
  assert.deepEqual(buildStory({ ...input, filings: input.filings.toReversed() }).years, story.years);
});

test("dates are standardised before deduplication and director changes are retained together", () => {
  assert.deepEqual(
    story.rows.filter((r) => r.id === "S1081").map((r) => r.filed),
    ["2019-10-29"],
  );
  assert.deepEqual(
    story.years[4].rows.map((r) => r.id),
    ["S1130", "S1131"],
  );
  assert.equal(story.years[5].account?.id, "S1171");
  assert.equal(story.years[5].rows.length, 2);
});

test("loan and unit anomalies are flagged without changing dates or figures", () => {
  assert.deepEqual(
    story.years.filter((y) => y.flagged).map((y) => y.start),
    [2023],
  );
  assert.deepEqual(
    story.years.filter((y) => y.loanConflict).map((y) => y.start),
    [2019],
  );
  assert.deepEqual(
    story.years[3].rows.map((row) => row.id),
    ["S1190", "S1102", "S1129"],
  );
  assert.equal(story.findings.filter((f) => f.kind === "review").length, 2);
  assert.equal(story.findings.filter((f) => f.kind === "gap").length, 2);
});

test("empty and structurally invalid files do not invent data", () => {
  for (const input of ["", null, [], {}, { company: "", filings: [] }, { company: "X", filings: 1 }]) {
    assert.throws(() => buildStory(input), /company name/);
  }
  assert.deepEqual(sample().years, []);
});

test("invalid rows are reported without dropping sound records or a real zero", () => {
  const result = sample(
    null,
    { ...account, unit: "millions" },
    { ...account, filed: "31/02/2024" },
    { ...account, revenue: "123" },
    { ...account, profit: Infinity },
    { ...account, financial_year: "2023-25" },
    { ...account, form: "Unknown" },
    account,
  );
  assert.equal(result.rows.length, 1);
  assert.equal(result.years[0].figures?.profit, 0);
  assert.match(result.findings[0].title, /7 invalid/);
});

test("conflicting IDs and competing accounts are never combined", () => {
  assert.equal(sample(account, { ...account, revenue: 2 }).rows.length, 0);
  assert.equal(sample(account, { ...account, id: "B" }).years[0].ambiguous, true);
  assert.equal(sample(account, { ...account, id: "C", note: "Revised" }).years[0].figures, undefined);
});

test("preserves full gaps and observes the April boundary", () => {
  const event = { id: "a", form: "Director joined", name: "Test", filed: "2022-03-31" };
  const { years } = sample(event, { ...event, id: "b", filed: "2024-04-01" });
  assert.deepEqual(
    years.map((y) => y.start),
    [2021, 2022, 2023, 2024],
  );
  assert.equal(years[1].rows.length, 0);
});

test("formats Indian amounts, exact values, losses and year rollovers", () => {
  assert.equal(money(112460000), "₹11.25 Cr");
  assert.equal(money(112460000, true), "₹11,24,60,000");
  assert.equal(money(-310000), "−₹3.1 L");
  assert.equal(fy(1999), "1999–00");
});

test("a long list can be parsed without truncation", () => {
  const { rows } = sample(
    ...Array.from({ length: 10000 }, (_, i) => ({
      id: String(i),
      form: "Director joined",
      filed: "2020-06-01",
      name: "A".repeat(600),
    })),
  );
  assert.equal(rows.length, 10000);
});

test("a lone revision stays usable without implying that we saw the original", () => {
  const { years } = sample({ ...account, note: " Revised " });
  assert.equal(years[0].figures?.revenue, 100000);
  assert.match(years[0].accountNote?.detail ?? "", /original accounts are missing/);
  assert.match(chapters(years)[0].detail, /Only the revised accounts/);
  assert.doesNotMatch(chapters(years)[0].detail, /replaces/);
});

test("the last year can be flagged without fabricating the missing next year", () => {
  const truncated = sample(...input.filings.slice(0, -1));
  const last = truncated.years.at(-1);
  assert.equal(last?.flagged, true);
  assert.equal(last?.figures?.revenue, 891000);
  assert.match(last?.accountNote?.detail ?? "", /FY 2021–22.*FY 2022–23/);
  const summary = overview(chapters(truncated.years));
  assert.match(summary, /FY 2023–24 need checking/);
  assert.doesNotMatch(summary, /₹8.91 lakh|₹77,000|2024–25/);
});

test("an endpoint requires two consecutive comparable years and a non-zero amount", () => {
  const b = { ...account, id: "B", financial_year: "2024-25", revenue: 150 };
  const c = { ...account, id: "C", financial_year: "2025-26", revenue: 180 };
  assert.equal(sample(c, account, b).years[0].flagged, true);
  for (const rows of [
    [account, b],
    [account, b, { ...c, financial_year: "2026-27" }],
    [account, b, { ...c, revenue: 9000 }],
    [{ ...account, revenue: 0 }, b, c],
  ]) assert.ok(!sample(...rows).years[0].flagged);
});
