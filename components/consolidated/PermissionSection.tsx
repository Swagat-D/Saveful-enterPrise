"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { errorStatus } from "@/lib/s4bClient";
import { consolidatedService } from "@/lib/consolidated/service";
import type { PermissionUser } from "@/lib/consolidated/types";
import { showErrorAlert } from "@/lib/ui/alerts";
import { palette } from "@/lib/ui/palette";
import { IconBubble, T, Toggle, cc } from "@/components/consolidated/ui";

function eligible(user: PermissionUser) {
  if (user.eligible === true) return true;
  if (user.eligible === false) return false;
  const org = String(user.orgRole || "").toUpperCase();
  const site = String(user.siteRole || user.role || "").toUpperCase();
  if (org === "ORG_ADMIN" || site === "SITE_ADMIN") return true;
  return user.canManage;
}

function isOwner(user: PermissionUser) {
  return String(user.orgRole || "").toUpperCase() === "SUPER_ADMIN";
}

/** Who may manage Consolidated Collections (Manage access). Hidden while the API has the feature off. */
export function ConsolidatedPermissionSection() {
  const [users, setUsers] = useState<PermissionUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [hidden, setHidden] = useState(false);
  const [pendingId, setPendingId] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      setUsers(await consolidatedService.getPermissions());
    } catch (error) {
      const status = errorStatus(error);
      if (status === 404 || status === 403) {
        setUsers([]);
        setHidden(status === 404);
        return;
      }
      showErrorAlert(error, "Could not load collection permissions");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const toggle = async (user: PermissionUser, next: boolean) => {
    const previous = user.canManage;
    setUsers((rows) => rows.map((row) => (row.id === user.id ? { ...row, canManage: next } : row)));
    setPendingId(user.id);
    try {
      await consolidatedService.setPermission(user.id, next);
    } catch (error) {
      setUsers((rows) => rows.map((row) => (row.id === user.id ? { ...row, canManage: previous } : row)));
      showErrorAlert(error, "Could not update permission");
    } finally {
      setPendingId(null);
    }
  };

  if (hidden) return null;

  return (
    <section className="flex flex-col gap-3 rounded-2xl border bg-white p-4 sm:p-5" style={{ borderColor: cc.hairline }}>
      <div className="flex items-start gap-3">
        <IconBubble name="git-merge-outline" size={38} />
        <div className="min-w-0 flex-1">
          <T variant="bodyBold">Consolidated Collections managers</T>
          <T variant="meta" color={palette.stone}>
            Managers set up collection groups, schedule collections and publish them to charities.
          </T>
        </div>
      </div>
      {loading ? <Loader2 className="mx-auto h-5 w-5 animate-spin" color={palette.kale} /> : null}
      {!loading && users.length === 0 ? (
        <T variant="bodySmall" color={palette.stone}>
          No users to show yet.
        </T>
      ) : null}
      {users.map((user) => {
        const owner = isOwner(user);
        const enabled = !owner && eligible(user);
        const on = owner ? true : user.canManage;
        return (
          <div key={user.id} className="flex items-center gap-3 border-t pt-3" style={{ borderColor: cc.hairline }}>
            <span
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full font-saveful-bold text-xs"
              style={{ backgroundColor: on ? palette.kale : cc.tintStrong, color: on ? "#fff" : palette.kale }}
            >
              {user.name
                .split(/\s+/)
                .map((part) => part[0])
                .slice(0, 2)
                .join("")
                .toUpperCase() || "·"}
            </span>
            <div className="min-w-0 flex-1">
              <T variant="bodyBold" clamp={1}>
                {user.name}
              </T>
              {owner ? (
                <T variant="meta" color={palette.kale}>
                  Owner · always a manager
                </T>
              ) : !enabled ? (
                <T variant="meta" color={palette.stone}>
                  Needs Org Admin or Site Admin role
                </T>
              ) : user.email ? (
                <T variant="meta" color={palette.stone} clamp={1}>
                  {user.email}
                </T>
              ) : null}
            </div>
            <Toggle
              value={on}
              disabled={!enabled || pendingId === user.id}
              label={`${user.name} can manage Consolidated Collections`}
              onChange={(value) => void toggle(user, value)}
            />
          </div>
        );
      })}
    </section>
  );
}
