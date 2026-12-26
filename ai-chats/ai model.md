# FileSure · Supplemental design and testing review

[Open the shared chat](https://chatgpt.com/s/cx_6b2f8d535a9081919cd4f32f7971af08)

---

## Sent by ChatGPT from another chat

> This is a follow-up review of the finished FileSure project. An AI assistant prepared these questions at the applicant’s request. The original development conversation is separate.
>
> 1. On a phone, how can a business owner quickly tell the difference between a loss, a missing year and a figure that needs checking? The report has separate revenue and profit charts with a shared year selection, an exact-rupee table and an expandable timeline. FY 2020–21 has no accounts but does have a board change. FY 2023–24 reports unusually low revenue of ₹8.91 lakh and profit of ₹0.77 lakh. What short wording would you use for each case?
>
> 2. What would you keep or adjust in the styling? The page uses Inter, white chart cards, navy text #14243e, muted text #556780, blue #234fc3 for actions, amber #925406 for checks and red #b3343e for losses. Chart labels are .78rem. Suggest one practical readability improvement without adding colours or clutter.
>
> 3. Which five checks would you prioritise before a demo? Include phone and keyboard use, empty or malformed input, long histories, duplicate filings and revised accounts. The sample has 19 rows including a duplicate of S1081. The revised FY 2021–22 accounts show ₹412.9 lakh revenue and ₹29.8 lakh profit. Give a concrete action and expected result for each check.
>
> Use only the details above. Keep the advice short and plain. This is a request for recommendations, not a test run. Please don’t open files, browse, change anything or share anything.

---

## ChatGPT

### 1. Make the difference clear on a phone

Use short labels beside the figures so colour alone never carries the meaning.

- **Loss** — “Loss of ₹[amount]” in red.
- **FY 2020–21** — “No accounts filed. Board change recorded.” Leave a gap in the charts instead of showing zero.
- **FY 2023–24** — “Check figures — unusually low revenue of ₹8.91 lakh and profit of ₹0.77 lakh.” Use amber.

### 2. Styling

Keep Inter, the white cards and the existing colour palette. Increase chart labels from `.78rem` to `.875rem` (about 14px) for easier reading on phones.

### 3. Five checks before the demo

| Check | Action | Expected result |
|---|---|---|
| Phone and keyboard | Select a year on a phone, then navigate using Tab and Enter. | Both charts stay in sync, keyboard focus is visible and the timeline opens. |
| Empty or malformed input | Load an empty file and one with invalid figures. | Clear messages appear without crashes or misleading zeros. |
| Long histories | Load several decades of accounts. | Years remain accessible and labels do not overlap. |
| Duplicate filings | Load the 19-row sample containing duplicate S1081. | S1081 counts once, with no double-counting. |
| Revised accounts | Select FY 2021–22 and compare the charts with the table. | Both show the revised revenue of ₹412.9 lakh and profit of ₹29.8 lakh, with equivalent exact rupee amounts in the table. |

---

## Sent by ChatGPT from another chat

> Two details to correct in the design and test advice. Missing accounts in this dataset don’t prove the company never filed them. Also, the app’s chart selection updates both charts, while the timeline has separate controls. What wording would avoid the unsupported claim, and how would you test the two interactions separately? Please include one check for whether larger labels actually fit at 320 px. Keep it short and use only the information here.

---

## ChatGPT

**Missing accounts:** “No accounts available in this dataset. Board change recorded.”

**Separate interaction checks**

- **Charts:** Select a year by touch and keyboard. Both charts should update together, leaving the timeline unchanged.
- **Timeline:** Use its own controls to expand and collapse FY 2020–21. The board change should appear when expanded, without changing the chart selection.
- **Label fit:** At 320px wide, check both charts with `.875rem` labels. Ensure labels remain readable without overlap, clipping or horizontal page scrolling.
