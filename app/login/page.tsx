"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AdminLoginForm } from "@/components/auth/AdminLoginForm";
import { AuthLoginForm } from "@/components/auth/AuthLoginForm";
import { SavefulPageLoader } from "@/components/ui/SavefulPageLoader";
import { homePath, login, loginAdmin, useSession, type SessionUser } from "@/lib/auth";
import { loginBusiness, useBusinessSession } from "@/lib/businessAuth";
import { enterpriseWorkspaceOf, readReturnPath, sellMorePathIn, withReturnPath } from "@/lib/sell-more/returnPath";
import type { PortalKind } from "@/types/auth";

export default function LoginPage() {
  return (
    <Suspense fallback={<SavefulPageLoader message="Opening sign in…" />}>
      <LoginScreen />
    </Suspense>
  );
}

function enterpriseHome(user: SessionUser, returnTo: string | null) {
  const workspace = enterpriseWorkspaceOf(user);
  return returnTo && workspace ? sellMorePathIn(workspace, returnTo) : homePath(user);
}

function LoginScreen() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [portal, setPortal] = useState<PortalKind | null>(() => {
    const value = searchParams.get("portal");
    return value === "admin" || value === "enterprise" || value === "business" ? value : null;
  });

  const session = useSession();
  const business = useBusinessSession();
  // The Sell More page someone was on their way to (a link in an email); null for everything else.
  const returnTo = readReturnPath(searchParams);
  const businessHome = returnTo ? sellMorePathIn("business", returnTo) : "/business/home";
  const chooser = withReturnPath("/", returnTo);

  useEffect(() => {
    const value = searchParams.get("portal");
    const next = value === "admin" || value === "enterprise" || value === "business" ? value : null;
    setPortal(next);
    if (!next) router.replace(chooser);
  }, [chooser, router, searchParams]);

  useEffect(() => {
    if (portal === "business" && business) {
      router.replace(businessHome);
      return;
    }
    if (portal === "enterprise" && session?.portal === "enterprise") {
      router.replace(enterpriseHome(session, returnTo));
      return;
    }
    if (portal === "admin" && session?.portal === "admin") {
      router.replace(homePath(session));
    }
  }, [business, businessHome, portal, returnTo, router, session]);

  const openingWorkspace =
    (portal === "business" && Boolean(business)) ||
    (portal === "enterprise" && session?.portal === "enterprise") ||
    (portal === "admin" && session?.portal === "admin");

  if (!portal || openingWorkspace) {
    return <SavefulPageLoader message={portal ? "Opening your workspace…" : "Opening sign in…"} />;
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#FAF7F0] px-4 py-10">
      <div className="w-full max-w-[420px]">
        {portal === "enterprise" ? (
          <AuthLoginForm
            config={{
              title: "Welcome back",
              subtitle: "Sign in to access your Enterprise workspace.",
              emailPlaceholder: "you@yourbusiness.com",
              badge: "Enterprise",
              initialEmail: searchParams.get("email") ?? "",
              initialInfo: searchParams.get("activated")
                ? "Your account is ready. Sign in with the password you created."
                : searchParams.get("already")
                  ? "This account is already active. Sign in to continue."
                  : "",
              helperText: "Need access to your organisation? Contact your Enterprise Administrator.",
              backPrompt: "Not an Enterprise user?",
              backLabel: "Back to portal selection",
              onBack: () => router.push(chooser),
              onSubmit: async (credentials) => {
                const user = await login(credentials);
                router.replace(enterpriseHome(user, returnTo));
              },
            }}
          />
        ) : null}

        {portal === "business" ? (
          <AuthLoginForm
            config={{
              title: "Welcome back",
              subtitle: "Sign in to list surplus food, manage collections and track your impact.",
              emailPlaceholder: "you@yourbusiness.com",
              badge: "Surplus food",
              registerPrompt: "Don't have an account?",
              registerActionLabel: "Register now",
              onRegister: () => router.push("/business/register"),
              backPrompt: "Not here to list surplus?",
              backLabel: "Back to portal selection",
              onBack: () => router.push(chooser),
              onSubmit: async (credentials) => {
                await loginBusiness(credentials.email, credentials.password);
                router.replace(businessHome);
              },
            }}
          />
        ) : null}

        {portal === "admin" ? (
          <AdminLoginForm
            onBack={() => router.push("/")}
            onSubmit={async (credentials) => {
              await loginAdmin(credentials);
              router.push("/admin/dashboard");
            }}
          />
        ) : null}
      </div>
    </div>
  );
}
