import { useNavigate } from "@tanstack/react-router";
import { type KeyboardEvent, type MouseEvent, useRef } from "react";

import { isSidebarNestedLinkClick } from "../../components/Sidebar.logic";
import { readCodeDeskMode } from "../data/profileStore";

// A click waits this long for a second one, so a double-click still renames the open thread.
const DOUBLE_CLICK_MS = 250;

/**
 * In CodeDesk, a plain click or Enter on the thread already open closes it, back to the scene, as
 * its window's Close does. Returns whether it handled the event, so the caller stops there.
 * Classic is untouched.
 */
export function useCloseOpenThread() {
  const navigate = useNavigate();
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null);
  return (event: MouseEvent | KeyboardEvent, open: boolean) => {
    if (!open || readCodeDeskMode() !== "codedesk") return false;
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return false;
    if ("button" in event && event.button !== 0) return false;
    if (isSidebarNestedLinkClick(event.target)) return false;
    event.preventDefault();
    if (pending.current !== null) clearTimeout(pending.current);
    pending.current = null;
    if (!("button" in event)) {
      void navigate({ to: "/" });
      return true;
    }
    if (event.detail > 1) return true;
    pending.current = setTimeout(() => {
      pending.current = null;
      void navigate({ to: "/" });
    }, DOUBLE_CLICK_MS);
    return true;
  };
}
