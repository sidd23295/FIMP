"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

type Invite = {
  id: string;
  email: string;
  status: "pending" | "accepted" | "revoked";
  created_at: string;
};

export default function InvitePage() {
  const router = useRouter();
  const params = useParams<{ groupId: string }>();
  const groupId = params.groupId;

  const [me, setMe] = useState<{ id: string; email: string } | null>(null);
  const [groupName, setGroupName] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");

  const [invites, setInvites] = useState<Invite[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    (async () => {
      setError(null);

      const { data } = await supabase.auth.getSession();
      if (!data.session) return router.replace("/login");

      setMe({ id: data.session.user.id, email: data.session.user.email ?? "" });

      const g = await supabase.from("groups").select("name").eq("id", groupId).single();
      if (g.error) return setError(g.error.message);
      setGroupName(g.data.name);

      await loadInvites();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groupId]);

  async function loadInvites() {
    setError(null);
    const res = await supabase
      .from("invites")
      .select("id,email,status,created_at")
      .eq("group_id", groupId)
      .order("created_at", { ascending: false });

    if (res.error) setError(res.error.message);
    else setInvites((res.data ?? []) as Invite[]);
  }

  async function createInviteAndSendEmail() {
    setError(null);
    setOk(null);

    const email = inviteEmail.trim().toLowerCase();
    if (!email) return;

    if (!me?.id) {
      setError("Not logged in.");
      return;
    }

    setSending(true);
    try {
      // 1) Create invite row (RLS: only owner can insert)
      const res = await supabase
        .from("invites")
        .insert({
          group_id: groupId,
          email,
          invited_by: me.id,
          status: "pending",
        })
        .select("id")
        .single();

      if (res.error) {
        setError(res.error.message);
        return;
      }

      const inviteId = res.data?.id as string | undefined;
      if (!inviteId) {
        setError("Invite created but no invite ID returned.");
        return;
      }

      // 2) Send email via Next.js API route
      const { data: sess } = await supabase.auth.getSession();
      const accessToken = sess.session?.access_token;

      if (!accessToken) {
        setError("Missing session access token (try signing out/in).");
        return;
      }

      const emailRes = await fetch("/api/send-invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          inviteId,
          groupId,
          toEmail: email,
          accessToken,
        }),
      });

      const emailJson = await emailRes.json();
      if (!emailRes.ok) {
        setError(emailJson?.error ?? "Failed to send invite email.");
        return;
      }

      setInviteEmail("");
      setOk("Invite created and email sent.");
      await loadInvites();
    } finally {
      setSending(false);
    }
  }

  async function revokeInvite(inviteId: string) {
    setError(null);
    setOk(null);

    const res = await supabase.from("invites").update({ status: "revoked" }).eq("id", inviteId);

    if (res.error) setError(res.error.message);
    else {
      setOk("Invite revoked.");
      await loadInvites();
    }
  }

  return (
    <div style={{ maxWidth: 900, margin: "20px auto", fontFamily: "system-ui" }}>
      <button onClick={() => router.push(`/g/${groupId}`)} style={{ marginBottom: 12 }}>
        ← Back
      </button>

      <h1 style={{ margin: 0 }}>Invite to {groupName || "Group"}</h1>
      <p style={{ marginTop: 6, color: "#666" }}>
        Only group owners can invite (enforced by Supabase RLS).
      </p>

      <div style={{ display: "flex", gap: 8, maxWidth: 520, marginTop: 12 }}>
        <input
          value={inviteEmail}
          onChange={(e) => setInviteEmail(e.target.value)}
          placeholder="friend@email.com"
          style={{ flex: 1, padding: 10 }}
        />
        <button onClick={createInviteAndSendEmail} disabled={!inviteEmail.trim() || sending}>
          {sending ? "Sending..." : "Invite"}
        </button>
      </div>

      {error && <p style={{ color: "crimson", marginTop: 10 }}>{error}</p>}
      {ok && <p style={{ color: "green", marginTop: 10 }}>{ok}</p>}

      <h2 style={{ marginTop: 18 }}>Invites</h2>
      <div style={{ display: "grid", gap: 10 }}>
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
              <div style={{ fontWeight: 700 }}>{i.email}</div>
              <div style={{ fontSize: 12, color: "#666" }}>
                Status: {i.status} • {new Date(i.created_at).toLocaleString()}
              </div>
            </div>

            <div style={{ display: "flex", gap: 8 }}>
              {i.status === "pending" && <button onClick={() => revokeInvite(i.id)}>Revoke</button>}
            </div>
          </div>
        ))}
        {invites.length === 0 && <p style={{ color: "#666" }}>No invites yet.</p>}
      </div>

      <div style={{ marginTop: 20, padding: 12, border: "1px solid #eee", borderRadius: 12 }}>
        <b>How your friend joins</b>
        <div style={{ marginTop: 6, color: "#555" }}>
          1) They log in with the invited email<br />
          2) They visit <code>/accept</code><br />
          3) They click Accept
        </div>
        <button onClick={() => router.push("/accept")} style={{ marginTop: 10 }}>
          Go to Accept page →
        </button>
      </div>
    </div>
  );
}