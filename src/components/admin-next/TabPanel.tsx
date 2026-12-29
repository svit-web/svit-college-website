import { useState, type ReactNode } from "react";

/**
 * One tab's content. It is loaded when the tab is first opened and then only hidden, so text that
 * was typed but not saved is still there when the admin comes back to the tab.
 */
export function TabPanel({ active, children }: { active: boolean; children: ReactNode }) {
  const [opened, setOpened] = useState(active);
  if (active && !opened) setOpened(true);
  return opened || active ? <div hidden={!active}>{children}</div> : null;
}
