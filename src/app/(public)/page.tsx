import Link from "next/link";

import { Button } from "@/components/ui/button";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center gap-4 px-6 py-16">
      <h1 className="text-3xl font-semibold tracking-tight">超越初級大人</h1>
      <p className="text-lg">
        把重要但容易忘記的生活責任，轉化為低維護成本的提醒、查找與追蹤系統。
      </p>
      {/* No sign-in needed in an emergency (UI spec 2.1). */}
      <Button asChild variant="outline" className="self-start">
        <Link href="/emergency">直接查看緊急手冊</Link>
      </Button>
      <p className="text-sm opacity-70">開發中。</p>
    </main>
  );
}
