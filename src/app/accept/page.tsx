"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

type Invite = {
  id: string;
  group_id: string;
  email: string;
  status: string;
  created_at: string;
};

export default function AcceptInvitesPage() {
  const router = useRouter();
  const [myEmail, setMyEmail] = useState<string>("");
  const [invites, setInvites] = useState<Invite[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      setError(null);
      const { data } = await supabase.auth.getSession();
      if (!data.session) return router.replace("/login");

      const email = (data.session.user.email ?? "").toLowerCase();
      setMyEmail(email);

      await loadInvites(email);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function loadInvites(email: string) {
    setError(null);
    setOk(null);

    // Pull pending invites visible to this user (RLS may allow member visibility)
    const res = await supabase
      .from("invites")
      .select("id,group_id,email,status,created_at")
      .eq("status", "pending")
      .order("created_at", { ascending: false });

    if (res.error) return setError(res.error.message);

    // Filter strictly by exact email match (important)
    const mine = (res.data ?? []).filter((i) => (i.email ?? "").toLowerCase() === email);
    setInvites(mine as Invite[]);
  }

  async function accept(inviteId: string) {
    setError(null);
    setOk(null);

    const res = await supabase.rpc("accept_invite", { invite_id: inviteId });
    if (res.error) return setError(res.error.message);

    setOk("Accepted! You can now see the group in My Groups.");
    setInvites((prev) => prev.filter((i) => i.id !== inviteId));
  }

  return (
    <div style={{ maxWidth: 900, margin: "20px auto", fontFamily: "system-ui" }}>
      <button onClick={() => router.push("/groups")} style={{ marginBottom: 12 }}>
        ← Back
      </button>

      <h1 style={{ margin: 0 }}>Accept Invites</h1>
      <p style={{ marginTop: 6, color: "#666" }}>Logged in as: {myEmail}</p>

      {error && <p style={{ color: "crimson" }}>{error}</p>}
      {ok && <p style={{ color: "green" }}>{ok}</p>}

      <div style={{ display: "grid", gap: 10, marginTop: 12 }}>
        {invites.map((i) => (
          <div
            key={i.id}
            style={{
              border: "1px solid #eee",
              padding: 12,
              borderRadius: 12,
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <div>
              <div style={{ fontWeight: 700 }}>Group ID: {i.group_id.slice(0, 8)}…</div>
              <div style={{ fontSize: 12, color: "#666" }}>
                Invited email: {i.email} • {new Date(i.created_at).toLocaleString()}
              </div>
            </div>
            <button onClick={() => accept(i.id)}>Accept</button>
          </div>
        ))}
        {invites.length === 0 && <p style={{ color: "#666" }}>No pending invites for this email.</p>}
      </div>
    </div>
  );
}