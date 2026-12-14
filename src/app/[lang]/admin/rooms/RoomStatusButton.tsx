"use client";

import { useActionState } from "react";
import { PendingButton } from "@/components/admin/PendingButton";
import type { RoomStatus } from "@/lib/rooms/roomData";
import { changeRoomStatus, type StatusChangeState } from "./actions";

type Props = {
  lang: string;
  id: string;
  to: RoomStatus;
  label: string;
  savingLabel: string;
  results: Record<NonNullable<StatusChangeState["result"]>, string>;
};

/** Marks one room as available or under maintenance. */
export function RoomStatusButton({ lang, id, to, label, savingLabel, results }: Props) {
  const [state, action] = useActionState(changeRoomStatus.bind(null, lang, id, to), { attempt: 0 });
  return (
    <form action={action}>
      <PendingButton label={label} pendingLabel={savingLabel} variant="secondary" />
      {state.result ? (
        <p role="alert" className="mt-2 font-semibold">
          {results[state.result]}
        </p>
      ) : null}
    </form>
  );
}
