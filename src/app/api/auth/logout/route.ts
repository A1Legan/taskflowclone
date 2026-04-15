import { NextRequest, NextResponse } from "next/server";
import { clearSessionCookie } from "@/server/auth/session";

export async function GET(req: NextRequest) {
  const baseUrl = process.env.NEXTAUTH_URL || `${req.nextUrl.protocol}//${req.nextUrl.host}`;
  const response = NextResponse.redirect(`${baseUrl}/login`);
  return clearSessionCookie(response);
}
