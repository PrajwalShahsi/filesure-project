import type { Filing } from "./filings.ts";
import { filed, fy, money, number, proseMoney } from "./format.ts";
import type { Year } from "./story.ts";

const names = new Intl.ListFormat("en-IN", { type: "conjunction" });

/** Describe the source in its own units so conversions can be checked. */
export function evidence(row: Filing) {
  switch (row.form) {
    case "Incorporation":
      return `Capital of ${money(row.capital_inr, true)}. ${row.directors.length ? `Directors included ${names.format(row.directors)}.` : "No directors listed."}`;
    case "Accounts":
      return `Revenue of ${number(row.revenue)} ${row.unit} and ${row.profit < 0 ? "a loss" : "profit"} of ${number(Math.abs(row.profit))} ${row.unit}.`;
    case "Annual return":
      return `${number(row.shareholders)} ${row.shareholders === 1 ? "shareholder" : "shareholders"} reported.`;
    case "Share allotment":
      return `${number(row.shares)} shares allotted, raising ${money(row.raised_inr, true)}.`;
    case "Director joined":
    case "Director left":
      return `${row.name} ${row.form === "Director joined" ? "joined" : "left"} the board.`;
    case "Loan registered":
    case "Loan repaid":
      return `${money(row.amount_inr, true)} with ${row.lender}.`;
  }
}

/** Summarise simultaneous board filings without asserting a replacement or effective date. */
function board(rows: Filing[]) {
  const changes = rows.flatMap((row) => {
    if (row.form === "Director joined") return [`${row.name} joined`];
    if (row.form === "Director left") return [`${row.name} left`];
    return [];
  });
  if (changes.length > 3 || changes.some((s) => s.length > 100))
    return `${number(changes.length)} board changes were recorded.`;
  return changes.length ? `${names.format(changes)} the board.` : "";
}

export type Milestone = "start" | "profit" | "funding" | "loss" | "board" | "recovery" | "record";

/** Only compare adjacent years whose amounts can be read with confidence. */
function revenueChange(year: Year, previous?: Year) {
  if (year.flagged || previous?.flagged) return;
  const prior = previous?.figures?.revenue;
  const current = year.figures?.revenue;
  if (!prior || !current || prior < 0 || current < 0) return;
  const change = (current / prior - 1) * 100;
  if (Math.abs(change) >= 0.1) return `Revenue ${change > 0 ? "grew" : "fell"} ${number(Math.abs(change))}%`;
}

/** When a comparison is unavailable, describe the result on its own. */
function financialHeadline(year: Year, previous?: Year) {
  if (year.flagged) return "The reported units need checking";
  if (year.ambiguous) return "Conflicting accounts";
  if (!year.figures) return "No accounts available";
  const change = revenueChange(year, previous);
  if (change) return change;
  return year.figures.profit < 0
    ? `A loss of ${proseMoney(-year.figures.profit)}`
    : year.figures.profit === 0
      ? "The company broke even"
      : `Profit reached ${proseMoney(year.figures.profit)}`;
}

/** Walk forward once so a gap never implies a zero or a known recovery date. */
export function chapters(years: Year[]) {
  let previousResult: number | undefined;
  let bestProfit = 0;
  let lastHolders: number | undefined;
  return years.map((year, index) => {
    const { rows, figures } = year;
    const incorporation = rows.find((row) => row.form === "Incorporation");
    const issue = rows.find((row) => row.form === "Share allotment");
    const annual = rows.find((row) => row.form === "Annual return");
    const directors = board(rows);
    const details: string[] = [];
    let title = financialHeadline(year, years[index - 1]);
    let milestone: Milestone | undefined;

    if (!rows.length) title = "No filings in this file";
    if (figures && !year.flagged) {
      const profit = figures.profit;
      if (profit > 0 && previousResult !== undefined && previousResult < 0) {
        milestone = bestProfit > 0 ? "recovery" : "profit";
        title = milestone === "recovery" ? "Back in profit" : "First reported profit";
        if (milestone === "recovery" && !years[index - 1]?.figures) {
          details.push(`The next available accounts show a ${proseMoney(profit)} profit.`);
        } else {
          details.push(`A ${proseMoney(-previousResult)} loss gave way to a ${proseMoney(profit)} profit.`);
        }
      } else if (profit < 0 && previousResult !== undefined && previousResult > 0) {
        milestone = "loss";
        const prior = years[index - 1];
        title = prior?.figures && !prior.flagged
          ? `A ${proseMoney(previousResult)} profit turned into a ${proseMoney(-profit)} loss`
          : `The company reported a ${proseMoney(-profit)} loss`;
        const change = revenueChange(year, prior);
        if (change) details.push(`${change}.`);
      } else if (profit >= 1e7 && bestProfit < 1e7 && bestProfit > 0) {
        milestone = "record";
        title = "Reported profit reached ₹1 crore";
        if (profit > 1e7) title = "Reported profit crossed ₹1 crore";
      }
      bestProfit = Math.max(bestProfit, profit);
      previousResult = profit;
    }
    if (incorporation) {
      milestone = "start";
      title = `Incorporated with ${proseMoney(incorporation.capital_inr)} in capital`;
      const people = incorporation.directors;
      if (people.length && people.length <= 3 && people.every((p) => p.length < 70)) {
        details.push(
          `${names.format(people)} ${people.length === 1 ? "was the founding director" : "were the founding directors"}.`,
        );
      }
    }
    if (issue) {
      milestone = "funding";
      title = `Raised ${proseMoney(issue.raised_inr)} through a share issue`;
      details.push(`The ${filed(issue.filed)} filing records ${number(issue.shares)} new shares.`);
    }
    if (directors) {
      if (!figures && !milestone) {
        title = "The board changed";
        milestone = "board";
      }
      details.push(directors);
    }
    if (year.loanConflict) {
      details.push("The repayment was filed before a matching loan registration. The balance is unclear.");
    } else {
      const loan = rows.find((r) => r.form === "Loan registered" || r.form === "Loan repaid");
      if (loan && "lender" in loan)
        details.push(`${loan.form} with ${loan.lender} for ${proseMoney(loan.amount_inr)}.`);
    }
    if (annual) {
      if (lastHolders !== undefined && lastHolders !== annual.shareholders) {
        details.push(
          `Shareholders went from ${number(lastHolders)} in the previous available return to ${number(annual.shareholders)}.`,
        );
      }
      lastHolders = annual.shareholders;
    }
    if (year.flagged)
      details.push(
        `The filing uses ${year.account?.unit}. We kept both amounts as filed and skipped growth comparisons.`,
      );
    if (year.ambiguous) details.push("We withheld the figures because the accounts disagree.");
    if (year.revision === "replacement") details.push("The revised filing replaces the original.");
    if (year.revision === "only") details.push("Only the revised accounts are available in this file.");
    if (figures && years[index - 1]?.flagged)
      details.push("The previous year’s units are uncertain, so no growth rate is shown.");
    return { year, title, detail: details.join(" "), milestone, incorporation, issue };
  });
}

/** Draw a short opening from the available milestones, with a plain fallback for sparse inputs. */
export function overview(history: ReturnType<typeof chapters>, company = "") {
  const results = history.filter((c) => c.year.figures && !c.year.flagged);
  const first = results[0]?.year;
  const latest = results.at(-1)?.year;
  if (!first?.figures || !latest?.figures)
    return "The filings describe company events. There are no comparable accounts in this file.";

  const { profit, revenue } = latest.figures;
  const result =
    profit < 0
      ? `a ${proseMoney(-profit)} loss`
      : profit === 0
        ? "break-even results"
        : `a ${proseMoney(profit)} profit`;
  const lastFiled = history.findLast((c) => c.year.figures)?.year;
  const caveat = lastFiled?.flagged ? `The units in FY ${fy(lastFiled.start)} need checking.` : "";
  if (first === latest) {
    return `The company reported ${result} on revenue of ${proseMoney(revenue)} in FY ${fy(latest.start)}. ${caveat}`.trim();
  }

  const { incorporation } = history[0];
  const name = company.replace(/\s+private limited$/i, "");
  const subject = name && name.length <= 45 ? name : "The company";
  const opening = incorporation
    ? `${subject} started in ${incorporation.filed.slice(0, 4)} with ${proseMoney(incorporation.capital_inr)} in capital.`
    : "";
  const early: string[] = [];
  if (incorporation && history[1]?.milestone === "profit") early.push("turned profitable in its second year");
  const funding = history.find((c) => c.issue && c.year.start < latest.start);
  if (funding?.issue) early.push(`raised ${proseMoney(funding.issue.raised_inr)} by issuing shares`);
  const growth = early.length ? `${opening ? "It" : subject} ${names.format(early)}.` : "";

  const loss = history.findLast((c) => c.milestone === "loss" && c.year.start >= (funding?.year.start ?? first.start));
  const recovery = loss && history.find((c) => c.year.start > loss.year.start && c.milestone === "recovery");
  const middle =
    loss?.year.figures && recovery && recovery.year.start < latest.start
      ? `After a ${proseMoney(-loss.year.figures.profit)} loss in FY ${fy(loss.year.start)}, it was back in profit by FY ${fy(recovery.year.start)}.`
      : "";
  const from = first.figures.revenue;
  const start = incorporation && first === history[0].year ? "its first year" : `FY ${fy(first.start)}`;
  const trend = revenue > from ? "grew" : "fell";
  const comparison = revenue === from
    ? `Revenue was ${proseMoney(revenue)} in both ${start} and FY ${fy(latest.start)}.`
    : `Revenue ${trend} from ${proseMoney(from)} in ${start} to ${proseMoney(revenue)} in FY ${fy(latest.start)}.`;
  const end = `It reported ${result} that year.`;
  return [opening, growth, middle, comparison, end, caveat].filter(Boolean).join(" ");
}
