import { SiteWorkspaceShell } from "@/components/site/SiteWorkspaceShell";

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return <SiteWorkspaceShell>{children}</SiteWorkspaceShell>;
}
