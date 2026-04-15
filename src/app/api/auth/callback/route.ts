import { NextRequest, NextResponse } from "next/server";
import { upsertGoogleUser } from "@/server/db/database";
import { setSessionCookie } from "@/server/auth/session";

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  const code = searchParams.get("code");
  const error = searchParams.get("error");

  const baseUrl = process.env.NEXTAUTH_URL || `${req.nextUrl.protocol}//${req.nextUrl.host}`;

  if (error || !code) {
    return NextResponse.redirect(`${baseUrl}/login?error=google_denied`);
  }

  try {
    const redirectUri = `${baseUrl}/api/auth/callback`;

    /* ─── Exchange code for tokens ─── */
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: process.env.GOOGLE_CLIENT_ID!,
        client_secret: process.env.GOOGLE_CLIENT_SECRET!,
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
      }),
    });

    if (!tokenRes.ok) {
      console.error("Token exchange failed:", await tokenRes.text());
      return NextResponse.redirect(`${baseUrl}/login?error=token_exchange`);
    }

    const { access_token } = await tokenRes.json();

    /* ─── Get user info from Google ─── */
    const userRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: { Authorization: `Bearer ${access_token}` },
    });

    if (!userRes.ok) {
      return NextResponse.redirect(`${baseUrl}/login?error=user_info`);
    }

    const googleUser = await userRes.json();
    const { email, name, picture } = googleUser;

    if (!email) {
      return NextResponse.redirect(`${baseUrl}/login?error=no_email`);
    }

    /* ─── Upsert user in DB ─── */
    const user = upsertGoogleUser({ email, name: name || email, image: picture });

    /* ─── Create session & redirect ─── */
    const response = NextResponse.redirect(`${baseUrl}/dashboard/${user.id}`);
    return setSessionCookie(response, {
      userId: user.id,
      email: user.email,
      name: user.name,
      image: user.image,
    });
  } catch (err) {
    console.error("Google callback error:", err);
    return NextResponse.redirect(`${baseUrl}/login?error=server`);
  }
}
