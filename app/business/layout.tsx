import { BusinessShell } from "@/components/business/BusinessShell";
import { AlertHost } from "@/components/consolidated/AlertHost";

export default function BusinessLayout({ children }: { children: React.ReactNode }) {
  return (
    <BusinessShell>
      {children}
      <AlertHost />
    </BusinessShell>
  );
}
