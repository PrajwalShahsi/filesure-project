import { scaleLinear } from "d3-scale";
import { ChartColumn, CircleAlert, Table2 } from "lucide-react";
import { useState } from "react";
import type { Finding } from "./filings.ts";
import { fy, money, number, proseMoney } from "./format.ts";
import type { Year } from "./story.ts";

type Metric = "revenue" | "profit";
type ChartProps = { years: Year[]; metric: Metric; selected?: number; select: (start?: number) => void };
type FinancialProps = { years: Year[]; showNotes: (note: Finding) => void };

/** Describe unavailable values separately from a genuine zero. */
function status(year: Year) {
  if (year.ambiguous) return "Conflicting accounts";
  if (!year.figures) return "No accounts";
  if (year.flagged) return "Check units";
  if (year.revision) return "Revised";
  return "";
}

/** Small non-zero amounts should remain distinguishable from zero at chart precision. */
function scaledAmount(amount: number, unit: number) {
  const value = Math.abs(amount / unit);
  return (amount < 0 ? "−" : "") + (value > 0 && value < 0.005 ? "<0.01" : number(value));
}

/** Plot positive and negative values against a real zero baseline, with one scale per metric. */
function Chart({ years, metric, selected, select }: ChartProps) {
  const latest = years.findLast((y) => y.figures);
  const values = years.map((y) => y.figures?.[metric] ?? 0);
  const maximum = Math.max(0, ...values);
  const minimum = Math.min(0, ...values);
  const scale = scaleLinear()
    .domain([minimum, maximum || (minimum ? 0 : 1)])
    .range([0, 100]);
  const zero = scale(0);
  const label = metric === "profit" ? "Profit" : "Revenue";
  const maxAbs = Math.max(maximum, -minimum);
  const unit = maxAbs >= 5e7 ? 1e7 : maxAbs >= 1e5 ? 1e5 : 1;
  const labels = values.map((amount) => scaledAmount(amount, unit));
  const longest = Math.max(...labels.map((s) => s.length));
  const density = longest > 8 ? "sparse" : longest > 5 ? "compact" : "";
  const suffix = unit === 1e7 ? "crore" : unit === 1e5 ? "lakh" : "rupees";
  const focus = years.find((y) => y.start === selected);
  const current = focus || latest;
  const value = current?.figures?.[metric];
  const scaleLabel = unit === 1 ? "" : suffix;
  const uncertain = current?.flagged && value != null;
  const headline =
    value == null
      ? ""
      : uncertain && Math.abs(value / unit) >= 0.0001
        ? (Math.abs(value) / unit).toLocaleString("en-IN", { maximumFractionDigits: 4 })
        : scaledAmount(Math.abs(value), unit);
  const detail = uncertain ? "Uncertain units" : !focus ? "" : value == null ? status(focus) : money(value, true);
  return (
    <section
      className={`chart ${metric}`}
      aria-label={`${label} in ${suffix}`}
      onPointerLeave={(event) => {
        if (event.pointerType === "mouse") select(undefined);
      }}
    >
      <div className="chart-header">
        <div>
          <h3>
            {label}
            {uncertain && <span>· {proseMoney(value)}</span>}
          </h3>
          <strong className={value != null && value < 0 ? "negative" : ""}>
            {value == null ? (
              "—"
            ) : (
              <>
                {value < 0 ? "−" : ""}₹{headline} <small>{scaleLabel}</small>
              </>
            )}
          </strong>
        </div>
        <div className="chart-caption">
          {current && <b>FY {fy(current.start)}</b>}
          {detail && (
            <span className={uncertain ? "check" : ""}>
              {uncertain && <CircleAlert className="check-icon" />}
              {detail}
            </span>
          )}
        </div>
      </div>
      <div className={`plot ${density}`}>
        {[25, 50, 75, 100].map((tick) => (
          <span aria-hidden="true" key={tick} className="gridline" style={{ bottom: `${tick}%` }} />
        ))}
        <span className="baseline" style={{ bottom: `${zero}%` }} />
        {years.map((year, index) => {
          const amount = year.figures?.[metric];
          const y = amount == null ? zero : scale(amount);
          const message = status(year);
          const yearText = fy(year.start);
          return (
            <button
              key={year.start}
              type="button"
              className={`column ${year.flagged ? "flagged" : ""} ${amount == null ? "missing" : ""}`}
              aria-label={`FY ${yearText}, ${label} ${amount == null ? "" : money(amount, true)} ${message}`.trim()}
              aria-pressed={selected === year.start}
              onPointerEnter={(event) => {
                if (event.pointerType === "mouse") select(year.start);
              }}
              onFocus={() => select(year.start)}
              onBlur={() => select(undefined)}
              onClick={() => select(year.start)}
            >
              {amount == null ? (
                <span className="hatch">{year.ambiguous ? "Withheld" : "No data"}</span>
              ) : (
                <span
                  className={`bar-fill ${amount < 0 ? "loss" : ""}`}
                  style={{
                    bottom: `${Math.min(zero, y)}%`,
                    height: `${Math.abs(y - zero)}%`,
                    minHeight: amount ? 2 : 0,
                  }}
                />
              )}
              {amount != null && (
                <span className={`bar-value ${amount < 0 ? "below" : ""}`} style={{ bottom: `${y}%` }}>
                  {year.flagged && <CircleAlert />}
                  {labels[index]}
                </span>
              )}
              <span className="axis-label">{yearText.slice(2)}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

/** Supply the unrounded equivalent to every plotted point and missing period. */
function FiguresTable({ years, showNotes }: FinancialProps) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>FY</th>
            <th>Revenue (₹)</th>
            <th>Profit (₹)</th>
            <th>Notes</th>
          </tr>
        </thead>
        <tbody>
          {years.map((y) => {
            const note = y.accountNote;
            return (
              <tr key={y.start}>
                <th scope="row">{fy(y.start)}</th>
                <td>{y.figures ? number(y.figures.revenue) : "—"}</td>
                <td className={y.figures && y.figures.profit < 0 ? "negative" : ""}>
                  {y.figures ? number(y.figures.profit) : "—"}
                </td>
                <td>
                  {note && (
                    <button className="text-link" type="button" onClick={() => showNotes(note)}>
                      {status(y)}
                    </button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** Keep long histories readable with bounded, adjacent windows of financial years. */
export function Financials({ years, showNotes }: FinancialProps) {
  const [mode, setMode] = useState<"charts" | "table">("charts");
  const [selected, select] = useState<number>();
  const [end, setEnd] = useState(years.length);
  const start = Math.max(0, end - 9);
  const page = years.slice(start, end);
  const hasFigures = years.some((y) => y.figures);
  return (
    <section aria-labelledby="finance-title">
      <div className="section-heading">
        <h2 id="finance-title">Financial performance</h2>
        {hasFigures && (
          <div className="switch">
            <button
              type="button"
              aria-label="Charts"
              aria-pressed={mode === "charts"}
              onClick={() => setMode("charts")}
            >
              <ChartColumn />
              <span>Charts</span>
            </button>
            <button type="button" aria-label="Table" aria-pressed={mode === "table"} onClick={() => setMode("table")}>
              <Table2 />
              <span>Table</span>
            </button>
          </div>
        )}
      </div>
      {!hasFigures ? (
        <p className="empty-plot">There are no usable accounts in this file.</p>
      ) : mode === "table" ? (
        <FiguresTable years={page} showNotes={showNotes} />
      ) : (
        <div className="charts">
          {(["revenue", "profit"] as const).map((metric) => (
            <Chart key={metric} years={page} metric={metric} selected={selected} select={select} />
          ))}
        </div>
      )}
      {hasFigures && years.length > 9 && (
        <div className="pager">
          <button className="plain" type="button" disabled={!start} onClick={() => setEnd(start)}>
            Earlier
          </button>
          <span>
            FY {fy(page[0].start)} to {fy(page[page.length - 1].start)}
          </span>
          <button
            className="plain"
            type="button"
            disabled={end === years.length}
            onClick={() => setEnd(Math.min(end + 9, years.length))}
          >
            Later
          </button>
        </div>
      )}
    </section>
  );
}
