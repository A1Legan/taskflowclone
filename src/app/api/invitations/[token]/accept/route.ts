import { NextRequest, NextResponse } from "next/server";
import {
  getInvitationByToken, updateInvitationStatus, addProjectMember,
  getProjectById, getUserById, getRoleById, createNotification,
} from "@/server/db/database";
import { getSessionFromRequest } from "@/server/auth/session";

interface Ctx { params: Promise<{ token: string }> }

/* POST — accept invitation */
export async function POST(req: NextRequest, { params }: Ctx) {
  const session = getSessionFromRequest(req);
  if (!session) return NextResponse.json({ error: "Не авторизован" }, { status: 401 });
  const { token } = await params;

  const invitation = getInvitationByToken(token);
  if (!invitation) return NextResponse.json({ error: "Приглашение не найдено" }, { status: 404 });
  if (invitation.status !== "pending") return NextResponse.json({ error: "Приглашение уже использовано" }, { status: 410 });
  if (new Date(invitation.expiresAt) < new Date()) {
    updateInvitationStatus(invitation.id, "expired");
    return NextResponse.json({ error: "Приглашение истекло" }, { status: 410 });
  }
  // If targeted, verify it's the right user
  if (invitation.targetUserId && invitation.targetUserId !== session.userId) {
    return NextResponse.json({ error: "Приглашение предназначено другому пользователю" }, { status: 403 });
  }

  const result = addProjectMember({
    projectId: invitation.projectId,
    userId: session.userId,
    roleId: invitation.roleId || null,
    invitedBy: invitation.invitedBy,
  });
  if (result === "already_member") {
    updateInvitationStatus(invitation.id, "accepted");
    return NextResponse.json({ error: "Вы уже участник проекта" }, { status: 409 });
  }

  updateInvitationStatus(invitation.id, "accepted");

  // Notify project owner
  const project = getProjectById(invitation.projectId);
  const joiner  = getUserById(session.userId);
  const role    = invitation.roleId ? getRoleById(invitation.roleId) : null;
  if (project && project.userId !== session.userId) {
    createNotification({
      userId: project.userId,
      type: "project_invitation",
      title: "Новый участник",
      message: `${joiner?.name ?? "Пользователь"} присоединился к проекту «${project.name}»${role ? ` (${role.name})` : ""}`,
      read: false,
      projectId: invitation.projectId,
    });
  }

  return NextResponse.json({ success: true, projectId: invitation.projectId });
}
