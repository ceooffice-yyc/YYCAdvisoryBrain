// The theme on screen, as React state: { pref: 'auto' | 'light' | 'dark', theme: 'light' | 'dark' }. Updates when it is switched or the device changes (on Auto).
import { useSyncExternalStore } from "react";
import { snapshot, subscribe } from "./theme.js";

export function useTheme() {
  const s = useSyncExternalStore(subscribe, snapshot, () => "auto|light");
  const [pref, theme] = s.split("|");
  return { pref, theme };
}
