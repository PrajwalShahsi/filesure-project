# FileSure · A company’s story

[Open the live report](https://prajwalshahsi.github.io/filesure-company-story/) · [Read the Codex conversation](ai-chats/codex.md)

A one-page financial history of Tarangini Packaging Private Limited. The company and all figures are fictional. The supplied fixture is preserved in [public/filings.json](public/filings.json).

## Try it

Use Node 22.18+ or Node 24 and npm.

```sh
npm ci
npm run dev
```

Select a year on either chart to compare both results. The sample uses crores for revenue and lakhs for profit. Switch to Table for exact rupees, expand a year for dated evidence, or open Data quality notes to see how uncertain records were treated. Source data lets you load another file with the same structure. Files stay in the browser and reloading restores the sample.

## What the filings show

The 19 input rows yield 18 unique filings over nine financial years. Eight years have usable accounts. Revenue rose from ₹18.4 lakh to ₹11.246 crore. The company reported a ₹3.1 lakh loss in its first year and a ₹1.023 crore profit in FY 2024–25.

| Finding | Treatment |
| --- | --- |
| Rupees, lakhs and crores | Convert to INR before comparing. Round only for compact display. Keep the signs of losses. |
| Mixed dates and duplicate S1081 | Parse both date formats explicitly. The dates resolve to 29 October 2019 and the records match. Count once. Conflicting IDs are withheld. |
| Unsorted records | Sort events by date, using April–March financial years. Accounts and returns use the stated period. S1129 belongs to FY 2019–20 even though it was filed in January 2021. |
| Missing accounts and returns | Label FY 2020–21 as missing in both charts. Show the board change on 2 December 2020. Only three annual returns appear, so never interpolate shareholder counts or infer non-compliance. |
| Revised FY 2021–22 figures | S1171 is the later filing marked “Revised” for the same year as S1166. Use ₹412.9 lakh revenue and ₹29.8 lakh profit. Show both versions. A lone revision is labelled as such. Withhold conflicting accounts without an unambiguous latest revision. |
| S1190 and S1102 | The ₹1.2 crore repayment predates registration with the same lender. No loan ID confirms a match. Keep both records without assuming a balance or reversing the dates. |
| S1239 | Revenue of ₹8.91 lakh and profit of ₹0.77 lakh look unusually low. Keep the stated units and skip growth claims involving that year. |

The unit check flags positive revenue more than ten times above or below both neighbouring years. For the first or last reported year, it needs two consecutive years on the available side that are within a factor of ten of one another. A flag prompts review. It cannot establish a unit error, and a short or incomplete series may provide too little evidence to flag one.

Two separate zero-based charts keep losses readable alongside much larger revenues. Both respond to the same selected year. The table and evidence use Indian digit grouping.

## Code map

- [filings.ts](src/filings.ts) validates the schema with Zod, normalises dates, matches IDs and converts amounts.
- [story.ts](src/story.ts) chooses accounts and identifies gaps or contradictions. [narrative.ts](src/narrative.ts) identifies funding, losses and recoveries from the available years and writes the opening summary.
- [Report.tsx](src/Report.tsx) and [Financials.tsx](src/Financials.tsx) render that same model using React and D3 scales. No server, external API or runtime AI is required.

The local importer accepts JSON files up to 10 MB. Invalid rows are reported while valid rows still render. Long histories page the financials and progressively reveal the timeline and supporting records.

## Verify and build

```sh
npm test
npm run lint
npm run build
npx playwright install chromium
npm run test:e2e
```

The build includes strict TypeScript checks. Playwright starts its own production preview. The [Pages workflow](.github/workflows/pages.yml) runs lint, unit tests and the production build on pushes to `main`. Only `dist/` is deployed. The workflow then checks the repository, page and filings without credentials.

## References

- [Companies Act, 2013, section 2(41)](https://upload.indiacode.nic.in/showfile?actid=AC_CEN_22_29_00008_201318_1517807327856&filename=a2013-18.pdf&type=actfile#page=20) for the March year-end convention.
- [MCA AOC-4 filing instructions](https://www.mca.gov.in/content/dam/mca/mca-forms-instruction-kit/Instruction%20Kit_AOC-4.pdf) for why filing dates alone do not establish a missed deadline.
- [FileSure company profiles](https://www.filesure.in/) for the emphasis on traceable company information.
- [Carbon colour palettes](https://www.carbondesignsystem.com/building-blocks/data-visualization/color-palettes) and [Analysis Function chart guidance](https://analysisfunction.civilservice.gov.uk/policy-store/data-visualisation-charts/) for chart colours, labels and accessible alternatives.
