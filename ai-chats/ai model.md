# Design, styling and testing

*Selected chat excerpts in chronological order. The screenshots show the live app during a later check.*

## Choosing the style

> **Prajwal**
>
> select the one that is best serach every where keep it clean, asthecic ,industrial grade and use te best design donot add too many colour gradient use asetetic colour pallete web surf for it

**AI model**

I’ve chosen a white report with navy text, blue charts and no gradients. […] Losses will sit below zero, and missing or questionable figures will have visible markers so colour alone never carries the meaning.

![The live report shows revenue and profit on separate scales, with losses below zero.](https://github.com/user-attachments/assets/13202fbd-f39b-4cd2-9184-405b3a5f797d)

## Reviewing the first layout

*The three screenshots Prajwal shared here showed the “Company story” label, the filing count and sample badge, and the footer disclosure.*

> **Prajwal**
>
> now u review it yourself as if ur the filesure interviewer, be completely unbiased and rate it out of 10. tell me what exactly can be improved in the design and storytelling before making any changes

**AI model**

The fictional-data disclosure and filing count remain available inside Source data.

The existing colour palette is appropriate. I wouldn't replace it. I would improve spacing, reduce unnecessary header height, make the timeline accessible sooner and give the important financial figures more visual prominence.

> **Prajwal**
>
> yes go ahead and make all the improvements u suggested, remove print report, keep the same colour palette and dont add anything unnecessary.

**AI model**

The 18 browser tests passed. A closer look at the 320-pixel screenshot showed that the FY 2023–24 warning wrapped beside the amount. I’ll tighten that layout and add a check that the amount and unit stay together on a narrow phone.

<details>
<summary>View the table on a 320-pixel screen</summary>

![The current phone table displays exact rupee amounts and puts notes below the figures.](https://github.com/user-attachments/assets/f2c3af4d-f699-4ed8-a586-d4067b098c65)

</details>

## Testing the timeline link

> **Prajwal**
>
> now do one final review as if ur the filesure interviewer, check all the hidden test cases in the original json and tell me what is still missing to make it a 9.5/10 before publishing

**AI model**

I found a layout bug the existing tests missed. At 660–680 pixels wide, the illustration covers the “Year by year” link and blocks taps. I also confirmed that tapping “Revised” opens the notes far above the relevant explanation.

> **Prajwal**
>
> test everything again and open it on localhost for my final review before publishing

**AI model**

All 45 tests passed, including the new checks for landscape taps, note links, conflicting IDs and crowded chart labels.

### Live check at 660 × 390

| Before tapping “Year by year” | After tapping the link |
| --- | --- |
| ![The link sits below the illustration.](https://github.com/user-attachments/assets/5f4cf7f8-b148-491a-a0ab-155100418a26) | ![The timeline heading and the first two years are visible.](https://github.com/user-attachments/assets/33c5bab4-3fe5-4cc9-a6d1-bb8834d2c64e) |
