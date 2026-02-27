import { NextResponse } from "next/server";
import { Resend } from "resend";
import { createClient } from "@supabase/supabase-js";

const resend = new Resend(process.env.RESEND_API_KEY!);

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const SUPABASE_ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const APP_URL = process.env.NEXT_PUBLIC_APP_URL!; // localhost in dev, vercel in prod

type Body = {
  inviteId: string;
  groupId: string;
  toEmail: string;
  accessToken: string; // Supabase session access token from client
};

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as Body;
    const { inviteId, groupId, toEmail, accessToken } = body;

    if (!inviteId || !groupId || !toEmail || !accessToken) {
      return NextResponse.json({ error: "Missing fields" }, { status: 400 });
    }

    // Create a server-side client *impersonating the user* via access token
    const supabase = createClient(SUPABASE_URL, SUPABASE_ANON, {
      global: { headers: { Authorization: `Bearer ${accessToken}` } },
    });

    // Verify token → get user
    const { data: userData, error: userErr } = await supabase.auth.getUser();
    if (userErr || !userData?.user) {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    }
    const userId = userData.user.id;

    // Verify inviter is OWNER of this group (prevents random logged-in users spamming invites)
    const ownerCheck = await supabase
      .from("group_members")
      .select("role")
      .eq("group_id", groupId)
      .eq("user_id", userId)
      .single();

    if (ownerCheck.error || ownerCheck.data?.role !== "owner") {
      return NextResponse.json({ error: "Not authorized to invite" }, { status: 403 });
    }

    // Fetch inviter name from profiles
    const profile = await supabase
      .from("profiles")
      .select("first_name,last_name")
      .eq("user_id", userId)
      .single();

    const first = profile.data?.first_name?.trim() || "Someone";
    const last = profile.data?.last_name?.trim() || "";
    const inviterName = `${first}${last ? " " + last : ""}`;

    // Fetch group name
    const group = await supabase.from("groups").select("name").eq("id", groupId).single();
    const groupName = group.data?.name ?? "your group";

    // Accept URL (we’ll pass inviteId so you can later auto-accept if you want)
    const acceptUrl = `${APP_URL}/accept?invite=${encodeURIComponent(inviteId)}`;

    // Send email
    await resend.emails.send({
      from: process.env.RESEND_FROM!,
      to: toEmail,
      subject: `You're invited to join “${groupName}” 💪`,
      html: `
        <div style="font-family: system-ui, -apple-system, Segoe UI, Roboto; line-height: 1.4">
          <h2 style="margin: 0 0 12px 0;">You're invited 💪</h2>
          <p style="margin: 0 0 12px 0;">
            <b>${inviterName}</b> invited you to join the workout group <b>“${groupName}”</b>.
          </p>

          <p style="margin: 0 0 16px 0;">
            <a href="${acceptUrl}" style="
              display: inline-block;
              padding: 10px 14px;
              background: #111;
              color: #fff;
              text-decoration: none;
              border-radius: 10px;
              font-weight: 700;
            ">Accept invite</a>
          </p>

          <p style="margin: 0; color: #555; font-size: 13px;">
            Log in with <b>${toEmail}</b> to accept. If the button doesn't work, paste this link:
            <br/>
            <span>${acceptUrl}</span>
          </p>
        </div>
      `,
    });

    return NextResponse.json({ ok: true });
  } catch (e: any) {
    console.error(e);
    return NextResponse.json({ error: e?.message ?? "Unknown error" }, { status: 500 });
  }
}