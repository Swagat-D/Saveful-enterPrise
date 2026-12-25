"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Sidebar, SidebarBody, SidebarLink, collectNavHrefs } from "./sidebar";
import { AppHeader } from "./AppHeader";
import { ChevronDown, LogOut } from "lucide-react";
import Image from "next/image";
import { DashboardLayoutProps } from "@/types/sidebar";
import { STORE_LINKS } from "@/lib/businessTypes";
import { cn } from "@/lib/utils";

export function DashboardLayout({ config, children }: DashboardLayoutProps) {
  const [open, setOpen] = useState(false);
  const navHrefs = collectNavHrefs(config.links);
  const showAppDownload = config.showAppDownload ?? config.role === "business";

  return (
    <div className="flex h-screen w-full flex-col overflow-hidden bg-[#F7F6F2]">
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden md:flex-row">
        <Sidebar
          open={open}
          setOpen={setOpen}
          animate={false}
          persistent
          brandLabel={config.role === "admin" ? "Admin" : config.role === "business" ? "Business" : "Enterprise"}
        >
          <SidebarBody className="justify-between gap-0">
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
              <div className="mb-5 shrink-0 px-1">
                <Logo
                  href={
                    config.homeHref ??
                    (config.role === "admin"
                      ? "/admin/dashboard"
                      : config.role === "business"
                        ? "/business/home"
                        : "/dashboard")
                  }
                />
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden pr-2 scrollbar-thin scrollbar-thumb-saveful-purple/30 scrollbar-track-transparent hover:scrollbar-thumb-saveful-purple/50">
                <div className="flex flex-col gap-1 px-1 pb-2">
                  {config.links.some((link) => link.group) ? (
                    <GroupedLinks links={config.links} navHrefs={navHrefs} />
                  ) : (
                    config.links.map((link, idx) => <SidebarLink key={idx} link={link} navHrefs={navHrefs} />)
                  )}
                </div>
              </div>

              {showAppDownload ? <GetTheApp /> : null}

              {config.onLogout ? (
                <div className="shrink-0 border-t border-[#ECE9E1] px-1 pt-3">
                  <button
                    type="button"
                    onClick={config.onLogout}
                    className="flex h-10 w-full items-center gap-3 rounded-lg px-3 font-saveful text-sm text-[#4F4E4A] transition hover:bg-red-50 hover:text-red-700"
                  >
                    <LogOut className="h-[18px] w-[18px] shrink-0" />
                    Sign out
                  </button>
                </div>
              ) : null}
            </div>

          </SidebarBody>
        </Sidebar>
        <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <div className="relative z-40 shrink-0">
            <AppHeader
              userName={config.userName}
              userEmail={config.userEmail}
              roleLabel={
                config.roleLabel ||
                (config.role === "admin" ? "Platform admin" : config.role === "business" ? "Business" : "Enterprise admin")
              }
              organization={config.organization}
              organizationLogo={config.organizationLogo}
              portalCaption={
                config.portalCaption ??
                (config.role === "admin" ? "Admin" : config.role === "business" ? "Business" : "Enterprise")
              }
              profileHref={
                config.profileHref ??
                (config.role === "admin" ? "/admin/account" : config.role === "business" ? "/business/account" : "/account")
              }
              onLogout={config.onLogout}
              showAppDownload={showAppDownload}
              context={config.headerContext}
            />
          </div>
          <div className="relative z-0 min-h-0 flex-1 overflow-y-auto scrollbar-thin scrollbar-thumb-saveful-purple/30 scrollbar-track-transparent hover:scrollbar-thumb-saveful-purple/50">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}

/** The admin menu: links under small headings. A heading opens and closes its links; the page you are on is always in sight. */
function GroupedLinks({ links, navHrefs }: { links: DashboardLayoutProps["config"]["links"]; navHrefs: string[] }) {
  const pathname = usePathname();
  const [closed, setClosed] = useState<Record<string, boolean>>({});
  const groups: { name?: string; links: typeof links }[] = [];
  for (const link of links) {
    const last = groups.at(-1);
    if (last && last.name === link.group) last.links.push(link);
    else groups.push({ name: link.group, links: [link] });
  }
  return groups.map((group, index) => {
    const items = group.links.map((link) => <SidebarLink key={link.href} link={link} navHrefs={navHrefs} className="h-9" />);
    if (!group.name) return <div key={index}>{items}</div>;
    const name = group.name;
    const here = group.links.some((link) => {
      const path = link.href.split("?")[0];
      return pathname === path || pathname.startsWith(`${path}/`);
    });
    const open = !(closed[name] ?? false);
    return (
      <div key={name} className="mt-3">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setClosed((value) => ({ ...value, [name]: open }))}
          className="flex h-7 w-full items-center justify-between rounded-lg px-3 font-saveful-semibold text-[13px] text-[#8C8A83] transition hover:text-[#1A1A1B]"
        >
          {name}
          <ChevronDown className={cn("h-3.5 w-3.5 transition", !open && "-rotate-90")} aria-hidden />
        </button>
        {open ? items : here ? items.filter((_, i) => { const path = group.links[i].href.split("?")[0]; return pathname === path || pathname.startsWith(`${path}/`); }) : null}
      </div>
    );
  });
}

const Logo = ({ href }: { href: string }) => (
  <Link href={href} className="flex h-11 items-center rounded-lg px-2 transition hover:bg-black/[0.03]">
    <span className="relative h-9 w-[128px]">
      <Image src="/logo.png" alt="Saveful for Business" fill sizes="128px" className="object-contain object-left" priority />
    </span>
  </Link>
);

/** Phone menu only: on wider screens the same pointer sits in the top bar. */
function GetTheApp() {
  return (
    <div className="mb-3 shrink-0 rounded-xl border border-[#ECE9E1] bg-white px-3 py-3 lg:hidden">
      <p className="font-saveful-semibold text-[13px] text-[#1A1A1B]">Get the Saveful app</p>
      <p className="mt-0.5 font-saveful text-xs leading-snug text-[#6B6A65]">List surplus and confirm pickups on your phone.</p>
      <div className="mt-2.5 flex gap-1.5">
        <a href={STORE_LINKS.appStore} target="_blank" rel="noreferrer" className="flex h-8 flex-1 items-center justify-center rounded-lg bg-[#1A1A1B] font-saveful-semibold text-xs text-white transition hover:bg-black">
          App Store
        </a>
        <a href={STORE_LINKS.playStore} target="_blank" rel="noreferrer" className="flex h-8 flex-1 items-center justify-center rounded-lg bg-[#1A1A1B] font-saveful-semibold text-xs text-white transition hover:bg-black">
          Google Play
        </a>
      </div>
    </div>
  );
}
