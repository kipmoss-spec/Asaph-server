import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { GROK_PROVIDERS, authEnabled, authClient, signIn } from "@/lib/auth/client";

export const Route = createFileRoute("/login")({ component: Login });

function Login() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onEmailSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (mode === "signup") {
        const res = await authClient.signUp.email({
          email: email.trim(),
          password,
          name: name.trim() || email.split("@")[0],
        });
        if (res.error) throw new Error(res.error.message || "Sign up failed");
      } else {
        const res = await authClient.signIn.email({
          email: email.trim(),
          password,
        });
        if (res.error) throw new Error(res.error.message || "Sign in failed");
      }
      navigate({ to: "/" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-bg px-5 text-fg">
      <div className="w-full max-w-sm space-y-6">
        <div>
          <h1 className="font-display text-3xl font-medium tracking-tight">Asaph Server</h1>
          <p className="mt-1 text-sm text-muted">Sign in to manage files and notes.</p>
        </div>

        {authEnabled ? (
          <>
            <div className="space-y-2">
              {GROK_PROVIDERS.map((p) => (
                <button
                  key={p.providerId}
                  type="button"
                  onClick={() => signIn(p.providerId, { callbackURL: "/" })}
                  className="press flex h-11 w-full items-center justify-center rounded-lg border border-line bg-surface text-sm font-medium text-fg"
                >
                  Continue with {p.label}
                </button>
              ))}
            </div>

            <div className="relative flex items-center gap-3">
              <div className="h-px flex-1 bg-line" />
              <span className="text-xs text-faint">or email</span>
              <div className="h-px flex-1 bg-line" />
            </div>

            <form onSubmit={onEmailSubmit} className="space-y-3">
              {mode === "signup" && (
                <label className="block">
                  <span className="text-xs font-medium text-faint">Name</span>
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="mt-1 h-11 w-full rounded-sm border border-line bg-subtle px-3 text-sm text-fg"
                    placeholder="Your name"
                    autoComplete="name"
                  />
                </label>
              )}
              <label className="block">
                <span className="text-xs font-medium text-faint">Email</span>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1 h-11 w-full rounded-sm border border-line bg-subtle px-3 text-sm text-fg"
                  placeholder="you@example.com"
                  autoComplete="email"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-faint">Password</span>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1 h-11 w-full rounded-sm border border-line bg-subtle px-3 text-sm text-fg"
                  placeholder="••••••••"
                  autoComplete={mode === "signup" ? "new-password" : "current-password"}
                />
              </label>

              {error && <p className="text-sm text-warn">{error}</p>}

              <button
                type="submit"
                disabled={busy}
                className="press h-11 w-full rounded-lg bg-accent text-sm font-medium text-white disabled:opacity-60"
              >
                {busy ? "Please wait…" : mode === "signup" ? "Create account" : "Sign in"}
              </button>
            </form>

            <p className="text-center text-sm text-muted">
              {mode === "signin" ? (
                <>
                  No account?{" "}
                  <button type="button" className="font-medium text-fg underline" onClick={() => setMode("signup")}>
                    Sign up
                  </button>
                </>
              ) : (
                <>
                  Already have an account?{" "}
                  <button type="button" className="font-medium text-fg underline" onClick={() => setMode("signin")}>
                    Sign in
                  </button>
                </>
              )}
            </p>
          </>
        ) : (
          <p className="text-sm text-muted">Sign-in is disabled.</p>
        )}
      </div>
    </main>
  );
}
