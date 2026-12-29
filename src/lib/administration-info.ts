export interface AdminFaqItem {
  q: string;
  a: string;
}

export const DEFAULT_ADMIN_FAQS: AdminFaqItem[] = [
  {
    q: "How do I apply for a bonafide certificate?",
    a: "Submit a written application along with a copy of your college ID card at the Administration Office counter during office hours.",
  },
  {
    q: "Where can I get fee receipts or ask about caution deposit refunds?",
    a: "Visit the Accounts section in the Administration Office with your enrollment details and original fee receipt.",
  },
  {
    q: "How can employers or agencies request enrollment or degree verification?",
    a: "Send an official verification request on letterhead along with marksheet copies to the general office email listed above.",
  },
  {
    q: "What are the office hours?",
    a: "Please refer to the Office Hours listed at the top of this page.",
  },
];

export function parseAdminFaqs(raw: unknown): AdminFaqItem[] | null {
  if (!Array.isArray(raw)) return null;
  const items: AdminFaqItem[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const obj = entry as Record<string, unknown>;
    const q = typeof obj.q === "string" ? obj.q.trim() : "";
    const a = typeof obj.a === "string" ? obj.a.trim() : "";
    if (!q || !a) continue;
    items.push({ q, a });
  }
  return items.length > 0 ? items : null;
}

export function cleanAdminFaq(item: AdminFaqItem): AdminFaqItem {
  return {
    q: item.q.trim(),
    a: item.a.trim(),
  };
}
