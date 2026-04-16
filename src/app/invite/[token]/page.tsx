import { redirect } from "next/navigation";
import { getSession } from "@/server/auth/session";
import { getInvitationByToken, getProjectById, getUserById, getRoleById } from "@/server/db/database";
import InviteClient from "./InviteClient";

interface Props { params: Promise<{ token: string }> }

export default async function InvitePage({ params }: Props) {
  const { token } = await params;
  const session = await getSession();
  if (!session) redirect(`/login?next=/invite/${token}`);

  const invitation = getInvitationByToken(token);
  if (!invitation || invitation.status !== "pending" || new Date(invitation.expiresAt) < new Date()) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ backgroundColor: "var(--bg)" }}>
        <div className="text-center">
          <div className="text-5xl mb-4">🚫</div>
          <h1 className="text-2xl font-bold mb-2">Приглашение недействительно</h1>
          <p className="text-sm mb-6" style={{ color: "var(--muted)" }}>Ссылка устарела или уже была использована</p>
          <a href={`/dashboard/${session.userId}`}
            className="btn-primary px-6 py-2.5 rounded-xl text-sm font-semibold no-underline">
            На главную
          </a>
        </div>
      </div>
    );
  }

  const project = getProjectById(invitation.projectId);
  const inviter = getUserById(invitation.invitedBy);
  const role    = invitation.roleId ? getRoleById(invitation.roleId) : null;

  if (!project) redirect(`/dashboard/${session.userId}`);

  // If targeted at specific user, verify
  if (invitation.targetUserId && invitation.targetUserId !== session.userId) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ backgroundColor: "var(--bg)" }}>
        <div className="text-center">
          <div className="text-5xl mb-4">🔒</div>
          <h1 className="text-2xl font-bold mb-2">Не для вас</h1>
          <p className="text-sm mb-6" style={{ color: "var(--muted)" }}>Это приглашение предназначено другому пользователю</p>
          <a href={`/dashboard/${session.userId}`}
            className="btn-primary px-6 py-2.5 rounded-xl text-sm font-semibold no-underline">
            На главную
          </a>
        </div>
      </div>
    );
  }

  return (
    <InviteClient
      token={token}
      project={{ id: project.id, name: project.name, color: project.color }}
      inviterName={inviter?.name ?? "Пользователь"}
      roleName={role?.name ?? null}
      userId={session.userId}
    />
  );
}
