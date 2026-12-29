"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { createClient } from "@/app/lib/supabase/client";
import { errorMessage } from "@/lib/errors";

type Step = "checking" | "form" | "invalid" | "done";

const MIN_LENGTH = 8;

/**
 * Opened from the password reset email. The auth server puts the session in the part of the
 * address after "#" (see sendPasswordResetEmail).
 */
export default function ResetPassword() {
  const [step, setStep] = useState<Step>("checking");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [visible, setVisible] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.slice(1));
    const accessToken = hash.get("access_token");
    const refreshToken = hash.get("refresh_token");
    if (hash.get("type") !== "recovery" || !accessToken || !refreshToken) {
      setStep("invalid");
      return;
    }
    // Keep the tokens out of the browser history.
    window.history.replaceState(null, "", window.location.pathname);
    createClient()
      .auth.setSession({ access_token: accessToken, refresh_token: refreshToken })
      .then(({ data, error: sessionError }) => {
        setEmail(data.user?.email ?? "");
        setStep(sessionError ? "invalid" : "form");
      });
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (password !== confirmation) {
      setError("The two passwords are not the same.");
      return;
    }
    setSaving(true);
    setError(null);
    const { error: updateError } = await createClient().auth.updateUser({ password });
    setSaving(false);
    if (updateError) setError(errorMessage(updateError));
    else setStep("done");
  }

  const inputClass =
    "w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-navy focus:border-navy focus:outline-none focus:ring-2 focus:ring-navy/20";

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-100 p-4 font-sans">
      <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-8">
        <h1 className="font-display text-2xl font-bold text-navy">Set a new password</h1>

        {step === "checking" && (
          <p className="mt-4 flex items-center gap-2 text-sm text-slate-600" role="status">
            <Loader2 className="h-4 w-4 animate-spin" /> Checking the link
          </p>
        )}

        {step === "invalid" && (
          <>
            <p className="mt-4 text-sm text-slate-700" role="alert">
              This link has expired or was already used. Ask for a new one from the sign in page
              with &quot;Forgot password?&quot;, or ask a website administrator to set a new
              password for you.
            </p>
            <Link
              href="/admin/login"
              className="mt-6 inline-block rounded-lg bg-navy px-4 py-2.5 text-sm font-semibold text-white hover:bg-navy/90"
            >
              Go to sign in
            </Link>
          </>
        )}

        {step === "form" && (
          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            {email && <p className="text-sm text-slate-600">For {email}</p>}
            <label className="block space-y-1.5 text-sm font-semibold text-slate-800">
              <span>New password</span>
              <input
                type={visible ? "text" : "password"}
                autoComplete="new-password"
                required
                minLength={MIN_LENGTH}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={inputClass}
              />
              <span className="block text-xs font-normal text-slate-500">
                At least {MIN_LENGTH} characters.
              </span>
            </label>
            <label className="block space-y-1.5 text-sm font-semibold text-slate-800">
              <span>Type it again</span>
              <input
                type={visible ? "text" : "password"}
                autoComplete="new-password"
                required
                minLength={MIN_LENGTH}
                value={confirmation}
                onChange={(e) => setConfirmation(e.target.value)}
                className={inputClass}
              />
            </label>
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={visible}
                onChange={(e) => setVisible(e.target.checked)}
              />
              Show passwords
            </label>
            {error && (
              <p className="text-sm text-rose-700" role="alert">
                {error}
              </p>
            )}
            <button
              type="submit"
              disabled={saving}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-crimson px-4 py-2.5 text-sm font-semibold text-white hover:bg-crimson/90 disabled:opacity-50"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              Save password
            </button>
          </form>
        )}

        {step === "done" && (
          <>
            <p className="mt-4 text-sm text-slate-700" role="status">
              Your password was changed and you are signed in.
            </p>
            {/* A full page load, so the server sees the new session. */}
            <a
              href="/admin"
              className="mt-6 inline-block rounded-lg bg-navy px-4 py-2.5 text-sm font-semibold text-white hover:bg-navy/90"
            >
              Open the admin panel
            </a>
          </>
        )}
      </div>
    </main>
  );
}
