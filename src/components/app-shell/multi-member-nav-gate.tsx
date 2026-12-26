import { getRequestShellSnapshot } from "@/features/home/request-shell-snapshot";

export async function MultiMemberNavGate({
  children,
}: {
  children: React.ReactNode;
}) {
  const snapshot = await getRequestShellSnapshot();

  if (snapshot.activeMemberCount < 2) return null;

  return children;
}
