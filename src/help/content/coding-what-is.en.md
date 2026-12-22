---
title: What is coding?
category: coding
order: 10
summary: What qualitative coding is, why you do it and what this app does and does not cover.
keywords: qualitative coding, code, codebook, subcode, memo, inductive, deductive, theme, analysis, student
related: coding-in-editor, coding-codebook, coding-analysis, coding-qdpx
---

After a few interviews you quickly have dozens of pages of text. **Coding** means attaching short labels (*codes*) to pieces of text about the same topic. That gives your material structure and lets you compare what different participants said side by side.

## An example in five lines

Suppose you are studying workload among nurses. A participant says:

**P01:** *"In the first few months I often didn't know whether I was doing it right. Nobody really had time to look over my shoulder, because the shifts were packed. Luckily I could always talk things through with my colleague on the night shift. That really got me through it. Still, if it stays this busy, I don't know if I can keep doing this for years."*

When coding, you highlight a few sentences at a time and attach a code:

| Passage | Code |
|---|---|
| "In the first few months I often didn't know whether I was doing it right." | *Early uncertainty* |
| "Nobody really had time to look over my shoulder, because the shifts were packed." | *Lack of time* |
| "Luckily I could always talk things through with my colleague on the night shift. That really got me through it." | *Support from colleagues* |
| "Still, if it stays this busy, I don't know if I can keep doing this for years." | *Doubt about staying* |

One sentence can get several codes. After ten interviews you can read every passage coded *Support from colleagues* together and see where participants agree and differ.

::: beginner Codebook, subcodes, memos and themes
- **Codebook.** Your list of codes with a short description for each: when does a code apply, and when not?
- **Subcodes.** A code under a main code. Under *Workload*, for example, you might put *Lack of time* and *Paperwork*.
- **Memo.** A short note to yourself on a code or a single passage: what strikes you, or why you hesitated.
- **Themes.** Codes are your building blocks. Later you group related codes into broader *themes* that answer your research question.
:::

::: beginner Inductive and deductive coding
There are two ways to arrive at codes — and in practice you often combine them:

- **Inductive (open) coding:** you start with an empty codebook and create codes as you read, directly from what participants say.
- **Deductive coding:** you build a codebook beforehand from your research question or literature, and look for matching passages.
:::

## What this app does — and does not do

Polarity Transcribe covers the essentials of qualitative coding for small studies (such as a thesis with 5 to 20 interviews):

- A shared codebook per study with descriptions, colours, one level of subcodes and memos ([[coding-codebook]]).
- Coding in the transcript while listening to the recording ([[coding-in-editor]]).
- Help from a language model of your choice by copy and paste, where you review every proposal. This is off until you switch it on yourself ([[coding-llm]]).
- Coding with a second coder, computing agreement and Cohen's kappa, and settling differences ([[coding-two-coders]]).
- Reading passages per code, viewing a matrix, checking co-occurring codes and running queries ([[coding-analysis]]).

::: expert Deliberate limits
This app does not replace full QDA software such as ATLAS.ti, MAXQDA or NVivo. Network views, word clouds, deeper levels of subcodes, large teams on a server and automatic coding without review are deliberately left out. A language model codes whole fragments here (a turn, or one to three sentences); a smaller piece you code yourself ([[coding-llm#limits|Limits]]). If your project outgrows this, export your study as `.qdpx` and continue there ([[coding-qdpx]]).
:::
