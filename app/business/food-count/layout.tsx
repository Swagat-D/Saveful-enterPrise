import { MfcGate } from "@/components/mfc/MfcGate";

export default function FoodCountLayout({ children }: { children: React.ReactNode }) {
  return <MfcGate>{children}</MfcGate>;
}
