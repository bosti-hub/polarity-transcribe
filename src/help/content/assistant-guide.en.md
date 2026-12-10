---
title: Let an AI assistant help you
category: assistant
order: 10
summary: Give the manual to Claude, ChatGPT, Copilot or Gemini, so it can guide you through the app and help when something does not work.
keywords: AI assistant, assistant, chatbot, Claude, ChatGPT, Copilot, Gemini, Gem, project, manual, help, problem, question, markdown, CLAUDE.md
related: ref-troubleshooting, coding-llm, privacy-pseudonyms
---

An AI assistant such as Claude, ChatGPT, Copilot or Gemini can guide you through the app step by step, or help think when something does not work. On its own it does not know Polarity Transcribe, and then it guesses at buttons that do not exist. So give it the manual first: the app saves it as one file, with the same text as here in Help.

{{guide}}

## Steps

1. Click {ui:help.saveGuide} above (or on the first page of Help) and choose where the file goes. It is a Markdown file (`.md`) in the app's language, with your version of the app and a short instruction for the assistant at the top.
2. Give the file to your assistant:
   - **Claude:** make a project and add the file to the project's knowledge. Every chat in that project then knows the manual.
   - **ChatGPT:** make a project and add the file to it.
   - **Gemini:** make a Gem and add the file as knowledge.
   - **Copilot:** attach the file to your first message.
3. Ask your question, for example *How do I code my second interview with the codebook?* or *The app says the answer belongs to another interview. What now?*

When your service cannot make projects, attach the file to the first message of a new chat. Better not paste the text: it is too long for most message boxes.

## What the assistant does and does not know

- It knows what is in this manual, for your version of the app. Save the file again after an update.
- It cannot see your screen, your interviews or your settings. Say what you see, or copy a message word for word.
- The file asks it not to make anything up: when something is not in the manual, it should say so. When its explanation does not match what you see, look in Help in the app.

## Code in another chat

Do not paste a package from {ui:model.title} in the project with the manual, but in a new chat outside it ([[coding-llm]]). Otherwise the model reads the manual too, and that can colour its coding. The file also asks the assistant to suggest this.

::: privacy What you share
The file holds only the text of this manual, the app's version and whether you use Windows or macOS: no interviews, names, projects or settings. When the assistant asks for a piece of transcript to understand a problem, share only a short piece you pseudonymised first ([[privacy-pseudonyms]]), and only use a chat service your institution allows.
:::

::: expert An assistant that works in a folder
When you work with an assistant that reads files from a folder, such as Claude Code or Antigravity, put the file in that folder and ask it to read it.
:::
