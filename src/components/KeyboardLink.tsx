"use client";

import Link from "next/link";
import type { ComponentProps, MouseEvent } from "react";

// A link to a page that starts with a text field, keyboard already open.
//
// iPhones only open the keyboard when a field is focused during the tap itself;
// the next page's autoFocus comes too late. So the tap focuses an invisible
// stand-in field, which opens the keyboard, and it stays open when the page's
// own autoFocus field takes over.
//
// `prefetch` loads the whole page ahead of the tap, so page and keyboard appear
// together. If the tap comes first, the page's loading screen shows above the
// keyboard: it should look like the page, not be a full-screen loader.
export default function KeyboardLink(props: ComponentProps<typeof Link>) {
  return (
    <Link
      prefetch
      {...props}
      onClick={(e) => {
        props.onClick?.(e);
        if (!e.defaultPrevented) openKeyboard(e);
      }}
    />
  );
}

function openKeyboard(e: MouseEvent) {
  // Opening in a new tab: this page stays, so leave its focus alone.
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const input = document.createElement("input");
  input.setAttribute("aria-hidden", "true");
  input.tabIndex = -1;
  input.autocomplete = "off";
  // 16px text: anything smaller makes iPhones zoom in
  input.style.cssText =
    "position:fixed;top:0;left:0;width:1px;height:1px;padding:0;border:0;opacity:0;font-size:16px;pointer-events:none";
  // Gone as soon as the real field takes over, or if the page never loads.
  const giveUp = setTimeout(() => input.remove(), 10_000);
  input.addEventListener(
    "blur",
    () => {
      clearTimeout(giveUp);
      setTimeout(() => input.remove());
    },
    { once: true },
  );
  document.body.append(input);
  input.focus({ preventScroll: true });
}
