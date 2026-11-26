import { useState, type FormEvent } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { SunburstMark } from "@/components/brand/Brand";
import { ErrorNote } from "@/components/ui/bits";
import { sendPasswordReset, signIn, updatePassword } from "@/lib/api/admin";
import { useAuth } from "../auth";

export default function Login() {
  const { session, loading } = useAuth();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const recovering = window.location.hash.includes("type=recovery");

  if (!loading && session && !recovering) {
    const from = (location.state as { from?: string } | null)?.from ?? "/admin";
    return <Navigate to={from} replace />;
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (recovering) {
        await updatePassword(password);
        window.location.replace("/admin");
      } else {
        await signIn(email.trim(), password);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-in failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-cream p-4">
      <form onSubmit={submit} className="card w-full max-w-sm space-y-4 p-6">
        <div className="flex flex-col items-center gap-2 text-center">
          <SunburstMark className="h-14" />
          <h1 className="font-display text-3xl font-medium">{recovering ? "Set a new password" : "Admin sign in"}</h1>
        </div>
        {!recovering && (
          <div>
            <label htmlFor="email" className="label">Email</label>
            <input id="email" type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" required />
          </div>
        )}
        <div>
          <label htmlFor="password" className="label">{recovering ? "New password" : "Password"}</label>
          <input id="password" type="password" className="input" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={recovering ? "new-password" : "current-password"} minLength={8} required />
        </div>
        {error && <ErrorNote>{error}</ErrorNote>}
        {info && <p className="text-sm text-muted" role="status">{info}</p>}
        <button className="btn-primary w-full" disabled={busy}>{busy ? "Please wait…" : recovering ? "Save password" : "Sign in"}</button>
        {!recovering && (
          <button
            type="button"
            className="w-full text-center text-sm text-muted underline"
            onClick={async () => {
              if (!email) return setError("Enter your email first.");
              await sendPasswordReset(email).catch(() => undefined);
              setInfo("If that email belongs to staff, a reset link is on its way.");
            }}
          >
            Forgot password?
          </button>
        )}
      </form>
    </div>
  );
}
