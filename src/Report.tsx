import {
  ArrowDownWideNarrow,
  CalendarDays,
  ChevronDown,
  Building2,
  CircleAlert,
  Coins,
  Flag,
  RotateCcw,
  TrendingDown,
  TrendingUp,
  Users,
  Info,
  ListChecks,
  TriangleAlert,
} from "lucide-react";
import { useState } from "react";
import { Dialog } from "./Dialog.tsx";
import { Financials } from "./Financials.tsx";
import type { Finding } from "./filings.ts";
import { filed, fy, money } from "./format.ts";
import { chapters, evidence, overview } from "./narrative.ts";
import type { Story, Year } from "./story.ts";

type ReportProps = { story: Story; sample: boolean };
const symbols = {
  start: Building2,
  profit: TrendingUp,
  funding: Coins,
  loss: TrendingDown,
  board: Users,
  recovery: RotateCcw,
  record: Flag,
};

/** Lead with the selected table note, then show the remaining findings in context. */
function Notes({ story, selected }: { story: Story; selected: Finding | "all" }) {
  const groups = [
    ["review", "Needs verification"],
    ["gap", "Missing records"],
    ["handled", "How we read the filings"],
  ] as const;
  return (
    <>
      {selected !== "all" && (
        <section className={`notes selected ${selected.kind}`}>
          <h3>{selected.title}</h3>
          <p>{selected.detail}</p>
        </section>
      )}
      <p>
        {story.input.filings.length} rows reviewed · {story.rows.length} usable filings. Financial years run from April
        to March. L means lakh and Cr means crore.
      </p>
      {groups.map(([kind, label]) => {
        const list = story.findings.filter((item) => item.kind === kind && item !== selected);
        return (
          list.length > 0 && (
            <section key={kind} className={`notes ${kind}`}>
              <h3>{label}</h3>
              {list.map((item) => (
                <div key={item.title + item.detail}>
                  <h4>{item.title}</h4>
                  <p>{item.detail}</p>
                </div>
              ))}
            </section>
          )
        );
      })}
    </>
  );
}

/** Page large years so opening a filing group never creates thousands of DOM nodes. */
function Sources({ year }: { year: Year }) {
  const [limit, setLimit] = useState(10);
  return (
    <div className="sources">
      {year.rows.slice(0, limit).map((row) => (
        <div key={row.id} className="source-row">
          <div>
            <b>{row.form}</b>
            {row.form === "Accounts" &&
              !year.ambiguous &&
              (year.account?.id !== row.id ? " · Superseded" : row.note ? ` · ${row.note}` : "")}
            <p>{evidence(row)}</p>
            {row.id === year.account?.id && year.figures && (
              <p>
                Revenue {money(year.figures.revenue, true)} · Profit {money(year.figures.profit, true)}
              </p>
            )}
          </div>
          <span>
            {row.id} · Filed {filed(row.filed)}
          </span>
        </div>
      ))}
      {limit < year.rows.length && (
        <button className="text-link" type="button" onClick={() => setLimit((n) => n + 10)}>
          Show more filings
        </button>
      )}
    </div>
  );
}

/** Present key facts up front and expose dated records on demand. */
function Timeline({ history }: { history: ReturnType<typeof chapters> }) {
  const [reverse, setReverse] = useState(false);
  const [count, setCount] = useState(12);
  const visible = (reverse ? history.toReversed() : history).slice(0, count);
  return (
    <section className="timeline" aria-labelledby="years-title">
      <div className="section-heading">
        <h2 id="years-title" tabIndex={-1}>
          Year by year
        </h2>
        <button
          className="plain sort"
          type="button"
          onClick={() => {
            setReverse(!reverse);
            setCount(12);
          }}
        >
          <ArrowDownWideNarrow />
          {reverse ? "Newest first" : "Oldest first"}
        </button>
      </div>
      <div className="chapters">
        {visible.map(({ year: y, title, detail, milestone }) => {
          const Icon = milestone && symbols[milestone];
          const warn = y.flagged || y.ambiguous || y.loanConflict;
          return (
            <details key={y.start} className="chapter" data-milestone={milestone}>
              <summary>
                <span className="period">
                  <span className="marker" aria-hidden="true">
                    {Icon && <Icon />}
                  </span>
                  FY {fy(y.start)}
                </span>
                <span className="event">
                  <strong>
                    {title}
                    {warn && <TriangleAlert aria-label="Needs verification" />}
                  </strong>
                  {detail && <span>{detail}</span>}
                </span>
                <span className="figures">
                  {y.figures ? (
                    <>
                      <span>
                        <small>Revenue</small>
                        {money(y.figures.revenue)}
                      </span>
                      <span className={y.figures.profit < 0 ? "negative" : ""}>
                        <small>{y.figures.profit < 0 ? "Loss" : "Profit"}</small>
                        {money(Math.abs(y.figures.profit))}
                      </span>
                    </>
                  ) : (
                    <span className="no-result">{y.ambiguous ? "Figures withheld" : "No accounts"}</span>
                  )}
                </span>
                <span className="filing-count">
                  {y.rows.length} {y.rows.length === 1 ? "filing" : "filings"}
                  <ChevronDown />
                </span>
              </summary>
              {y.rows.length > 0 ? <Sources year={y} /> : <p className="sources">No supporting records in the file.</p>}
            </details>
          );
        })}
      </div>
      {count < history.length && (
        <button className="outline more" type="button" onClick={() => setCount((n) => n + 12)}>
          Show more years
        </button>
      )}
    </section>
  );
}

/** Reuse one reconciliation result for the headline, both charts, notes and all filing details. */
export function Report({ story, sample }: ReportProps) {
  const [notes, setNotes] = useState<Finding | "all">();
  const { input, years, rows, findings } = story;
  const incorporation = rows.find((row) => row.form === "Incorporation");
  const history = chapters(years);
  const reviews = findings.filter((f) => f.kind === "review").length;
  const missing = years.filter((y) => !y.account && !y.ambiguous);
  const issues = reviews === 1 ? "One issue needs verification." : `${reviews === 2 ? "Two" : reviews} issues need verification.`;
  const gaps = missing.length === 1
    ? `Accounts for FY ${fy(missing[0].start)} are unavailable.`
    : `Accounts are unavailable for ${missing.length} years.`;
  const note = [reviews && issues, missing.length && gaps].filter(Boolean).join(" ");
  return (
    <main>
      <section className="hero">
        <div className="wrap hero-inner">
          <div className="intro">
            <h1>{input.company}</h1>
            <div className="metadata">
              {incorporation && (
                <span>
                  <CalendarDays /> Incorporated {filed(incorporation.filed)}
                </span>
              )}
              <a className="jump text-link" href="#years-title">
                Year by year
              </a>
            </div>
            <p>
              {overview(history, input.company).replace(/FY \d{4}–\d{2}|₹[\d,.]+ (?:lakh|crore)/g, (value) =>
                value.replace(" ", "\u00a0").replace("–", "–\u2060"),
              )}
            </p>
          </div>
          {sample && <img className="drawing" alt="" src="./packaging.svg" />}
        </div>
      </section>
      <div className="wrap content">
        <Financials years={years} showNotes={setNotes} />
        <div className={reviews ? "notice" : "notice quiet"}>
          {reviews ? <CircleAlert /> : <Info />}
          <p>
            <strong>Data quality notes</strong>
            {note && <span>{note}</span>}
          </p>
          <button className="text-link" type="button" onClick={() => setNotes("all")}>
            <ListChecks /> {findings.length ? "See how we handled them" : "View data notes"}
          </button>
        </div>
        <Timeline history={history} />
        <footer>
          {!sample && <span>Based on your local JSON file.</span>}
          <span>Financial years end in March. L = lakh · Cr = crore</span>
        </footer>
      </div>
      {notes && (
        <Dialog title="Data notes" close={() => setNotes(undefined)}>
          <Notes story={story} selected={notes} />
        </Dialog>
      )}
    </main>
  );
}
