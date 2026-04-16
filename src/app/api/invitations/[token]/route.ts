import { NextRequest, NextResponse } from "next/server";
import { getInvitationByToken, getProjectById, getUserById, getRoleById } from "@/server/db/database";
import { getSessionFromRequest } from "@/server/auth/session";

interface Ctx { params: Promise<{ token: string }> }

/* GET — get invitation details by token */
export async function GET(req: NextRequest, { params }: Ctx) {
  const session = getSessionFromRequest(req);
  if (!session) return NextResponse.json({ error: "Не авторизован" }, { status: 401 });
  const { token } = await params;

  const invitation = getInvitationByToken(token);
  if (!invitation) return NextResponse.json({ error: "Приглашение не найдено" }, { status: 404 });
  if (invitation.status !== "pending") return NextResponse.json({ error: "Приглашение недействительно" }, { status: 410 });
  if (new Date(invitation.expiresAt) < new Date()) return NextResponse.json({ error: "Приглашение истекло" }, { status: 410 });

  const project = getProjectById(invitation.projectId);
  const inviter = getUserById(invitation.invitedBy);
  const role    = invitation.roleId ? getRoleById(invitation.roleId) : null;

  return NextResponse.json({ invitation, project, inviter, role });
}
