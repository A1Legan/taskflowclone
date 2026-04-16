import { redirect } from "next/navigation";
import { getSession } from "@/server/auth/session";
import {
  getUserById, getProjectById, getProjectsByUser, getTasksByProject,
  getProjectMembers, getRolesByProject, getUserNotifications,
  getMemberByUser, getRoleById, getAllUsers,
} from "@/server/db/database";
import TaskBoard from "./TaskBoard";

interface Props {
  params: Promise<{ userId: string; projectId: string }>;
}

export default async function ProjectPage({ params }: Props) {
  const { userId, projectId } = await params;

  /* ─── Auth guard ─── */
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.userId !== userId) redirect(`/dashboard/${session.userId}`);

  /* ─── Data ─── */
  const user = getUserById(userId);
  if (!user) redirect("/login");

  const project = getProjectById(projectId);
  if (!project) redirect(`/dashboard/${userId}`);

  /* ─── Access guard: must be owner OR accepted member ─── */
  const isOwner       = project.userId === userId;
  const currentMember = getMemberByUser(projectId, userId) ?? null;
  if (!isOwner && !currentMember) redirect(`/dashboard/${userId}`);

  const allProjects = getProjectsByUser(userId);
  const roles       = getRolesByProject(projectId);
  const members     = getProjectMembers(projectId);
  const allUsers    = getAllUsers();
  const currentRole   = currentMember?.roleId ? (getRoleById(currentMember.roleId) ?? null) : null;

  /* ─── Filter tasks by permission ─── */
  let tasks = getTasksByProject(projectId);
  if (!isOwner && currentRole?.permissions.seeOnlyAssignedTasks) {
    tasks = tasks.filter((t) => (t.participants ?? []).includes(userId));
  }

  /* ─── Enrich members with user info + role ─── */
  const enrichedMembers = members.map((m) => ({
    ...m,
    user: allUsers.find((u) => u.id === m.userId) ?? { id: m.userId, name: "Неизвестно", email: "", image: undefined as string | undefined },
    role: m.roleId ? (getRoleById(m.roleId) ?? null) : null,
  }));

  /* ─── Notifications ─── */
  const notifications = getUserNotifications(userId);

  return (
    <TaskBoard
      initialTasks={tasks}
      project={project}
      allProjects={allProjects}
      userId={userId}
      userName={user.name}
      userEmail={user.email}
      userImage={user.image}
      isOwner={isOwner}
      currentRole={currentRole ?? null}
      initialMembers={enrichedMembers}
      initialRoles={roles}
      initialNotifications={notifications}
    />
  );
}
