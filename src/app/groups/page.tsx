"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useRouter } from "next/navigation";

type Group = { id: string; name: string; created_at: string };

export default function GroupsPage() {
  const router = useRouter();
  const [groups, setGroups] = useState<Group[]>([]);
  const [groupName, setGroupName] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function requireSession() {
    const { data } = await supabase.auth.getSession();
  
    if (!data.session) {
      router.replace("/login");
      return null;
    }
  
    const userId = data.session.user.id;
  
    // Check profile
    const prof = await supabase
      .from("profiles")
      .select("first_name,last_name")
      .eq("user_id", userId)
      .maybeSingle();
  
    if (prof.error) {
      console.error("Profile fetch error:", prof.error);
      router.replace("/profile");
      return data.session;
    }
  
    const hasName =
      !!prof.data?.first_name?.trim() && !!prof.data?.last_name?.trim();
  
    if (!hasName) {
      router.replace("/profile");
      return data.session;
    }
  
    return data.session;
  }
  
  async function loadGroups() {
    setError(null);
    const session = await requireSession();
    if (!session) return;

    const res = await supabase
      .from("groups")
      .select("id,name,created_at")
      .order("created_at", { ascending: false });

    if (res.error) setError(res.error.message);
    else setGroups((res.data ?? []) as Group[]);
  }

  useEffect(() => {
    loadGroups();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function createGroup() {
    setError(null);
    if (!groupName.trim()) return;

    const rpc = await supabase.rpc("create_group", { group_name: groupName.trim() });
    if (rpc.error) return setError(rpc.error.message);

    setGroupName("");
    await loadGroups();
  }

  async function signOut() {
    await supabase.auth.signOut();
    router.replace("/login");
  }

  return (
    <div style={{ maxWidth: 900, margin: "20px auto", fontFamily: "system-ui" }}>
      <div style={{ display: "flex", justifyContent: "space-between" }}>
        <h1>My Groups</h1>
        <button onClick={signOut}>Sign out</button>
      </div>

      <div style={{ display: "flex", gap: 8, maxWidth: 520 }}>
        <input
          value={groupName}
          onChange={(e) => setGroupName(e.target.value)}
          placeholder="New group name"
          style={{ flex: 1, padding: 10 }}
        />
        <button onClick={createGroup} disabled={!groupName.trim()}>
          Create
        </button>
      </div>

      {error && <p style={{ color: "crimson" }}>{error}</p>}

      <div style={{ marginTop: 16, display: "grid", gap: 10 }}>
        {groups.map((g) => (
          <div key={g.id} style={{ border: "1px solid #eee", padding: 12 }}>
            <b>{g.name}</b>
            <div style={{ marginTop: 6 }}>
              <button onClick={() => router.push(`/g/${g.id}`)}>Open</button>{" "}
              <button onClick={() => router.push(`/g/${g.id}/invite`)}>Invite</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}