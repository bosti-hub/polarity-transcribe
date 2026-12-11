---
title: Analysis: matrix, co-occurrence and queries
category: coding
order: 60
summary: View all coded passages of a study, compare them in a matrix, search for patterns and export to CSV.
keywords: analysis, passages, matrix, co-occurrence, together, query, overview, CSV, attribute, subcodes
related: coding-what-is, coding-codebook, studies-interview-details, coding-qdpx
---

The {ui:library.tabAnalysis} tab brings all coding work in your study together. Read passages by code, compare interviews or participant groups, and search for combinations of codes.

## The five views

Open your study in the sidebar and click {ui:library.tabAnalysis}. Switch between five views at the top:

1. **{ui:coding.viewPassages}.** Every coded passage in the study, grouped by code. Filter by one code or {ui:coding.allCodes}; for a main code you can tick {ui:studyCoding.includeSubcodes}. Click any passage to open that interview at that moment.
2. **{ui:coding.viewMatrix}.** How often each code occurs, {ui:studyCoding.perInterview} or grouped by any participant attribute from {ui:library.tabParticipants} ([[studies-interview-details]]). Click any number to jump straight to those passages. Grouped by an attribute, a group interview is in the column of each of its participants (a focus group with a woman and a man under both), so the columns can add up to more than {ui:coding.total}, which counts each passage once.
3. **{ui:studyCoding.together}.** Code by code: how often do two codes overlap on the same passages? The diagonal shows each code's own count. Click a number to view those overlapping passages.
4. **{ui:studyCoding.query}.** Combine conditions: a code under {ui:studyCoding.passagesWith} (optionally {ui:studyCoding.includeSubcodes}), under {ui:studyCoding.andCode} {ui:studyCoding.with} or {ui:studyCoding.without} a second code, filtering by {ui:studyCoding.participants} or a word under {ui:studyCoding.containing} (searches passage and memo).
5. **{ui:studyCoding.overview}.** Bars showing how many passages each code has and how many interviews it appears in, optionally split with {ui:studyCoding.splitBy}. Click a bar for its passages.

::: warning A count is not evidence
How often a code occurs says nothing on its own about how important a theme is. One participant may raise the same point six times, while a key insight is stated once. Always click through the numbers and read the passages.
:::

::: beginner A good way to start
Start in {ui:coding.viewPassages} by reading every passage for one code together and jotting notes in that code's memo ([[coding-codebook]]). Then check {ui:studyCoding.overview} to tell widely shared themes from one-off remarks.
:::

::: expert Exporting, pseudonyms and several coders
- **Matrix:** {ui:coding.exportMatrix} (in {ui:coding.viewMatrix}) saves the matrix as {ui:coding.matrixXlsx}, {ui:coding.matrixDocx}, {ui:coding.matrixMd} or {ui:coding.matrixCsv}, with the same totals as on screen. In Excel and Word the cells get the same colour as in the app; CSV and Markdown cannot hold colours.
- **CSV:** export the passages via {ui:coding.exportRows} (in {ui:coding.viewPassages} and {ui:studyCoding.query}). Times are written as h:mm:ss (`0:25:10`), so Excel reads them as times; with {ui:export.anonymize} on, the code names are pseudonymised too.
- **Pseudonymisation:** {ui:export.anonymize} is on by default at the top whenever rules exist, including for exports. In the matrix files the code names and the groups are pseudonymised too, with the study's rules and those of every interview.
- **Several coders:** pick {ui:studyCoding.allCoders} or a single coder at the top. Overlapping passages of the same code by two coders count once, not twice.
:::
