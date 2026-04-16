import { NextRequest, NextResponse } from "next/server";
import {
  getProjectById, createInvitation, getUserById, getRoleById,
  createNotification, getMemberByUser, getRolesByProject,
} from "@/server/db/database";
import { getSessionFromRequest } from "@/server/auth/session";

/* POST — create invitation (link or user-specific) */
export async function POST(req: NextRequest) {
  const session = getSessionFromRequest(req);
  if (!session) return NextResponse.json({ error: "Не авторизован" }, { status: 401 });

  const { projectId, targetUserId, roleId } = await req.json();
  if (!projectId) return NextResponse.json({ error: "projectId обязателен" }, { status: 400 });

  const project = getProjectById(projectId);
  if (!project) return NextResponse.json({ error: "Проект не найден" }, { status: 404 });

  // Check permissions: only owner or manageEmployeeRoles
  const isOwner = project.userId === session.userId;
  if (!isOwner) {
    const m = getMemberByUser(projectId, session.userId);
    const r = m?.roleId ? getRoleById(m.roleId) : null;
    if (!r?.permissions.manageEmployeeRoles) return NextResponse.json({ error: "Нет прав" }, { status: 403 });
  }

  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(); // 7 days
  const invitation = createInvitation({
    projectId,
    invitedBy: session.userId,
    targetUserId: targetUserId || undefined,
    roleId: roleId || undefined,
    status: "pending",
    expiresAt,
  });

  // If targeting a specific user, send them a notification
  if (targetUserId) {
    const inviter = getUserById(session.userId);
    const role    = roleId ? getRoleById(roleId) : null;
    createNotification({
      userId: targetUserId,
      type: "project_invitation",
      title: "Приглашение в проект",
      message: `${inviter?.name ?? "Пользователь"} приглашает вас в проект «${project.name}»${role ? ` на должность «${role.name}»` : ""}`,
      read: false,
      projectId,
      invitationToken: invitation.token,
    });
  }

  return NextResponse.json({ invitation, token: invitation.token }, { status: 201 });
}
