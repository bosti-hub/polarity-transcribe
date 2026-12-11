// The keys the editor answers to, as the manual's Shortcuts page shows them. Keep this in step with
// the key handler in screens/Editor.tsx and the list in editor/panels.tsx (InfoPanel).
// "Mod" is ⌘ on a Mac and Ctrl elsewhere; an "A / B" entry lists alternatives.

import type { Language } from "@/lib/types";

export interface ShortcutGroup {
  title: Record<Language, string>;
  rows: { keys: string; text: Record<Language, string> }[];
}

export const SHORTCUT_GROUPS: ShortcutGroup[] = [
  {
    title: { nl: "Afspelen", en: "Playback" },
    rows: [
      { keys: "Esc / Mod+Space / ⏯", text: { nl: "Afspelen of pauzeren (met tekst geselecteerd ook de spatiebalk)", en: "Play or pause (with text selected, also the space bar)" } },
      { keys: "Alt+← / Alt+→", text: { nl: "3 seconden terug of vooruit", en: "3 seconds back or forward" } },
      { keys: "Alt+↓ / Alt+↑", text: { nl: "Langzamer of sneller afspelen (stappen van 0,1; op een Mac alleen met de cursor buiten de tekst)", en: "Play slower or faster (steps of 0.1; on a Mac only with the cursor outside the text)" } },
      { keys: "Mod+L", text: { nl: "Geselecteerde tekst herhalen", en: "Repeat the selected text" } },
    ],
  },
  {
    title: { nl: "Nakijken", en: "Checking" },
    rows: [
      { keys: "F8 / Shift+F8", text: { nl: "Volgend of vorig onzeker (geel) woord", en: "Next or previous uncertain (yellow) word" } },
      { keys: "Mod+Enter", text: { nl: "Het woord klopt: markering weghalen", en: "The word is right: remove the marking" } },
      { keys: "Mod+Shift+Enter", text: { nl: "Gecontroleerd tot hier", en: "Checked up to here" } },
      { keys: "Enter", text: { nl: "Beurt splitsen op de cursor", en: "Split the turn at the cursor" } },
      { keys: "Backspace", text: { nl: "Aan het begin van een beurt: samenvoegen met de vorige", en: "At the start of a turn: merge with the previous one" } },
      { keys: "Mod+1 … Mod+9 / F1 … F6", text: { nl: "Notatie invoegen (de eerste, tweede, … uit het paneel Notaties)", en: "Insert an annotation (the first, second, … from the Annotations panel)" } },
    ],
  },
  {
    title: { nl: "Zoeken, citaten en bewaren", en: "Find, quotes and saving" },
    rows: [
      { keys: "Mod+F / Mod+H", text: { nl: "Zoeken en vervangen", en: "Find and replace" } },
      { keys: "Mod+U", text: { nl: "Selectie als citaat bewaren", en: "Save the selection as a quote" } },
      { keys: "Mod+S", text: { nl: "Nu opslaan (de app bewaart ook zelf automatisch)", en: "Save now (the app also saves by itself)" } },
      { keys: "Mod+Z / Mod+Shift+Z", text: { nl: "Ongedaan maken of opnieuw", en: "Undo or redo" } },
    ],
  },
];
