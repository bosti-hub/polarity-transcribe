import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/store", () => ({
  useApp: (select: (state: { settings: { uiLanguage: "en" } }) => unknown) => select({ settings: { uiLanguage: "en" } }),
}));

import { FirstTime } from "./FirstTime";
import { InterviewLanguagePicker } from "./InterviewLanguagePicker";
import { Button, IconButton, Segmented, Switch, TooltipProvider } from "./ui";

/** Extract every `<button ...>` opening tag from rendered HTML. */
function buttonTags(html: string): string[] {
  return html.match(/<button\b[^>]*>/g) ?? [];
}

describe("shared button types inside forms", () => {
  it("renders Segmented and InterviewLanguagePicker options as type=button so they never submit a form", () => {
    const segHtml = renderToStaticMarkup(
      createElement(Segmented<string>, {
        value: "nl",
        onChange: () => {},
        options: [
          { value: "nl", label: "Dutch" },
          { value: "en", label: "English" },
        ],
      }),
    );
    const segButtons = buttonTags(segHtml);
    expect(segButtons.length).toBe(2);
    for (const tag of segButtons) expect(tag).toContain('type="button"');

    const pickerHtml = renderToStaticMarkup(
      createElement(InterviewLanguagePicker, { value: "nl", onChange: () => {} }),
    );
    const pickerButtons = buttonTags(pickerHtml);
    expect(pickerButtons.length).toBe(2);
    for (const tag of pickerButtons) expect(tag).toContain('type="button"');
  });

  it("defaults Button, IconButton, Switch and FirstTime dismiss buttons to type=button, while allowing explicit type=submit", () => {
    const html = renderToStaticMarkup(
      createElement(
        TooltipProvider,
        null,
        createElement(Button, null, "Cancel"),
        createElement(IconButton, { label: "Delete" }, "x"),
        createElement(Switch, { checked: true, onChange: () => {}, label: "Toggle" }),
        createElement(FirstTime, { id: "test-tip", text: "Tip" }),
      ),
    );
    const tags = buttonTags(html);
    expect(tags.length).toBe(4);
    for (const tag of tags) expect(tag).toContain('type="button"');

    const submitHtml = renderToStaticMarkup(
      createElement(
        TooltipProvider,
        null,
        createElement(Button, { type: "submit" }, "Save"),
        createElement(IconButton, { label: "Add", type: "submit" }, "+"),
      ),
    );
    const submitTags = buttonTags(submitHtml);
    expect(submitTags.length).toBe(2);
    for (const tag of submitTags) expect(tag).toContain('type="submit"');
  });
});
