import { BillingCard } from "@/components/business/BillingCard";

export default function BillingCancelledPage() {
  return (
    <BillingCard
      icon="cancelled"
      title="Checkout cancelled"
      body="No payment was taken. You can choose a plan again whenever you're ready."
      action={{ href: "/business/plans", label: "Back to plans" }}
    />
  );
}
