"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useRouter } from "next/navigation";

export default function ProfilePage() {
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      setError(null);
      const { data } = await supabase.auth.getSession();
      const session = data.session;
      if (!session) return router.replace("/login");

      const userId = session.user.id;

      // Load existing profile (if any)
      const res = await supabase
        .from("profiles")
        .select("first_name,last_name")
        .eq("user_id", userId)
        .maybeSingle();

      if (res.error) {
        setError(res.error.message);
        setLoading(false);
        return;
      }

      if (res.data) {
        setFirstName(res.data.first_name ?? "");
        setLastName(res.data.last_name ?? "");
      }

      setLoading(false);
    })();
  }, [router]);

  async function save() {
    setError(null);
    setOk(null);

    const { data } = await supabase.auth.getSession();
    const session = data.session;
    if (!session) return router.replace("/login");

    const userId = session.user.id;

    const f = firstName.trim();
    const l = lastName.trim();

    if (!f || !l) {
      setError("Please enter both first and last name.");
      return;
    }

    const up = await supabase.from("profiles").upsert(
      {
        user_id: userId,
        first_name: f,
        last_name: l,
      },
      { onConflict: "user_id" }
    );

    if (up.error) {
      setError(up.error.message);
      return;
    }

    setOk("Saved!");
    router.replace("/groups");
  }

  if (loading) return <p>Loading…</p>;

  return (
    <div style={{ maxWidth: 520, margin: "30px auto", fontFamily: "system-ui" }}>
      <h1 style={{ marginBottom: 6 }}>Set up your profile</h1>
      <p style={{ marginTop: 0, color: "#666" }}>
        This name will show up in your group and invite emails.
      </p>

      <div style={{ display: "grid", gap: 10, marginTop: 14 }}>
        <input
          value={firstName}
          onChange={(e) => setFirstName(e.target.value)}
          placeholder="First name"
          style={{ padding: 10, borderRadius: 10, border: "1px solid #ccc" }}
        />
        <input
          value={lastName}
          onChange={(e) => setLastName(e.target.value)}
          placeholder="Last name"
          style={{ padding: 10, borderRadius: 10, border: "1px solid #ccc" }}
        />
        <button
          onClick={save}
          style={{ padding: "10px 14px", borderRadius: 10, border: "1px solid #111", background: "#111", color: "#fff", fontWeight: 700 }}
        >
          Save
        </button>
      </div>

      {error && <p style={{ color: "crimson", marginTop: 12 }}>{error}</p>}
      {ok && <p style={{ color: "green", marginTop: 12 }}>{ok}</p>}
    </div>
  );
}