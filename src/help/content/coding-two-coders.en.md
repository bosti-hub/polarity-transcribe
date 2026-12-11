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
3. One coder clicks {ui:studyCoding.exportWork} (at the top of {ui:library.tabCodes}, {ui:library.tabAnalysis} or {ui:library.tabCoders}) and sends the `.qdpx` file via an approved channel.
4. The other opens {ui:library.tabCoders}, clicks {ui:qdpxImport.button}, picks the file and keeps the separate-coders box ticked.
5. Choose the two coders at the top of {ui:library.tabCoders}. You see agreement per code and overall, followed by the differences.
6. Click any difference to open it in the editor and choose {ui:studyCoding.keep} (both coders get the code on that fragment) or {ui:studyCoding.drop} (the code is removed there).
7. Done? Click {ui:studyCoding.mergeButton}, adjust {ui:studyCoding.mergeName} if needed and click {ui:studyCoding.mergeRun}.

::: beginner What do the three numbers mean?
- **{ui:studyCoding.agreement}:** the share of fragments with the same choice (coded or not).
- **{ui:studyCoding.kappa}:** agreement corrected for chance. From about 0.6 upward is usually treated as sufficient.
- **{ui:studyCoding.positive}:** how often a fragment coded by one coder was coded by the other too. For rare codes this gives a clearer picture than raw agreement.
:::

::: expert Fragments, language model and merging
- **Per fragment:** the app compares per turn (or ~60-word pieces for long turns), so small differences in selection edges do not count as disagreement. Only interviews coded by both count, and in them only the fragments of speakers that one of you coded somewhere in that interview: the interviewer's questions nobody codes would otherwise all count as agreement, and make agreement and kappa look better than they are.
- **Third opinion:** click {ui:studyCoding.askModel} to send up to 150 differences as a pseudonymised package to a language model. It returns a YES/NO verdict with a short reason beside each difference; you still decide. The package has a reference; if the differences change before you paste the answer, the app reads it with the package's order, and skips a verdict about another code than the difference with that number.
- **Language model as second coder:** in {ui:coding.withModel}, read its reply as a coder ([[coding-llm]]) to compare it here.
- **Merging:** overlapping passages of the same code become one passage (memos combined). The app compares two coders at a time.
- **A language model's round:** a passage merged with the other coder's leaves the model's layer, and the copy {ui:studyCoding.keep} gives the other coder is never in a layer. Undoing that round later never takes the other coder's work ([[coding-llm]]).
:::
