import { redirect } from "next/navigation";

/** A site admin's account is their Enterprise account. */
export default function SiteAccountPage() {
  redirect("/account");
}
