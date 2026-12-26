"use client";

// Typed editor for the per-table `metadata` (and other jsonb) columns, per ADR
// 0003: content stays in JSON, but nobody hand-writes it. Each key becomes an
// input matched to its value's type; a JSON toggle exposes the raw document.
// Collapsed by default — most records need none of it.

import { useState } from "react";
import { Braces, ChevronDown, Plus, X } from "lucide-react";
import { MediaUploader } from "./MediaUploader";
import type { Json } from "@/integrations/supabase/types";

export type JsonValue =
  string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };
export type JsonObject = { [key: string]: JsonValue };

/** Shown when Save is pressed while the JSON view holds text that isn't valid JSON. */
export const INVALID_JSON_MESSAGE =
  "Not saved: Additional Fields has invalid JSON. Open its JSON view, fix the highlighted error, then save again.";

/**
 * A jsonb value from the database as the editor's JsonValue. The generated
 * Json type allows `undefined` object values, which never occur in data read
 * from Postgres; any such key is dropped.
 */
export function fromDbJson(value: Json | undefined): JsonValue {
  if (Array.isArray(value)) return value.map(fromDbJson);
  if (value !== null && typeof value === "object") {
    const out: JsonObject = {};
    for (const [key, item] of Object.entries(value)) {
      if (item !== undefined) out[key] = fromDbJson(item);
    }
    return out;
  }
  return value ?? null;
}

const inputClass =
  "w-full rounded border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-crimson focus:outline-none focus:ring-1 focus:ring-crimson/50";

// Terse keys used in existing content whose humanized form would mean nothing
// to a non-technical admin.
const KEY_LABELS: Record<string, string> = {
  n: "Step Number",
  q: "Question",
  a: "Answer",
  desc: "Description",
  url: "Link (URL)",
  srNo: "Serial Number",
};

const UNDERSCORE_REGEX = /_/g;
const CAMEL_CASE_BOUNDARY_REGEX = /([a-z0-9])([A-Z])/g;
const WORD_START_REGEX = /\b\w/g;

function humanizeKey(key: string): string {
  if (KEY_LABELS[key]) return KEY_LABELS[key];
  return key
    .replace(UNDERSCORE_REGEX, " ")
    .replace(CAMEL_CASE_BOUNDARY_REGEX, "$1 $2")
    .replace(WORD_START_REGEX, (c) => c.toUpperCase());
}

function isJsonObject(value: JsonValue): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function safeParse(text: string): { ok: true; value: JsonValue } | { ok: false; error: string } {
  try {
    return { ok: true, value: JSON.parse(text) as JsonValue };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

function isLongText(value: string): boolean {
  return value.length > 80 || value.includes("\n");
}

// Optional titled sections for the top level of the form view (used by the
// dedicated pages-singleton editors, where each metadata key is a section of
// the public page rather than an "additional" field).
export interface MetadataEditorGroup {
  title: string;
  description?: string;
  keys: string[];
  /** Nested object keys left out of the form view for a single-key section, kept on save. */
  hiddenFields?: string[];
}

export function shiftOpenIndexes(
  prev: Record<number, boolean>,
  removedIndex: number,
): Record<number, boolean> {
  const next: Record<number, boolean> = {};
  for (const [k, v] of Object.entries(prev)) {
    const idx = Number(k);
    if (!v || idx === removedIndex) continue;
    next[idx > removedIndex ? idx - 1 : idx] = true;
  }
  return next;
}

export function AdminAccordionSection({
  title,
  description,
  badge,
  open,
  onToggle,
  headerRight,
  variant = "section",
  index,
  children,
}: {
  title: string;
  description?: string;
  badge?: string;
  open: boolean;
  onToggle: () => void;
  headerRight?: React.ReactNode;
  variant?: "section" | "subsection";
  /** Optional 0-based position; when set, sections alternate between navy and crimson accents. */
  index?: number;
  children: React.ReactNode;
}) {
  const isSub = variant === "subsection";
  const hasTone = index !== undefined;
  const isCrimson = hasTone && index % 2 === 1;

  const containerTone = hasTone
    ? isCrimson
      ? `border-crimson/20 border-l-crimson bg-white ${isSub ? "border-l-[3px]" : "border-l-4"}`
      : `border-navy/20 border-l-navy bg-white ${isSub ? "border-l-[3px]" : "border-l-4"}`
    : `border-slate-200 ${isSub ? "bg-slate-50/40" : "bg-white"}`;

  const headerTone = hasTone
    ? isCrimson
      ? "bg-crimson/[0.04] hover:bg-crimson/[0.08]"
      : "bg-navy/[0.04] hover:bg-navy/[0.08]"
    : isSub
      ? "bg-slate-50/70 hover:bg-slate-100/70"
      : "hover:bg-slate-50/80";

  const titleTone = hasTone && isCrimson ? "text-crimson" : "text-navy";
  const badgeTone = hasTone
    ? isCrimson
      ? "bg-crimson/10 text-crimson"
      : "bg-navy/10 text-navy"
    : "bg-slate-100 text-slate-600";
  const bodyBorder = hasTone
    ? isCrimson
      ? "border-crimson/15"
      : "border-navy/15"
    : "border-slate-200";
  const chevronTone = hasTone ? (isCrimson ? "text-crimson/70" : "text-navy/70") : "text-slate-400";

  return (
    <section className={`overflow-hidden rounded-lg border ${containerTone}`}>
      <div className={`flex items-center gap-2 transition ${headerTone}`}>
        <button
          type="button"
          aria-expanded={open}
          onClick={onToggle}
          className={`flex min-w-0 flex-1 items-center justify-between gap-3 text-left ${
            isSub ? "px-3 py-2" : "px-4 py-3"
          }`}
        >
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h4
                className={`font-bold uppercase tracking-wider ${titleTone} ${
                  isSub ? "text-[11px]" : "text-xs"
                }`}
              >
                {title}
              </h4>
              {badge && (
                <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${badgeTone}`}>
                  {badge}
                </span>
              )}
            </div>
            {description && <p className="mt-0.5 text-[11px] text-slate-500">{description}</p>}
          </div>
          <ChevronDown
            className={`h-4 w-4 shrink-0 transition-transform duration-200 ${chevronTone} ${open ? "rotate-180" : ""}`}
          />
        </button>
        {headerRight && <div className="pr-2.5">{headerRight}</div>}
      </div>
      {open && (
        <div
          className={`border-t bg-white ${bodyBorder} ${
            isSub ? "space-y-2.5 p-3" : "space-y-3 p-4"
          }`}
        >
          {children}
        </div>
      )}
    </section>
  );
}

// A blank value shaped like `sample` (object → object of blanks, else "").
function blankLike(sample: JsonValue): JsonValue {
  if (isJsonObject(sample)) {
    const out: JsonObject = {};
    for (const [k, v] of Object.entries(sample)) {
      out[k] = isJsonObject(v)
        ? blankLike(v)
        : typeof v === "number"
          ? null
          : typeof v === "boolean"
            ? false
            : "";
    }
    return out;
  }
  return "";
}

// Raw-JSON escape hatch for values nested too deeply for the form editor
// (depth >= 3): keeps deeply nested shapes editable without more boxes.
function MiniJsonEditor({
  value,
  onChange,
}: {
  value: JsonValue;
  onChange: (next: JsonValue) => void;
}) {
  const [text, setText] = useState(() => JSON.stringify(value ?? null, null, 2));
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="space-y-1">
      <textarea
        value={text}
        spellCheck={false}
        rows={4}
        onChange={(e) => {
          setText(e.target.value);
          const parsed = safeParse(e.target.value);
          if (parsed.ok) {
            setError(null);
            onChange(parsed.value);
          } else {
            setError(parsed.error);
          }
        }}
        className="w-full rounded border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-crimson focus:outline-none"
      />
      {error && <p className="text-[11px] font-medium text-rose-600">Invalid JSON — {error}</p>}
    </div>
  );
}

function valueBadge(val: JsonValue): string | undefined {
  if (Array.isArray(val)) return `${val.length} ${val.length === 1 ? "item" : "items"}`;
  if (isJsonObject(val)) {
    const count = Object.keys(val).length;
    return `${count} ${count === 1 ? "field" : "fields"}`;
  }
  return undefined;
}

const PREVIEW_KEYS = ["title", "name", "label", "year", "platform", "body", "q", "n"];

// Optional keys to always surface in order on array item objects even if missing in older DB rows.
const ARRAY_ITEM_EXPECTED_KEYS: Record<string, string[]> = {
  milestones: ["year", "title", "milestone"],
};

function itemPreviewTitle(item: JsonObject, index: number): string {
  const year = typeof item.year === "string" ? item.year.trim() : "";
  const title = typeof item.title === "string" ? item.title.trim() : "";
  if (year && title) {
    const clean = title.length > 36 ? `${title.slice(0, 36)}…` : title;
    return `Item ${index + 1} — ${year} — ${clean}`;
  }
  for (const key of PREVIEW_KEYS) {
    const v = item[key];
    if (typeof v === "string" && v.trim()) {
      const clean = v.trim();
      return `Item ${index + 1} — ${clean.length > 42 ? `${clean.slice(0, 42)}…` : clean}`;
    }
  }
  return `Item ${index + 1}`;
}

function ObjectEditor({
  value,
  onChange,
  depth,
  expectedKeys,
}: {
  value: JsonObject;
  onChange: (next: JsonObject) => void;
  depth: number;
  expectedKeys?: string[];
}) {
  const [newKey, setNewKey] = useState("");
  const [openSubs, setOpenSubs] = useState<Record<string, boolean>>({});

  const addKey = () => {
    const key = newKey.trim();
    if (!key || key in value) return;
    onChange({ ...value, [key]: "" });
    setNewKey("");
  };

  const keys = expectedKeys
    ? [...expectedKeys, ...Object.keys(value).filter((k) => !expectedKeys.includes(k))]
    : Object.keys(value);

  let subSectionCount = 0;

  return (
    <div className="space-y-3">
      {keys.map((key) => {
        const fieldValue = key in value ? value[key] : "";
        const removeBtn = (
          <button
            type="button"
            title={`Remove ${key}`}
            onClick={() => {
              const copy = { ...value };
              delete copy[key];
              onChange(copy);
            }}
            className="text-slate-300 hover:text-rose-500"
          >
            <X className="h-3 w-3" />
          </button>
        );

        if (isJsonObject(fieldValue) || Array.isArray(fieldValue)) {
          const subIndex = subSectionCount++;
          return (
            <AdminAccordionSection
              key={key}
              variant="subsection"
              index={subIndex}
              title={humanizeKey(key)}
              badge={valueBadge(fieldValue)}
              open={!!openSubs[key]}
              onToggle={() => setOpenSubs((prev) => ({ ...prev, [key]: !prev[key] }))}
              headerRight={removeBtn}
            >
              <ValueEditor
                value={fieldValue}
                onChange={(next) => onChange({ ...value, [key]: next })}
                depth={depth}
                fieldKey={key}
              />
            </AdminAccordionSection>
          );
        }

        return (
          <div key={key} className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <label className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                {humanizeKey(key)}
              </label>
              {removeBtn}
            </div>
            <ValueEditor
              value={fieldValue}
              onChange={(next) => onChange({ ...value, [key]: next })}
              depth={depth}
              fieldKey={key}
            />
          </div>
        );
      })}

      <div className="flex gap-1.5">
        <input
          type="text"
          placeholder="new field name"
          value={newKey}
          onChange={(e) => setNewKey(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addKey();
            }
          }}
          className={`${inputClass} text-xs`}
        />
        <button
          type="button"
          onClick={addKey}
          className="flex shrink-0 items-center gap-1 rounded border border-slate-200 px-2 py-1.5 text-xs font-semibold text-slate-600 hover:border-crimson hover:text-crimson transition"
        >
          <Plus className="h-3 w-3" />
          Add field
        </button>
      </div>
    </div>
  );
}

function ArrayEditor({
  value,
  onChange,
  depth,
  fieldKey,
}: {
  value: JsonValue[];
  onChange: (next: JsonValue[]) => void;
  depth: number;
  fieldKey?: string;
}) {
  const [openItems, setOpenItems] = useState<Record<number, boolean>>({});
  const expectedKeys = fieldKey ? ARRAY_ITEM_EXPECTED_KEYS[fieldKey] : undefined;
  const objectSample = value.find((v) => isJsonObject(v));
  const sample: JsonValue = objectSample ?? value[0] ?? "";

  return (
    <div className="space-y-2">
      {value.map((item, i) => {
        const removeBtn = (
          <button
            type="button"
            title="Remove item"
            onClick={() => {
              setOpenItems((prev) => shiftOpenIndexes(prev, i));
              onChange(value.filter((_, j) => j !== i));
            }}
            className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-500"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        );

        if (isJsonObject(item)) {
          return (
            <AdminAccordionSection
              key={i}
              variant="subsection"
              index={i}
              title={itemPreviewTitle(item, i)}
              open={!!openItems[i]}
              onToggle={() => setOpenItems((prev) => ({ ...prev, [i]: !prev[i] }))}
              headerRight={removeBtn}
            >
              <ObjectEditor
                value={item}
                onChange={(next) => {
                  const copy = [...value];
                  copy[i] = next;
                  onChange(copy);
                }}
                depth={depth + 1}
                expectedKeys={expectedKeys}
              />
            </AdminAccordionSection>
          );
        }

        return (
          <div key={i} className="flex items-start gap-1.5">
            <div className="min-w-0 flex-1">
              <ValueEditor
                value={item}
                onChange={(next) => {
                  const copy = [...value];
                  copy[i] = next;
                  onChange(copy);
                }}
                depth={depth}
              />
            </div>
            <div className="mt-0.5">{removeBtn}</div>
          </div>
        );
      })}

      <button
        type="button"
        onClick={() => {
          setOpenItems((prev) => ({ ...prev, [value.length]: true }));
          const nextBlank = blankLike(sample);
          if (expectedKeys && isJsonObject(nextBlank)) {
            for (const k of expectedKeys) {
              if (!(k in nextBlank)) nextBlank[k] = "";
            }
          }
          onChange([...value, nextBlank]);
        }}
        className="flex items-center gap-1.5 rounded border border-dashed border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-500 hover:border-crimson hover:text-crimson transition"
      >
        <Plus className="h-3 w-3" />
        Add item
      </button>
    </div>
  );
}

// Keys that hold a document link (e.g. accreditation.relatedDocuments[].fileUrl)
// get a file uploader instead of a bare text box, so admins can attach a PDF.
const FILE_URL_KEY_REGEX = /(file|document|pdf)Url$/i;

function ValueEditor({
  value,
  onChange,
  depth,
  fieldKey,
}: {
  value: JsonValue;
  onChange: (next: JsonValue) => void;
  depth: number;
  fieldKey?: string;
}) {
  if (
    fieldKey &&
    FILE_URL_KEY_REGEX.test(fieldKey) &&
    (typeof value === "string" || value === null)
  ) {
    return (
      <MediaUploader
        type="file"
        value={typeof value === "string" ? value : ""}
        onChange={(url) => onChange(url || null)}
      />
    );
  }

  if (isJsonObject(value) && depth >= 3) {
    return <MiniJsonEditor value={value} onChange={onChange} />;
  }

  if (value === null || value === undefined) {
    return (
      <input
        type="text"
        value=""
        placeholder="(empty)"
        onChange={(e) => onChange(e.target.value === "" ? null : e.target.value)}
        className={inputClass}
      />
    );
  }

  if (typeof value === "boolean") {
    return (
      <label className="flex items-center gap-2 text-sm text-slate-600">
        <input
          type="checkbox"
          checked={value}
          onChange={(e) => onChange(e.target.checked)}
          className="h-4 w-4 rounded border-slate-200 bg-white text-crimson focus:ring-crimson"
        />
        <span>On</span>
      </label>
    );
  }

  if (typeof value === "number") {
    return (
      <input
        type="number"
        value={value}
        onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}
        className={inputClass}
      />
    );
  }

  if (typeof value === "string") {
    if (isLongText(value)) {
      return (
        <textarea
          value={value}
          rows={3}
          onChange={(e) => onChange(e.target.value)}
          className={inputClass}
        />
      );
    }
    return (
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={inputClass}
      />
    );
  }

  if (Array.isArray(value)) {
    return <ArrayEditor value={value} onChange={onChange} depth={depth} fieldKey={fieldKey} />;
  }

  return <ObjectEditor value={value} onChange={onChange} depth={depth + 1} />;
}

/** A metadata key holding a list of short texts, edited as its own form field. */
export function MetadataListField({
  label,
  helpText,
  value,
  onChange,
}: {
  label: string;
  helpText?: string;
  value: JsonValue;
  onChange: (next: string[]) => void;
}) {
  const items = Array.isArray(value) ? value : [];

  return (
    <div className="space-y-1.5">
      <label className="text-xs font-semibold uppercase tracking-wider text-slate-900">
        {label}
      </label>
      {helpText && <p className="text-xs text-slate-500">{helpText}</p>}
      <ArrayEditor value={items} onChange={(next) => onChange(next as string[])} depth={0} />
    </div>
  );
}

export function MetadataEditor({
  value,
  onChange,
  defaultOpen = false,
  groups,
  omitKeys = [],
  startIndex = 0,
}: {
  value: JsonValue;
  onChange: (next: JsonValue) => void;
  defaultOpen?: boolean;
  groups?: MetadataEditorGroup[];
  /** Keys with their own form field: left out of the form view, kept on save. */
  omitKeys?: string[];
  /** Starting index for alternating section colors (e.g. 1 when preceded by a separate section). */
  startIndex?: number;
}) {
  // `value` is an object, except while the user is mid-edit in the JSON view
  // with unparseable text — then it's that raw string, kept so the draft
  // survives re-renders (save is blocked until the JSON parses).
  const parsedFromString = typeof value === "string" ? safeParse(value) : null;
  const objectValue: JsonObject = parsedFromString
    ? parsedFromString.ok && isJsonObject(parsedFromString.value)
      ? parsedFromString.value
      : {}
    : isJsonObject(value)
      ? value
      : {};

  const [open, setOpen] = useState(defaultOpen);
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({});
  const [mode, setMode] = useState<"form" | "json">(
    parsedFromString && !parsedFromString.ok ? "json" : "form",
  );
  const [rawText, setRawText] = useState(
    typeof value === "string" ? value : JSON.stringify(objectValue, null, 2),
  );
  const [parseError, setParseError] = useState<string | null>(null);

  const formValue: JsonObject = {};
  const omitted: JsonObject = {};
  for (const [k, v] of Object.entries(objectValue)) {
    (omitKeys.includes(k) ? omitted : formValue)[k] = v;
  }
  const keyCount = Object.keys(formValue).length;

  const groupedKeys = new Set((groups ?? []).flatMap((g) => g.keys));
  const ungroupedKeys = Object.keys(objectValue).filter(
    (k) => !groupedKeys.has(k) && !omitKeys.includes(k),
  );

  const sectionBadge = (keys: string[], hiddenFields?: string[]): string | undefined => {
    if (keys.length === 1 && keys[0] in objectValue) {
      const val = objectValue[keys[0]];
      if (Array.isArray(val)) return `${val.length} ${val.length === 1 ? "item" : "items"}`;
      if (isJsonObject(val)) {
        const count = hiddenFields?.length
          ? Object.keys(val).filter((k) => !hiddenFields.includes(k)).length
          : Object.keys(val).length;
        return `${count} ${count === 1 ? "field" : "fields"}`;
      }
      return undefined;
    }
    const present = keys.filter((k) => k in objectValue).length;
    return `${present} ${present === 1 ? "field" : "fields"}`;
  };

  // Renders one titled accordion section for a subset of keys. Removing a key inside
  // the subset must remove it from the whole object, so the merge deletes
  // every key of the subset before re-adding what the section now holds.
  const renderSection = (
    title: string,
    description: string | undefined,
    keys: string[],
    index: number,
    hiddenFields?: string[],
  ) => {
    const subset: JsonObject = {};
    for (const key of keys) if (key in objectValue) subset[key] = objectValue[key];
    const mergeSection = (next: JsonObject) => {
      const merged: JsonObject = {};
      for (const [k, v] of Object.entries(objectValue)) if (!keys.includes(k)) merged[k] = v;
      onChange({ ...merged, ...next });
    };
    const isSectionOpen = !!openSections[title];
    const singleVal =
      keys.length === 1 && keys[0] in objectValue ? objectValue[keys[0]] : undefined;
    const singleHidden: JsonObject = {};
    const singleVisible: JsonValue | undefined =
      hiddenFields?.length && singleVal !== undefined && isJsonObject(singleVal)
        ? (() => {
            const visible: JsonObject = {};
            for (const [k, v] of Object.entries(singleVal)) {
              (hiddenFields.includes(k) ? singleHidden : visible)[k] = v;
            }
            return visible;
          })()
        : singleVal;
    return (
      <AdminAccordionSection
        key={title}
        index={index}
        title={title}
        description={description}
        badge={sectionBadge(keys, hiddenFields)}
        open={isSectionOpen}
        onToggle={() => setOpenSections((prev) => ({ ...prev, [title]: !prev[title] }))}
      >
        {keys.length === 1 && keys[0] in objectValue ? (
          // One-key section: the heading already names the key, so edit its
          // value directly instead of repeating the key as a nested row.
          <ValueEditor
            value={singleVisible as JsonValue}
            onChange={(v) =>
              onChange({
                ...objectValue,
                [keys[0]]:
                  Object.keys(singleHidden).length > 0 && isJsonObject(v)
                    ? { ...v, ...singleHidden }
                    : v,
              })
            }
            depth={0}
          />
        ) : (
          <ObjectEditor value={subset} onChange={mergeSection} depth={0} />
        )}
      </AdminAccordionSection>
    );
  };

  const handleRawChange = (text: string) => {
    setRawText(text);
    const parsed = safeParse(text);
    if (parsed.ok && isJsonObject(parsed.value)) {
      setParseError(null);
      onChange(parsed.value);
    } else if (parsed.ok) {
      setParseError("metadata must be a JSON object ( { … } ), not a bare value or array");
      onChange(text);
    } else {
      setParseError(parsed.error);
      onChange(text);
    }
  };

  const switchMode = (next: "form" | "json") => {
    if (next === mode) return;
    if (next === "json") {
      setRawText(JSON.stringify(objectValue, null, 2));
      setParseError(null);
      setMode("json");
    } else if (!parseError) {
      setMode("form");
    }
  };

  const allSectionTitles = [
    ...(groups ?? []).map((g) => g.title),
    ...(ungroupedKeys.length > 0 ? ["Other Fields"] : []),
  ];
  const allSectionsOpen =
    allSectionTitles.length > 0 && allSectionTitles.every((t) => !!openSections[t]);
  const toggleAllSections = () => {
    const next = !allSectionsOpen;
    setOpenSections(Object.fromEntries(allSectionTitles.map((t) => [t, next])));
  };

  const modeSwitcher = (
    <div className="inline-flex shrink-0 rounded border border-slate-200 bg-white p-0.5">
      <button
        type="button"
        onClick={() => switchMode("form")}
        disabled={mode === "json" && !!parseError}
        title={mode === "json" && parseError ? "Fix the JSON error first" : undefined}
        className={`rounded px-2 py-1 text-[11px] font-semibold transition ${
          mode === "form" ? "bg-crimson text-white" : "text-slate-600 hover:text-navy"
        } disabled:cursor-not-allowed disabled:opacity-40`}
      >
        Form
      </button>
      <button
        type="button"
        onClick={() => switchMode("json")}
        className={`flex items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold transition ${
          mode === "json" ? "bg-crimson text-white" : "text-slate-600 hover:text-navy"
        }`}
      >
        <Braces className="h-3 w-3" />
        JSON
      </button>
    </div>
  );

  const jsonView = (
    <div className="space-y-1">
      <textarea
        value={rawText}
        spellCheck={false}
        rows={Math.min(14, Math.max(6, rawText.split("\n").length + 1))}
        onChange={(e) => handleRawChange(e.target.value)}
        className="w-full rounded border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-crimson focus:outline-none"
      />
      {parseError && (
        <p className="text-[11px] font-medium text-rose-600">Invalid JSON — {parseError}</p>
      )}
    </div>
  );

  // Sectioned page editor mode: render each group directly as a collapsible accordion
  // without an extra outer "Additional Fields" wrapper.
  if (groups && groups.length > 0) {
    return (
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
          <p className="text-xs text-slate-500">
            Click any section below to expand and edit its content.
          </p>
          <div className="flex items-center gap-2">
            {mode === "form" && allSectionTitles.length > 0 && (
              <button
                type="button"
                onClick={toggleAllSections}
                className="rounded border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 transition hover:border-slate-300 hover:text-navy"
              >
                {allSectionsOpen ? "Collapse all" : "Expand all"}
              </button>
            )}
            {modeSwitcher}
          </div>
        </div>

        {mode === "form" ? (
          <div className="space-y-2.5">
            {groups.map((g, i) =>
              renderSection(g.title, g.description, g.keys, i + startIndex, g.hiddenFields),
            )}
            {ungroupedKeys.length > 0 &&
              renderSection("Other Fields", undefined, ungroupedKeys, groups.length + startIndex)}
          </div>
        ) : (
          <div className="rounded-lg border border-slate-200 bg-white p-3">{jsonView}</div>
        )}
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50/60">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between px-3 py-2.5 text-left"
      >
        <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-600">
          Additional Fields
          <span className="rounded-full bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold normal-case tracking-normal text-slate-600">
            {keyCount} {keyCount === 1 ? "field" : "fields"}
          </span>
        </span>
        <ChevronDown
          className={`h-4 w-4 text-slate-400 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open && (
        <div className="space-y-3 border-t border-slate-200 p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] text-slate-500">
              Extra content for this record, shown on the website.
            </p>
            {modeSwitcher}
          </div>

          {mode === "form" ? (
            <ObjectEditor
              value={formValue}
              onChange={(next) => onChange({ ...next, ...omitted })}
              depth={0}
            />
          ) : (
            jsonView
          )}
        </div>
      )}
    </div>
  );
}
