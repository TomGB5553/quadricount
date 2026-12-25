"use client";

import { useState, type ComponentProps } from "react";

// An amount box that starts afresh each time you tap it: the old value turns
// into a greyed hint, so you just type the new one. No cursor to place, nothing
// to erase. Leave without typing and the old value is back.
export default function FreshInput({
  value,
  onValue,
  placeholder,
  onFocus,
  onBlur,
  ...rest
}: Omit<ComponentProps<"input">, "value" | "onChange"> & {
  value: string;
  onValue: (raw: string) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null); // null = not editing
  return (
    <input
      inputMode="decimal"
      {...rest}
      value={draft ?? value}
      placeholder={draft === "" && value ? value : placeholder}
      onFocus={(e) => {
        setDraft("");
        onFocus?.(e);
      }}
      onChange={(e) => {
        setDraft(e.target.value);
        onValue(e.target.value);
      }}
      onBlur={(e) => {
        setDraft(null);
        onBlur?.(e);
      }}
    />
  );
}
