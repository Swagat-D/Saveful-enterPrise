"use client";

/** Who can sell and who can buy (R-SM-PER-01). Head office changes it; an Enterprise Admin only looks. */
import { useState } from "react";
import { Users } from "lucide-react";
import { card, INK, LINE, MUTED } from "@/components/savers/dashboard/kit";
import { SellMoreGate } from "@/components/sell-more/Gate";
import { Loaded, SmCheckbox, SmEmpty, SmNotice, SmPage, useDone } from "@/components/sell-more/kit";
import { useSellMore } from "@/components/sell-more/SellMoreWorkspace";
import { useAction } from "@/components/sell-more/useAction";
import { useLoad } from "@/components/sell-more/useLoad";
import { sellMoreCopy } from "@/lib/sell-more/copy";
import { isRefusedWrite, sellMoreErrorMessage } from "@/lib/sell-more/errors";
import { listMembers, updateMember } from "@/lib/sellMoreApi";
import type { SellMoreMember } from "@/lib/sellMoreTypes";
import { cn } from "@/lib/utils";

const T = sellMoreCopy.people;

export function PeopleScreen() {
  const ws = useSellMore();
  const state = useLoad(ws.setup ? "members" : null, listMembers);
  const { run, busy } = useAction();
  const [done, setDone] = useDone(4000);
  const [problem, setProblem] = useState<string | null>(null);
  const crumbs = [{ label: sellMoreCopy.dashboard, href: ws.homeHref }, { label: sellMoreCopy.nav.label, href: ws.href() }, { label: T.title }];

  const change = (member: SellMoreMember, next: { canSell: boolean; canBuy: boolean }) => {
    setProblem(null);
    void run(`member-${member.userId}`, next, () => updateMember(member.userId, next), {
      onDone: (saved) => {
        setDone(sellMoreCopy.saved);
        state.setData((state.data ?? []).map((row) => (row.userId === member.userId ? { ...row, ...next, ...saved } : row)));
      },
      onError: (e) => {
        setProblem(isRefusedWrite(e) ? T.refused : `${T.failed(member.name)} ${sellMoreErrorMessage(e)}`);
        return true;
      },
    });
  };

  return (
    <SmPage crumbs={crumbs} title={T.title} subtitle={T.subtitle}>
      <SellMoreGate need="trade">
        {problem ? <SmNotice tone="danger" title={problem} /> : done ? <SmNotice tone="success" title={done} /> : null}
        <Loaded state={state}>
          {(members) =>
            members.length === 0 ? (
              <SmEmpty icon={<Users className="h-5 w-5" />} title={T.empty}>
                {T.emptyBody}
              </SmEmpty>
            ) : (
              <>
                <div className={cn(card, "overflow-x-auto")}>
                  <table className="w-full min-w-[560px] border-collapse text-left">
                    <thead className="bg-[#F7F5F0]">
                      <tr className={cn("font-saveful-semibold text-[11px]", MUTED)}>
                        <th scope="col" className="px-3.5 py-2.5 font-normal">
                          {T.name}
                        </th>
                        <th scope="col" className="px-3.5 py-2.5 font-normal">
                          {T.site}
                        </th>
                        <th scope="col" className="w-[110px] px-3.5 py-2.5 font-normal">
                          {T.canSell}
                        </th>
                        <th scope="col" className="w-[110px] px-3.5 py-2.5 font-normal">
                          {T.canBuy}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {members.map((member) => {
                        const fixed = member.locked || !ws.headOffice || ws.viewOnly;
                        const waiting = busy === `member-${member.userId}`;
                        return (
                          <tr key={member.userId} className={cn("border-t align-middle", LINE)} aria-busy={waiting || undefined}>
                            <td className="px-3.5 py-3">
                              <span className={cn("block break-words font-saveful-semibold text-[13px]", INK)}>{member.name}</span>
                              <span className={cn("block font-saveful text-[11.5px]", MUTED)}>{member.role}</span>
                            </td>
                            <td className={cn("break-words px-3.5 py-3 font-saveful text-[12.5px]", INK)}>{member.siteName ?? "–"}</td>
                            {(["canSell", "canBuy"] as const).map((right) => (
                              <td key={right} className="px-3.5 py-3">
                                <SmCheckbox
                                  checked={member[right]}
                                  disabled={fixed || busy !== null}
                                  onChange={(on) => change(member, { canSell: member.canSell, canBuy: member.canBuy, [right]: on })}
                                >
                                  <span className="sr-only">{right === "canSell" ? T.canSellFor(member.name) : T.canBuyFor(member.name)}</span>
                                </SmCheckbox>
                              </td>
                            ))}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                {members.some((member) => member.locked) ? (
                  <p className={cn("font-saveful text-[12px] leading-[1.45]", MUTED)}>{`${T.headOffice} ${T.fixed}`}</p>
                ) : null}
              </>
            )
          }
        </Loaded>
      </SellMoreGate>
    </SmPage>
  );
}
