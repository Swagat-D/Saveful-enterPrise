"use client";

import { useParams } from "next/navigation";
import { GroupForm } from "@/components/consolidated/GroupForm";

export default function EditGroupPage() {
  const { groupId } = useParams<{ groupId: string }>();
  return <GroupForm groupId={Number(groupId)} />;
}
