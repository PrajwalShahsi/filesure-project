import { type Accounts, type Filing, type Finding, amounts, readFilings, yearOf } from "./filings.ts";
import { filed, fy, money, proseMoney } from "./format.ts";

export type Year = {
  start: number;
  rows: Filing[];
  account?: Accounts;
  accountNote?: Finding;
  revision?: "replacement" | "only";
  figures?: ReturnType<typeof amounts>;
  flagged?: boolean;
  loanConflict?: boolean;
  ambiguous?: boolean;
};

/** Keep each table link attached to the explanation that produced its status. */
function accountNote(year: Year, findings: Finding[], finding: Finding) {
  year.accountNote = finding;
  findings.push(finding);
}

/** Prefer only an explicitly marked, unambiguous latest revision. Never add versions together. */
function selectAccounts(year: Year, findings: Finding[]) {
  const accounts = year.rows.filter((row): row is Accounts => row.form === "Accounts");
  const last = accounts.at(-1);
  if (!last) return;
  const revised = last.note?.trim().toLowerCase() === "revised";
  if (revised && accounts.length === 1) {
    year.revision = "only";
    accountNote(year, findings, {
      kind: "handled",
      title: `Revised accounts for FY ${fy(year.start)}`,
      detail: `${last.id} is marked as revised. The original accounts are missing from this file, so we used the revised figures and cannot compare the two versions.`,
    });
  } else if (accounts.length > 1) {
    const superseded = accounts.slice(0, -1);
    if (!revised || superseded.some((r) => r.filed === last.filed)) {
      year.ambiguous = true;
      accountNote(year, findings, {
        kind: "review",
        title: `FY ${fy(year.start)} has conflicting accounts`,
        detail: `No clear latest revision among ${accounts.map((r) => r.id).join(", ")}. Figures withheld.`,
      });
      return;
    }
    const old = superseded.at(-1) as Accounts;
    const before = amounts(old);
    const after = amounts(last);
    year.revision = "replacement";
    accountNote(year, findings, {
      kind: "handled",
      title: `Revised accounts for FY ${fy(year.start)}`,
      detail: `Used ${last.id} (${filed(last.filed)}) in place of ${old.id} (${filed(old.filed)}). Revenue changed from ${money(before.revenue, true)} to ${money(after.revenue, true)} and profit from ${money(before.profit, true)} to ${money(after.profit, true)}.`,
    });
  }
  year.account = last;
  year.figures = amounts(last);
}

/** Compare endpoints only against two consecutive years of a similar scale. */
function checkScale(years: Year[], findings: Finding[]) {
  const results = years.filter((year) => year.figures);
  if (results.length < 3) return;
  for (const [i, year] of results.entries()) {
    const first = i === 0;
    const last = i === results.length - 1;
    const start = first ? 0 : last ? i - 2 : i - 1;
    const window = results.slice(start, start + 3);
    if (window[2].start - window[0].start !== 2 || !year.account || !year.figures) continue;
    const [a, b] = window.filter((other) => other !== year);
    const left = a.figures?.revenue;
    const right = b.figures?.revenue;
    if (!left || !right || left < 0 || right < 0) continue;
    const min = Math.min(left, right);
    const max = Math.max(left, right);
    const value = year.figures.revenue;
    if (value <= 0 || (value * 10 >= min && value <= max * 10)) continue;
    if ((first || last) && max > min * 10) continue;
    year.flagged = true;
    accountNote(year, findings, {
      kind: "review",
      title: `Check the units for FY ${fy(year.start)}`,
      detail: `${year.account.id} reports revenue of ${proseMoney(value)} and profit of ${proseMoney(year.figures.profit)}. Revenue was ${proseMoney(left)} in FY ${fy(a.start)} and ${proseMoney(right)} in FY ${fy(b.start)}. The unit (${year.account.unit}) may be wrong. We kept both amounts as filed and skipped growth comparisons involving this year.`,
    });
  }
}

/** A matching lender and amount suggest a connection but cannot establish a loan balance. */
function checkLoans(rows: Filing[], years: Map<number, Year>, findings: Finding[]) {
  const repayments = new Map<string, Filing>();
  const earlier = new Set<string>();
  for (const row of rows) {
    if (row.form !== "Loan registered" && row.form !== "Loan repaid") continue;
    const key = JSON.stringify([row.lender.toLowerCase(), row.amount_inr]);
    if (row.form === "Loan repaid") {
      if (!earlier.has(key) && !repayments.has(key)) repayments.set(key, row);
      continue;
    }
    earlier.add(key);
    const payment = repayments.get(key);
    if (!payment) continue;
    repayments.delete(key);
    if (payment.filed === row.filed) continue;
    for (const item of [payment, row]) {
      const year = years.get(yearOf(item));
      if (year) year.loanConflict = true;
    }
    findings.push({
      kind: "review",
      title: "Repayment appears before registration",
      detail: `${payment.id} records repayment on ${filed(payment.filed)}. ${row.id} registers the same amount (${money(row.amount_inr)}) with ${row.lender} on ${filed(row.filed)}. There is no loan ID to confirm a match. Both dates are retained and the balance is unknown.`,
    });
  }
}

/** List gaps only inside the observed range. Absence in this file is not a compliance finding. */
function coverage(years: Year[], findings: Finding[]) {
  const missing = years.filter((y) => !y.account && !y.ambiguous);
  const returns = years.filter((y) => !y.rows.some((r) => r.form === "Annual return"));
  const periods = (list: Year[]) => list.map((y) => fy(y.start)).join(", ");
  if (missing.length) {
    const gap: Finding = {
      kind: "gap",
      title: "Accounts unavailable",
      detail: `No accounts in this file for FY ${periods(missing)}. Gaps are left blank. No zero or estimate is substituted.`,
    };
    findings.push(gap);
    for (const year of missing) year.accountNote = gap;
  }
  if (returns.length)
    findings.push({
      kind: "gap",
      title: "Annual returns unavailable",
      detail: `No return in this file for FY ${periods(returns)}. Shareholder counts appear only where reported. This does not establish a missed deadline.`,
    });
  const units = new Set(years.flatMap((y) => (y.account ? [y.account.unit] : [])));
  if (units.size > 1)
    findings.push({
      kind: "handled",
      title: "Amounts reported in different units",
      detail:
        "Converted each filing to rupees before comparing. One lakh is ₹1,00,000 and one crore is ₹1,00,00,000. Losses keep their negative sign.",
    });
}

/** Build one continuous financial-year timeline from validated records. */
export function buildStory(value: unknown) {
  const { input, rows, findings } = readFilings(value);
  const grouped = new Map<number, Year>();
  let first = Infinity;
  let last = -Infinity;
  for (const row of rows) {
    const start = yearOf(row);
    first = Math.min(first, start);
    last = Math.max(last, start);
    if (!grouped.has(start)) grouped.set(start, { start, rows: [] });
    grouped.get(start)?.rows.push(row);
  }
  const years: Year[] = [];
  for (let start = first; start <= last; start++) {
    const year = grouped.get(start) ?? { start, rows: [] };
    selectAccounts(year, findings);
    years.push(year);
  }
  const later = years.flatMap((y) =>
    y.account && Number(y.account.filed.slice(0, 4)) > y.start + 1 ? [y.account] : [],
  );
  if (later.length)
    findings.push({
      kind: "handled",
      title: "Accounts filed in a later calendar year",
      detail: `${later.map((row) => `${row.id} was filed on ${filed(row.filed)} and belongs to FY ${fy(yearOf(row))}.`).join(" ")} Filing dates alone cannot establish whether a deadline was missed.`,
    });
  checkScale(years, findings);
  checkLoans(rows, grouped, findings);
  coverage(years, findings);
  return { input, rows, findings, years };
}

export type Story = ReturnType<typeof buildStory>;
