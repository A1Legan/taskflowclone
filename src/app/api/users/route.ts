import { NextRequest, NextResponse } from "next/server";
import { getAllUsers } from "@/server/db/database";
import { getSessionFromRequest } from "@/server/auth/session";

/* ─── GET — list all registered users (safe fields only) ─── */
export async function GET(req: NextRequest) {
  try {
    const session = getSessionFromRequest(req);
    if (!session) return NextResponse.json({ error: "Не авторизован" }, { status: 401 });

    const users = getAllUsers();
    return NextResponse.json({ users });
  } catch (err) {
    console.error("[GET /api/users]", err);
    return NextResponse.json({ error: "Внутренняя ошибка сервера" }, { status: 500 });
  }
}
