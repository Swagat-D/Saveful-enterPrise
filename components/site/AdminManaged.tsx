import Link from "next/link";
import { ShieldCheck } from "lucide-react";

/** Plans, access and new locations belong to the whole organisation, so the Enterprise admin manages them. */
export function AdminManaged({ title }: { title: string }) {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center px-6 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EEF5F1] text-saveful-green">
        <ShieldCheck className="h-6 w-6" />
      </span>
      <h1 className="mt-4 font-saveful-bold text-xl text-[#1A1A1B]">{title} are managed by your Enterprise admin</h1>
      <p className="mt-2 font-saveful text-sm leading-relaxed text-[#6B6A65]">
        These settings cover every site in your organisation. Ask your Enterprise admin if something needs to change.
      </p>
      <Link href="/site/home" className="mt-5 font-saveful-semibold text-sm text-saveful-green hover:underline">
        Back to your site
      </Link>
    </div>
  );
}
