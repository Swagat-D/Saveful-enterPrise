import { CollectionsGate } from "@/components/consolidated/CollectionsGate";

export default function CollectionsLayout({ children }: { children: React.ReactNode }) {
  return <CollectionsGate>{children}</CollectionsGate>;
}
