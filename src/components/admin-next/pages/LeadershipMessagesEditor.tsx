"use client";

import Link from "next/link";

// Dedicated form for the About page's `leadership` block — replaces the
// generic JSON/MetadataEditor rendering for just this key so Chairman and
// Principal get plain text fields plus a photo uploader instead of raw JSON.
// See CONTEXT.md "Leadership message": this is the single trust-wide pair,
// not the (separate, unused-by-this-screen) per-college principal fields.

import { useState, type ReactNode } from "react";
import { Plus, X } from "lucide-react";
import { MediaUploader } from "@/components/admin-next/MediaUploader";
import {
  AdminAccordionSection,
  shiftOpenIndexes,
  type JsonObject,
  type JsonValue,
} from "@/components/admin-next/MetadataEditor";

export interface LeadershipPerson {
  quote: string;
  name: string;
  title: string;
  photoUrl?: string;
  strategicPlanText?: string;
  corePrinciples?: string[];
  bodyText?: string;
}

export interface LeadershipMember {
  srNo: number;
  name: string;
  designation: string;
  photoUrl?: string;
}

export interface LeadershipValue {
  intro: string;
  chairman: LeadershipPerson;
  principal?: LeadershipPerson;
  boardOfManagement: LeadershipMember[];
  trustees?: LeadershipMember[];
}

function asRecord(value: JsonValue | undefined): JsonObject {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value : {};
}

function text(value: JsonValue | undefined): string {
  return typeof value === "string" ? value : "";
}

function optionalText(value: JsonValue | undefined): string | undefined {
  return typeof value === "string" ? value : undefined;
}

function parsePerson(value: JsonValue | undefined): LeadershipPerson {
  const o = asRecord(value);
  const corePrinciples = Array.isArray(o.corePrinciples)
    ? o.corePrinciples.filter((p): p is string => typeof p === "string")
    : undefined;
  // Spread first so keys this form doesn't know about are kept on save.
  return {
    ...o,
    quote: text(o.quote),
    name: text(o.name),
    title: text(o.title),
    photoUrl: optionalText(o.photoUrl),
    strategicPlanText: optionalText(o.strategicPlanText),
    corePrinciples,
    bodyText: optionalText(o.bodyText),
  };
}

function parseMembers(value: JsonValue | undefined): LeadershipMember[] {
  if (!Array.isArray(value)) return [];
  return value.map((item, i) => {
    const o = asRecord(item);
    return {
      ...o,
      srNo: typeof o.srNo === "number" ? o.srNo : i + 1,
      name: text(o.name),
      designation: text(o.designation),
      photoUrl: optionalText(o.photoUrl),
    };
  });
}

/**
 * The About page's `metadata.leadership` as a LeadershipValue. Missing fields
 * get empty values; optional ones stay absent (undefined keys are dropped when
 * the metadata is saved as JSON).
 */
export function parseLeadership(value: JsonValue | undefined): LeadershipValue {
  const o = asRecord(value);
  return {
    ...o,
    intro: text(o.intro),
    chairman: parsePerson(o.chairman),
    principal: o.principal === undefined ? undefined : parsePerson(o.principal),
    boardOfManagement: parseMembers(o.boardOfManagement),
    trustees: o.trustees === undefined ? undefined : parseMembers(o.trustees),
  };
}

const inputClass =
  "w-full rounded border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-crimson focus:outline-none focus:ring-1 focus:ring-crimson/50";
const labelClass = "text-[11px] font-semibold uppercase tracking-wide text-slate-500";

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className={labelClass}>{label}</span>
      {children}
    </label>
  );
}

function StringListEditor({
  value,
  onChange,
  placeholder,
}: {
  value: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
}) {
  return (
    <div className="space-y-1.5">
      {value.map((item, i) => (
        <div key={i} className="flex gap-1.5">
          <input
            type="text"
            value={item}
            placeholder={placeholder}
            onChange={(e) => {
              const copy = [...value];
              copy[i] = e.target.value;
              onChange(copy);
            }}
            className={inputClass}
          />
          <button
            type="button"
            title="Remove"
            onClick={() => onChange(value.filter((_, j) => j !== i))}
            className="shrink-0 rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-500"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
      <button
        type="button"
        onClick={() => onChange([...value, ""])}
        className="flex items-center gap-1.5 rounded border border-dashed border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-500 transition hover:border-crimson hover:text-crimson"
      >
        <Plus className="h-3 w-3" />
        Add
      </button>
    </div>
  );
}

function PersonCard({
  person,
  onChange,
  extra,
}: {
  person: LeadershipPerson;
  onChange: (next: LeadershipPerson) => void;
  extra?: ReactNode;
}) {
  const patch = (p: Partial<LeadershipPerson>) => onChange({ ...person, ...p });

  return (
    <div className="space-y-3">
      <Field label="Photo">
        <MediaUploader value={person.photoUrl ?? ""} onChange={(url) => patch({ photoUrl: url })} />
      </Field>

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Name">
          <input
            type="text"
            value={person.name}
            onChange={(e) => patch({ name: e.target.value })}
            className={inputClass}
          />
        </Field>
        <Field label="Title / Designation">
          <input
            type="text"
            value={person.title}
            onChange={(e) => patch({ title: e.target.value })}
            className={inputClass}
          />
        </Field>
      </div>

      <Field label="Quote">
        <textarea
          rows={2}
          value={person.quote}
          onChange={(e) => patch({ quote: e.target.value })}
          className={inputClass}
        />
      </Field>

      {extra}
    </div>
  );
}

function NumberedMemberListEditor({
  addLabel,
  members,
  onChange,
  allowPhoto = false,
}: {
  addLabel: string;
  members: LeadershipMember[];
  onChange: (next: LeadershipMember[]) => void;
  allowPhoto?: boolean;
}) {
  const [openRows, setOpenRows] = useState<Record<number, boolean>>({});

  const updateMember = (index: number, patch: Partial<LeadershipMember>) => {
    const copy = [...members];
    copy[index] = { ...copy[index], ...patch };
    onChange(copy);
  };

  const removeButton = (index: number) => (
    <button
      type="button"
      title="Remove member"
      onClick={() => {
        if (allowPhoto) setOpenRows((prev) => shiftOpenIndexes(prev, index));
        onChange(members.filter((_, j) => j !== index));
      }}
      className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-500"
    >
      <X className="h-3.5 w-3.5" />
    </button>
  );

  return (
    <div className="space-y-2">
      {members.map((member, i) => {
        if (allowPhoto) {
          const title = member.name.trim()
            ? `#${member.srNo} — ${member.name.trim()}`
            : `Trustee #${member.srNo || i + 1}`;
          return (
            <AdminAccordionSection
              key={i}
              variant="subsection"
              index={i}
              title={title}
              badge={member.photoUrl ? "Photo set" : "No photo"}
              open={!!openRows[i]}
              onToggle={() => setOpenRows((prev) => ({ ...prev, [i]: !prev[i] }))}
              headerRight={removeButton(i)}
            >
              <div className="grid gap-3 sm:grid-cols-[80px_1fr_1fr]">
                <Field label="Sr.">
                  <input
                    type="number"
                    value={member.srNo}
                    placeholder="Sr."
                    onChange={(e) => updateMember(i, { srNo: Number(e.target.value) || 0 })}
                    className={inputClass}
                  />
                </Field>
                <Field label="Name">
                  <input
                    type="text"
                    value={member.name}
                    placeholder="Name"
                    onChange={(e) => updateMember(i, { name: e.target.value })}
                    className={inputClass}
                  />
                </Field>
                <Field label="Designation">
                  <input
                    type="text"
                    value={member.designation}
                    placeholder="Designation"
                    onChange={(e) => updateMember(i, { designation: e.target.value })}
                    className={inputClass}
                  />
                </Field>
              </div>
              <Field label="Photo">
                <MediaUploader
                  value={member.photoUrl ?? ""}
                  onChange={(url) => updateMember(i, { photoUrl: url })}
                />
              </Field>
            </AdminAccordionSection>
          );
        }

        return (
          <div
            key={i}
            className="flex items-start gap-1.5 rounded border border-slate-200 bg-slate-50/60 p-2"
          >
            <div className="grid flex-1 grid-cols-[64px_1fr_1fr] gap-1.5">
              <input
                type="number"
                value={member.srNo}
                placeholder="Sr."
                onChange={(e) => updateMember(i, { srNo: Number(e.target.value) || 0 })}
                className={inputClass}
              />
              <input
                type="text"
                value={member.name}
                placeholder="Name"
                onChange={(e) => updateMember(i, { name: e.target.value })}
                className={inputClass}
              />
              <input
                type="text"
                value={member.designation}
                placeholder="Designation"
                onChange={(e) => updateMember(i, { designation: e.target.value })}
                className={inputClass}
              />
            </div>
            <div className="mt-1">{removeButton(i)}</div>
          </div>
        );
      })}
      <button
        type="button"
        onClick={() => {
          if (allowPhoto) setOpenRows((prev) => ({ ...prev, [members.length]: true }));
          onChange([
            ...members,
            {
              srNo: members.length + 1,
              name: "",
              designation: "",
              ...(allowPhoto ? { photoUrl: "" } : {}),
            },
          ]);
        }}
        className="flex items-center gap-1.5 rounded border border-dashed border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-500 transition hover:border-crimson hover:text-crimson"
      >
        <Plus className="h-3 w-3" />
        {addLabel}
      </button>
    </div>
  );
}

export function LeadershipMessagesEditor({
  value,
  onChange,
}: {
  value: LeadershipValue;
  onChange: (next: LeadershipValue) => void;
}) {
  const [open, setOpen] = useState(false);
  const [openSubs, setOpenSubs] = useState<Record<string, boolean>>({});
  const toggleSub = (key: string) => setOpenSubs((prev) => ({ ...prev, [key]: !prev[key] }));
  const trustees = value.trustees ?? [];
  const patchChairman = (next: LeadershipPerson) => onChange({ ...value, chairman: next });
  const patchTrustees = (next: LeadershipMember[]) => onChange({ ...value, trustees: next });

  return (
    <AdminAccordionSection
      index={0}
      title="Leadership Messages"
      description="Chairman message and Trustee list. Board of Management members are managed under Board Members; principal messages under Principal Messages."
      badge={`${trustees.length} ${trustees.length === 1 ? "trustee" : "trustees"}`}
      open={open}
      onToggle={() => setOpen((o) => !o)}
    >
      <Field label="Intro">
        <textarea
          rows={2}
          value={value.intro}
          onChange={(e) => onChange({ ...value, intro: e.target.value })}
          className={inputClass}
        />
      </Field>

      <AdminAccordionSection
        variant="subsection"
        index={0}
        title="Chairman"
        badge={value.chairman?.name || undefined}
        open={!!openSubs.chairman}
        onToggle={() => toggleSub("chairman")}
      >
        <PersonCard
          person={value.chairman}
          onChange={patchChairman}
          extra={
            <>
              <Field label="Strategic Plan Text (optional)">
                <textarea
                  rows={2}
                  value={value.chairman.strategicPlanText ?? ""}
                  onChange={(e) =>
                    patchChairman({ ...value.chairman, strategicPlanText: e.target.value })
                  }
                  className={inputClass}
                />
              </Field>
              <Field label="Core Principles (optional)">
                <StringListEditor
                  value={value.chairman.corePrinciples ?? []}
                  onChange={(next) => patchChairman({ ...value.chairman, corePrinciples: next })}
                  placeholder="A principle"
                />
              </Field>
            </>
          }
        />
      </AdminAccordionSection>

      {/* The public Board of Management page reads the board_members table, so
          the old leadership.boardOfManagement list here was never shown. It is
          left in the saved data but no longer edited (FR-15). */}
      <p className="rounded border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
        Board of Management members, with photos and order, are edited in{" "}
        <Link
          href="/admin/tables/board_members"
          className="font-semibold text-crimson hover:underline"
        >
          Board Members
        </Link>
        .
      </p>

      <AdminAccordionSection
        variant="subsection"
        index={1}
        title="Trustee List"
        badge={`${trustees.length} ${trustees.length === 1 ? "trustee" : "trustees"}`}
        open={!!openSubs.trustees}
        onToggle={() => toggleSub("trustees")}
      >
        <NumberedMemberListEditor
          addLabel="Add trustee"
          members={trustees}
          onChange={patchTrustees}
          allowPhoto
        />
      </AdminAccordionSection>
    </AdminAccordionSection>
  );
}
