// Server functions for accreditations data from Supabase
import { publicSupabase, unwrapAs } from "@/lib/supabase-public";

export interface Accreditation {
  id: string;
  organization: string;
  value: string;
  received_year: number;
  expiry_date: string | null;
  status: "draft" | "published" | "archived";
  accreditation_body: string | null;
  description: string | null;
  document_url: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

/**
 * Fetch all published accreditations
 */
export async function getAllAccreditations() {
  const supabase = publicSupabase();
  const result = await supabase
    .from("accreditations")
    .select("id, organization, value, accreditation_body, description, document_url, metadata")
    .eq("status", "published")
    .is("deleted_at", null)
    .order("organization", { ascending: true });

  return unwrapAs<
    Pick<
      Accreditation,
      | "id"
      | "organization"
      | "value"
      | "accreditation_body"
      | "description"
      | "document_url"
      | "metadata"
    >[]
  >(result, "accreditations");
}

/**
 * Fetch a single accreditation by organization
 */
export async function getAccreditationByOrg(org: string) {
  const supabase = publicSupabase();
  const result = await supabase
    .from("accreditations")
    .select("*")
    .eq("organization", org)
    .eq("status", "published")
    .is("deleted_at", null)
    .single();

  return unwrapAs<Accreditation>(result, "accreditation");
}
