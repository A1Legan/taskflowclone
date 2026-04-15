import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { signToken, verifyToken, type SessionPayload } from "./jwt";

const COOKIE_NAME = "tf_session";
const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: 7 * 24 * 60 * 60, // 7 days in seconds
};

/* ─── Server Component helper ─── */
export async function getSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  if (!token) return null;
  return verifyToken(token);
}

/* ─── API Route helper (from Request) ─── */
export function getSessionFromRequest(req: NextRequest): SessionPayload | null {
  const token = req.cookies.get(COOKIE_NAME)?.value;
  if (!token) return null;
  return verifyToken(token);
}

/* ─── Set session cookie on a Response ─── */
export function setSessionCookie(
  response: NextResponse,
  payload: Omit<SessionPayload, "exp">
): NextResponse {
  const token = signToken(payload);
  response.cookies.set(COOKIE_NAME, token, COOKIE_OPTIONS);
  return response;
}

/* ─── Clear session cookie ─── */
export function clearSessionCookie(response: NextResponse): NextResponse {
  response.cookies.set(COOKIE_NAME, "", { ...COOKIE_OPTIONS, maxAge: 0 });
  return response;
}
