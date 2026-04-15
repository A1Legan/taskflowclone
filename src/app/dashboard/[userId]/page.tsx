import { redirect } from "next/navigation";
import { getSession } from "@/server/auth/session";
import { getUserById, getProjectsByUser, getTasksByProject } from "@/server/db/database";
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

  const projects = getProjectsByUser(userId);
  const projectsWithCounts = projects.map((p) => ({
    ...p,
    taskCount: getTasksByProject(p.id).length,
  }));

  return (
    <ProfileClient
      userId={userId}
      userName={user.name}
      userEmail={user.email}
      userImage={user.image}
      initialProjects={projectsWithCounts}
    />
  );
}
