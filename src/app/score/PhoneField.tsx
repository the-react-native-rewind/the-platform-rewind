"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { DIAL_COUNTRIES, dialCountry } from "@/lib/score/dialCodes";

export function PhoneField({
  iso,
  value,
  error,
  onIsoChange,
  onValueChange,
}: {
  iso: string;
  value: string;
  error?: string;
  onIsoChange: (iso: string) => void;
  onValueChange: (value: string) => void;
}) {
  const country = dialCountry(iso);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const root = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const listId = useId();
  const errorId = useId();

  const matches = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return DIAL_COUNTRIES;
    return DIAL_COUNTRIES.filter(
      (item) =>
        item.name.toLowerCase().includes(needle) ||
        item.iso.toLowerCase().includes(needle) ||
        item.dial.includes(needle.replace(/^\+/, "")),
    );
  }, [query]);

  useEffect(() => {
    if (!open) return;
    search.current?.focus();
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

  return (
    <div className="grid gap-1.5" ref={root}>
      <span className="text-[13px] text-[#9aa3b2]">Phone</span>
      <div className={`lead-phone${error ? " is-invalid" : ""}`}>
        <button
          type="button"
          className="lead-input lead-phone-code"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={listId}
          aria-label={`Country code, ${country.name} +${country.dial}`}
          onClick={() => {
            setQuery("");
            setOpen((current) => !current);
          }}
        >
          +{country.dial}
        </button>
        <input
          name="phone"
          type="tel"
          autoComplete="tel-national"
          inputMode="tel"
          className="lead-input"
          value={value}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          onChange={(event) => onValueChange(event.target.value)}
        />
        {open ? (
          <div className="lead-phone-menu">
            <input
              ref={search}
              className="lead-input"
              value={query}
              placeholder="Search country or code"
              aria-label="Search country or code"
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") event.preventDefault();
              }}
            />
            <ul id={listId} className="lead-phone-list" role="listbox" aria-label="Country calling codes">
              {matches.map((item) => (
                <li key={item.iso}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={item.iso === country.iso}
                    className={`lead-phone-option${item.iso === country.iso ? " is-on" : ""}`}
                    onClick={() => {
                      onIsoChange(item.iso);
                      setOpen(false);
                    }}
                  >
                    <span>{item.name}</span>
                    <span>+{item.dial}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
      {error ? (
        <p id={errorId} className="lead-error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
