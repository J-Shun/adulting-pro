import type { Metadata } from "next";

import { HandbookList } from "@/features/emergency/components/handbook-list";
import { HANDBOOKS } from "@/features/emergency/handbooks";

export const metadata: Metadata = {
  title: "緊急應變手冊",
};

export default function EmergencyPage() {
  return (
    <>
      <div className="flex flex-col gap-3">
        <h1 className="text-3xl font-semibold tracking-tight">緊急應變手冊</h1>
        <p className="text-muted-foreground">
          發生狀況時的處理順序，不用登入也能看。
        </p>
      </div>
      <HandbookList handbooks={HANDBOOKS} />
    </>
  );
}
