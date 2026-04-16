import { NextRequest, NextResponse } from "next/server";
import { getUserNotifications, markNotificationRead, markAllNotificationsRead } from "@/server/db/database";
import { getSessionFromRequest } from "@/server/auth/session";

/* GET — user's notifications */
export async function GET(req: NextRequest) {
  const session = getSessionFromRequest(req);
  if (!session) return NextResponse.json({ error: "Не авторизован" }, { status: 401 });
  const notifs = getUserNotifications(session.userId);
  return NextResponse.json({ notifications: notifs });
}

/* PATCH — mark read */
export async function PATCH(req: NextRequest) {
  const session = getSessionFromRequest(req);
  if (!session) return NextResponse.json({ error: "Не авторизован" }, { status: 401 });
  const body = await req.json();
  if (body.markAllRead) {
    markAllNotificationsRead(session.userId);
  } else if (body.id) {
    markNotificationRead(body.id, session.userId);
  }
  return NextResponse.json({ success: true });
}
