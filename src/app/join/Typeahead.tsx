"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";

export function Typeahead({
  label,
  value,
  onChange,
  options,
  error,
  placeholder,
  autoFocus,
  autoComplete,
  allowCustom = true,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: string[];
  error?: string;
  placeholder?: string;
  autoFocus?: boolean;
  autoComplete?: string;
  allowCustom?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const listId = useId();
  const errorId = useId();

  const matches = useMemo(() => options.slice(0, 40), [options]);

  const custom =
    allowCustom && value.trim() && !options.some((item) => item.toLowerCase() === value.trim().toLowerCase())
      ? value.trim()
      : null;

  useEffect(() => {
    if (!open) return;
    function onPointer(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function pick(next: string) {
    onChange(next);
    setOpen(false);
  }

  return (
    <div className="lead-combo" ref={root}>
      <label className="grid gap-1.5">
        <span className="text-[13px] text-[#9aa3b2]">{label}</span>
        <span className="lead-combo-field">
          <input
            className={`lead-input${error ? " is-invalid" : ""}`}
            value={value}
            placeholder={placeholder}
            autoFocus={autoFocus}
            autoComplete={autoComplete ?? "off"}
            role="combobox"
            aria-expanded={open}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            onClick={() => setOpen(true)}
            onChange={(event) => {
              onChange(event.target.value);
              setOpen(true);
            }}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown") {
                event.preventDefault();
                setOpen(true);
                return;
              }
              if (event.key === "Enter" && open && (matches[0] || custom)) {
                event.preventDefault();
                pick(matches[0] ?? custom!);
              }
            }}
          />
          {open && (matches.length > 0 || custom) ? (
            <ul id={listId} className="lead-combo-list" role="listbox" aria-label={label}>
              {custom ? (
                <li>
                  <button type="button" role="option" aria-selected={false} className="lead-combo-option" onClick={() => pick(custom)}>
                    Use “{custom}”
                  </button>
                </li>
              ) : null}
              {matches.map((item) => (
                <li key={item}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={item === value}
                    className={`lead-combo-option${item === value ? " is-on" : ""}`}
                    onClick={() => pick(item)}
                  >
                    {item}
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </span>
      </label>
      {error ? (
        <p id={errorId} className="lead-error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
