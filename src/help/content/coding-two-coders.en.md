---
title: Two coders and Cohen's kappa
category: coding
order: 50
summary: Code independently with two coders, compute agreement and Cohen's kappa, settle differences and merge.
keywords: two coders, inter-coder reliability, Cohen's kappa, agreement, positive agreement, compare, merge, third opinion, qdpx
related: coding-in-editor, coding-qdpx, coding-llm, coding-analysis
---

When two researchers code the same interviews independently, you can check whether you apply the codebook the same way. In your study's {ui:library.tabCoders} tab you compare your work, settle differences and merge into one coding.

## Steps

1. Both coders enter their name under {ui:settings.coderName} in {ui:common.settings} (or when asked on first coding).
2. Code the same interviews separately on your own computers, using the same codebook.
3. One coder clicks {ui:studyCoding.exportWork} (at the top of {ui:library.tabAnalysis} or {ui:library.tabCoders}, or in {ui:library.tabCodes} under {ui:codebook.more}) and sends the `.qdpx` file via an approved channel.
4. The other opens {ui:library.tabCoders}, clicks {ui:qdpxImport.button}, picks the file and keeps the separate-coders box ticked.
5. Choose the two coders at the top of {ui:library.tabCoders}. You see agreement per code and overall, followed by the differences.
6. Click any difference to open it in the editor and choose {ui:studyCoding.keep} (both coders get the code on that fragment) or {ui:studyCoding.drop} (the code is removed there).
7. Done? Click {ui:studyCoding.mergeButton}, adjust {ui:studyCoding.mergeName} if needed and click {ui:studyCoding.mergeRun}.

::: beginner What do the three numbers mean?
- **{ui:studyCoding.agreement}:** the share of fragments with the same choice (coded or not).
- **{ui:studyCoding.kappa}** adjusts for chance. There is no universal pass mark. Check counts and positive agreement too. With 100 fragments, 5 coded only by A and 5 only by B, agreement is 90%. With 45 coded by both and 45 by neither, kappa is 0.80. With 5 coded by both and 85 by neither, kappa is about 0.44.
- **{ui:studyCoding.positive}:** how often a fragment coded by one coder was coded by the other too. For rare codes this gives a clearer picture than raw agreement.
:::

::: expert Fragments, language model and merging
- **Per fragment** the app compares only interviews both coded and speakers coded by either in that interview. Turns longer than 40 words can split at sentence ends from 25 words, at commas, colons or semicolons from 40, or after 60 words. A tail shorter than 10 words stays attached.
- **Time overlap** counts when it reaches at least 30% of the fragment duration or 50% of the coding duration. Two coders can select different words within one fragment and still agree.
- **With a language model:** the next two are there only when {ui:modelUse.setting} is on for the study ([[coding-llm]]).
- **Third opinion:** click {ui:studyCoding.askModel} to send up to 150 differences as a pseudonymised package to a language model. It returns a YES/NO verdict with a short reason beside each difference; you still decide. The package has a reference; if the differences change before you paste the answer, the app reads it with the package's order, and skips a verdict about another code than the difference with that number.
- **Language model as second coder:** in {ui:coding.withModel}, read its reply as a coder to compare it here.
- **Merging:** overlapping passages of the same code become one passage (memos combined). The app compares two coders at a time.
- **A language model's round:** a passage merged with the other coder's leaves the model's layer, and the copy {ui:studyCoding.keep} gives the other coder is never in a layer. Undoing that round later never takes the other coder's work ([[coding-llm]]).
:::
