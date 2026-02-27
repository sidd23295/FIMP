"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useRouter } from "next/navigation";

export default function LoginPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) router.replace("/groups");
    });
  }, [router]);

  async function submit() {
    setError(null);
    setLoading(true);
    try {
      const e = email.trim().toLowerCase();
      const p = password;

      if (!e || !p) {
        setError("Email and password are required.");
        return;
      }

      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({
          email: e,
          password: p,
        });
        if (error) setError(error.message);
        else router.replace("/groups");
      } else {
        const { error } = await supabase.auth.signUp({
          email: e,
          password: p,
          // If email confirmations are ON, user must confirm.
          // If OFF, they can sign in immediately.
        });
        if (error) setError(error.message);
        else {
          // Try sign in immediately (works if confirmations are OFF)
          const s = await supabase.auth.signInWithPassword({ email: e, password: p });
          if (s.error) {
            setError(
              "Account created. If you have email confirmations enabled, please confirm via email then sign in."
            );
          } else {
            router.replace("/groups");
          }
        }
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={{ maxWidth: 480, margin: "40px auto", fontFamily: "system-ui" }}>
      <h1>Gym Streaks</h1>
      <p style={{ color: "#666" }}>
        {mode === "signin" ? "Sign in" : "Create an account"} with email + password.
      </p>

      <div style={{ display: "grid", gap: 10 }}>
        <input
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@email.com"
          autoComplete="email"
          style={{ padding: 10, borderRadius: 10, border: "1px solid #ccc" }}
        />
        <input
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Password"
          type="password"
          autoComplete={mode === "signin" ? "current-password" : "new-password"}
          style={{ padding: 10, borderRadius: 10, border: "1px solid #ccc" }}
        />

        <button
          onClick={submit}
          disabled={loading || !email.trim() || !password}
          style={{ padding: "10px 14px", borderRadius: 10 }}
        >
          {loading ? "Working…" : mode === "signin" ? "Sign in" : "Sign up"}
        </button>

        <button
          onClick={() => setMode(mode === "signin" ? "signup" : "signin")}
          style={{ padding: "10px 14px", borderRadius: 10, background: "transparent" }}
        >
          {mode === "signin" ? "Need an account? Sign up" : "Have an account? Sign in"}
        </button>

        {error && <p style={{ color: "crimson" }}>{error}</p>}
      </div>
    </div>
  );
}