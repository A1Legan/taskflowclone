import { redirect } from "next/navigation";
import { getSession } from "@/server/auth/session";
import { getUserById, getProjectsByUser, getProjectsMemberOf, getTasksByProject, getUserNotifications } from "@/server/db/database";
import ProfileClient from "./ProfileClient";

interface Props {
  params: Promise<{ userId: string }>;
}

export default async function ProfilePage({ params }: Props) {
  const { userId } = await params;

  /* ─── Auth guard ─── */
  const session = await getSession();
  if (!session) redirect("/login");

  /* ─── Ownership guard ─── */
  if (session.userId !== userId) redirect(`/dashboard/${session.userId}`);

  /* ─── Fetch user & projects ─── */
  const user = getUserById(userId);
  if (!user) redirect("/login");

  const ownedProjects = getProjectsByUser(userId).map((p) => ({
    ...p, taskCount: getTasksByProject(p.id).length,
  }));
  const memberProjects = getProjectsMemberOf(userId).map((p) => ({
    ...p, taskCount: getTasksByProject(p.id).length,
  }));
  const notifications = getUserNotifications(userId);

  return (
    <ProfileClient
      userId={userId}
      userName={user.name}
      userEmail={user.email}
      userImage={user.image}
      initialOwnedProjects={ownedProjects}
      initialMemberProjects={memberProjects}
      initialNotifications={notifications}
    />
  );
}
