const indian = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 });
const date = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

/** Display filing dates consistently across time zones. */
export function filed(iso: string) {
  return date.format(new Date(iso));
}

/** Use the start year internally, including at century boundaries. */
export function fy(start: number) {
  return `${start}–${String(start + 1).slice(-2)}`;
}

/** Use the Indian digit grouping for counts and unrounded rupee figures. */
export function number(n: number) {
  return indian.format(n);
}

/** Spell out compact units in reading text. */
export function proseMoney(n: number) {
  return money(n).replace(/ L$/, " lakh").replace(/ Cr$/, " crore");
}

/** Preserve signs and avoid rounding small, non-zero figures to zero. */
export function money(value: number, exact = false) {
  const n = Math.abs(value);
  const sign = value < 0 ? "−" : "";
  const [factor, unit] = exact ? [1, ""] : n >= 1e7 ? [1e7, " Cr"] : n >= 1e5 ? [1e5, " L"] : [1, ""];
  return `${sign}₹${number(n / factor)}${unit}`;
}
