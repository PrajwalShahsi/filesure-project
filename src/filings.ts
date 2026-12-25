import { z } from "zod";

const text = z.string().trim().min(1);
const count = z.number().int().nonnegative();
const factors = { rupees: 1, lakhs: 100_000, crores: 10_000_000 };

/** Parse the two observed formats without relying on locale-specific date parsing. */
export function isoDate(value: string) {
  return value.replace(/^(\d{2})\/(\d{2})\/(\d{4})$/, "$3-$2-$1");
}

const fiscalYear = z
  .string()
  .regex(/^\d{4}-\d{2}$/)
  .refine((s) => Number(s.slice(0, 4)) >= 1000 && (Number(s.slice(0, 4)) + 1) % 100 === Number(s.slice(-2)));
const basic = z.object({
  id: text,
  filed: text.transform(isoDate).pipe(z.iso.date()),
  financial_year: fiscalYear.nullish(),
  note: z.string().optional(),
});
const filing = z
  .discriminatedUnion("form", [
    basic.extend({ form: z.literal("Incorporation"), directors: z.array(text), capital_inr: count }),
    basic.extend({ form: z.literal("Annual return"), financial_year: fiscalYear, shareholders: count }),
    basic.extend({ form: z.literal("Director joined"), name: text }),
    basic.extend({ form: z.literal("Director left"), name: text }),
    basic.extend({ form: z.literal("Share allotment"), shares: count, raised_inr: count }),
    basic.extend({ form: z.enum(["Loan registered", "Loan repaid"]), lender: text, amount_inr: count }),
    basic.extend({
      form: z.literal("Accounts"),
      financial_year: fiscalYear,
      unit: z.enum(["rupees", "lakhs", "crores"]),
      revenue: z.number(),
      profit: z.number(),
    }),
  ])
  .refine(
    (row) =>
      row.form !== "Accounts" ||
      [row.revenue, row.profit].every((n) => Number.isSafeInteger(Math.round(n * factors[row.unit] * 100))),
    "Amounts outside safe range",
  );

export type Filing = z.infer<typeof filing>;
export type Accounts = Extract<Filing, { form: "Accounts" }>;
export type Finding = { kind: "review" | "gap" | "handled"; title: string; detail: string };
export type Input = { company: string; note?: string; filings: unknown[] };

/** An explicit reporting period takes precedence over the date of submission. */
export function yearOf(row: Filing) {
  if (row.financial_year) return Number(row.financial_year.slice(0, 4));
  const [year, month] = row.filed.split("-").map(Number);
  return month < 4 ? year - 1 : year;
}

/** Convert to INR at paise precision. Round for presentation only after reconciliation. */
export function amounts(row: Accounts) {
  const inr = (n: number) => Math.round(n * factors[row.unit] * 100) / 100;
  return { revenue: inr(row.revenue), profit: inr(row.profit) };
}

/** Keep the raw input available for inspection even when individual rows are rejected. */
export function readFilings(value: unknown) {
  const parsed = z
    .object({ company: text, note: z.string().optional(), filings: z.array(z.unknown()) })
    .safeParse(value);
  if (!parsed.success) throw new Error("Expected a company name and a filings array in the JSON file.");
  const input: Input = parsed.data;
  const findings: Finding[] = [];
  const byId = new Map<string, Filing>();
  const conflicts = new Set<string>();
  const duplicates = new Set<string>();
  const invalid: string[] = [];
  const dates: string[] = [];
  input.filings.forEach((raw, index) => {
    const result = filing.safeParse(raw);
    if (!result.success) {
      const issue = result.error.issues[0];
      invalid.push(`row ${index + 1} (${String(issue.path[0] ?? "invalid record")})`);
      return;
    }
    const row = result.data;
    const original = (raw as { filed: string }).filed;
    if (original !== row.filed) dates.push(`${row.id} (${original} to ${row.filed})`);
    const prior = byId.get(row.id);
    if (!prior) byId.set(row.id, row);
    else if (JSON.stringify(prior) === JSON.stringify(row)) duplicates.add(row.id);
    else conflicts.add(row.id);
  });
  for (const id of conflicts) {
    byId.delete(id);
    duplicates.delete(id);
  }
  if (invalid.length)
    findings.push({
      kind: "review",
      title: `Skipped ${invalid.length} invalid ${invalid.length === 1 ? "row" : "rows"}`,
      detail: `Check ${invalid.slice(0, 5).join(", ")}${invalid.length > 5 ? " and more" : ""}. Only valid records appear in the story.`,
    });
  if (conflicts.size)
    findings.push({
      kind: "review",
      title: "Conflicting filing IDs",
      detail: `Records with the same ID disagree. We excluded all versions of ${[...conflicts].slice(0, 5).join(", ")}${conflicts.size > 5 ? ` and ${conflicts.size - 5} more IDs` : ""}.`,
    });
  if (dates.length)
    findings.push({
      kind: "handled",
      title: "Mixed date formats",
      detail: `Read dates as day/month/year or year-month-day. Standardised ${dates.slice(0, 3).join(", ")}${dates.length > 3 ? " and others" : ""} before matching IDs and sorting.`,
    });
  if (duplicates.size)
    findings.push({
      kind: "handled",
      title: "Duplicate filings counted once",
      detail: `After standardising the dates, the repeated records for ${[...duplicates].join(", ")} matched. Kept one copy of each.`,
    });
  const rows = [...byId.values()];
  if (rows.some((r, i) => i > 0 && r.filed < rows[i - 1].filed))
    findings.push({
      kind: "handled",
      title: "Records arrived out of order",
      detail:
        "Sorted events by filing date. Accounts and returns stay in the financial year they cover, even when filed later.",
    });
  rows.sort((a, b) => a.filed.localeCompare(b.filed) || a.id.localeCompare(b.id));
  return { input, rows, findings };
}
