import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

export const metadata: Metadata = { title: "Page not found | Saveful for Business" };

/** Any address that doesn't exist, in every workspace. "/" leads a signed-in person on to their own workspace. */
export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#FAF9F6] px-6 py-12 text-center">
      <Image src="/logo.png" alt="Saveful for Business" width={150} height={49} priority className="h-auto w-[150px]" />
      <h1 className="mt-8 font-saveful-bold text-[24px] leading-tight text-[#1D1D1B]">Page not found</h1>
      <p className="mt-2 max-w-sm font-saveful text-[14px] leading-[1.5] text-[#6B6B6B]">
        This page doesn’t exist or has moved. Check the address, or start again from your workspace.
      </p>
      <Link
        href="/"
        className="mt-6 inline-flex h-9 items-center justify-center rounded-[8px] bg-[#2D5F4F] px-4 font-saveful-semibold text-[13px] text-white transition-colors hover:bg-[#244D40] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2D5F4F]"
      >
        Go to your workspace
      </Link>
    </main>
  );
}
