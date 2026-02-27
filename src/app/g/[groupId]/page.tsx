"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { todayISODate } from "@/lib/date";
import { computeCurrentStreak } from "@/lib/streak";

type Member = { user_id: string; role: string };
type Workout = { user_id: string; workout_date: string; did_workout: boolean };

export default function GroupDashboard() {
  const router = useRouter();
  const params = useParams<{ groupId: string }>();
  const groupId = params.groupId;

  const [me, setMe] = useState<{ id: string; email: string } | null>(null);
  const [groupName, setGroupName] = useState("");
  const [members, setMembers] = useState<Member[]>([]);
  const [workouts, setWorkouts] = useState<Workout[]>([]);
  const [error, setError] = useState<string | null>(null);

  const today = todayISODate();

  useEffect(() => {
    (async () => {
      setError(null);

      const { data } = await supabase.auth.getSession();
      if (!data.session) return router.replace("/login");

      setMe({
        id: data.session.user.id,
        email: data.session.user.email ?? "",
      });

      const g = await supabase.from("groups").select("name").eq("id", groupId).single();
      if (g.error) return setError(g.error.message);
      setGroupName(g.data.name);

      const gm = await supabase.from("group_members").select("user_id,role").eq("group_id", groupId);
      if (gm.error) return setError(gm.error.message);
      setMembers((gm.data ?? []) as Member[]);

      const since = new Date();
      since.setDate(since.getDate() - 60);
      const sinceISO = since.toISOString().slice(0, 10);

      const w = await supabase
        .from("workouts")
        .select("user_id,workout_date,did_workout")
        .eq("group_id", groupId)
        .gte("workout_date", sinceISO);

      if (w.error) return setError(w.error.message);
      setWorkouts((w.data ?? []) as Workout[]);
    })();
  }, [groupId, router]);

  // realtime sync: listen for changes in workouts for this group
  useEffect(() => {
    const channel = supabase
      .channel(`workouts:${groupId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "workouts", filter: `group_id=eq.${groupId}` },
        (payload) => {
          const row = payload.new as any as Workout & { group_id: string };
          if (!row?.user_id || !row?.workout_date) return;

          setWorkouts((prev) => {
            const idx = prev.findIndex(
              (w) => w.user_id === row.user_id && w.workout_date === row.workout_date
            );
            const next = [...prev];
            if (idx >= 0) next[idx] = { user_id: row.user_id, workout_date: row.workout_date, did_workout: row.did_workout };
            else next.push({ user_id: row.user_id, workout_date: row.workout_date, did_workout: row.did_workout });
            return next;
          });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [groupId]);

  const myDidToday = useMemo(() => {
    if (!me) return false;
    return workouts.some((w) => w.user_id === me.id && w.workout_date === today && w.did_workout);
  }, [workouts, me, today]);

  const streaks = useMemo(() => {
    const byUser = new Map<string, Set<string>>();
    for (const w of workouts) {
      if (!w.did_workout) continue;
      if (!byUser.has(w.user_id)) byUser.set(w.user_id, new Set());
      byUser.get(w.user_id)!.add(w.workout_date);
    }

    const out: Record<string, number> = {};
    for (const m of members) {
      out[m.user_id] = computeCurrentStreak(byUser.get(m.user_id) ?? new Set(), today);
    }
    return out;
  }, [workouts, members, today]);

  async function toggleToday() {
    if (!me) return;
    setError(null);

    const nextValue = !myDidToday;

    const res = await supabase.from("workouts").upsert(
      {
        group_id: groupId,
        user_id: me.id,
        workout_date: today,
        did_workout: nextValue,
      },
      { onConflict: "group_id,user_id,workout_date" }
    );

    if (res.error) setError(res.error.message);
  }

  return (
    <div style={{ maxWidth: 900, margin: "20px auto", fontFamily: "system-ui" }}>
      <button onClick={() => router.push("/groups")} style={{ marginBottom: 12 }}>
        ← Back
      </button>

      <h1 style={{ margin: 0 }}>{groupName || "Group"}</h1>
      <p style={{ marginTop: 6, color: "#555" }}>Today: {today}</p>

      <div style={{ border: "1px solid #eee", padding: 12, borderRadius: 12, display: "flex", justifyContent: "space-between" }}>
        <div>
          <b>Did you work out today?</b>
          <div style={{ color: "#666", fontSize: 13 }}>Tap to toggle. Syncs across everyone.</div>
        </div>
        <button onClick={toggleToday} style={{ padding: "10px 12px" }}>
          {myDidToday ? "✅ Logged" : "⬜ Not yet"}
        </button>
      </div>

      {error && <p style={{ color: "crimson" }}>{error}</p>}

      <h2 style={{ marginTop: 18 }}>Streaks</h2>
      <div style={{ display: "grid", gap: 10 }}>
        {members
          .slice()
          .sort((a, b) => (streaks[b.user_id] ?? 0) - (streaks[a.user_id] ?? 0))
          .map((m) => (
            <div key={m.user_id} style={{ border: "1px solid #eee", padding: 12, borderRadius: 12, display: "flex", justifyContent: "space-between" }}>
              <div>
                <div style={{ fontWeight: 700 }}>{m.user_id === me?.id ? "You" : m.user_id.slice(0, 8)}</div>
                <div style={{ fontSize: 12, color: "#666" }}>Role: {m.role}</div>
              </div>
              <div style={{ fontSize: 22, fontWeight: 800 }}>{streaks[m.user_id] ?? 0}</div>
            </div>
          ))}
      </div>
    </div>
  );
}