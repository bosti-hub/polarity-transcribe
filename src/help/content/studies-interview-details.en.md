---
title: Interview details and participants
category: studies
order: 20
summary: Track details for each interview and manage participants and attributes in a table you can export as CSV.
keywords: interview details, participants, attributes, table, CSV, tags, notes, focus group, progress, date
related: studies-setup, check-progress, coding-analysis, export-study
---

For each interview you keep its key details (participant, date, interviewer, tags, notes and progress). In a study's {ui:library.tabParticipants} tab you manage all participant codes and their attributes in one table.

## Steps

### Filling in interview details

1. Open {ui:interview.title} on the setup screen (under {ui:setup.options}) or in the editor's right side panel.
2. Check {ui:interview.study} and {ui:interview.participants}. When you add an interview to a study, the app automatically creates a participant with the next code. For a focus group, click {ui:interview.addParticipantHint} to link more participants.
3. Adjust {ui:interview.date} (by default the recording file's date) and {ui:interview.interviewer} if needed.
4. Add {ui:interview.tags} with {Enter} or a comma, jot field notes under {ui:interview.notes}, and update {ui:interview.review} once the transcript is ready ([[check-progress]]). Everything saves automatically.

### Managing participants and attributes

1. Open your study and click the {ui:library.tabParticipants} tab.
2. Type a name for a new attribute (for example age group, role or site) and click {ui:library.addAttribute}. A new column appears in the table.
3. Click any cell to edit a {ui:library.code} or attribute value; it saves as soon as you press {Enter} or click away.
4. Click {ui:library.addParticipant} to add a participant manually if needed, or click an interview name in the {ui:library.tabInterviews} column to open that interview.
5. Click {ui:library.exportCsv} to save the entire table as CSV.

::: beginner Why pseudonymous participant codes?
Always use pseudonymous codes such as `P01`, `P02` in the participants table — never real names. Those codes appear throughout your transcripts, quote list, coding matrix and exports. Attributes such as age group or role make it easy to compare groups of participants later in {ui:library.tabAnalysis} ([[coding-analysis]]).
:::

::: expert Table and CSV details
- **No stray blank participants:** if you unlink an interview from a participant who only had a code (no attributes or notes) and is not linked to any other interview, the app removes that blank participant automatically. Participants with attributes stay.
- **Limit:** a study can hold up to 30 participant attributes. Click the cross next to a column header to remove an attribute.
- **CSV and analysis software:** the CSV includes the columns `Code`, all of your attributes and `Interviews`. Interview names and attribute values are pseudonymised with the study's and each interview's rules. When using {ui:studyExport.title}, participants and their attributes are also exported as case variables in the REFI-QDA project and optionally as {ui:studyExport.csv} ([[export-study]]).
:::
