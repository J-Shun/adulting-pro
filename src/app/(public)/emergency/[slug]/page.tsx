import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { HandbookArticle } from "@/features/emergency/components/handbook-article";
import { findHandbook, HANDBOOKS } from "@/features/emergency/handbooks";

// Every handbook is built ahead of time. With Cache Components this needs at
// least one handbook in src/content/emergency, or the build fails.
export function generateStaticParams() {
  return HANDBOOKS.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({
  params,
}: PageProps<"/emergency/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  return { title: findHandbook(slug)?.title };
}

export default async function HandbookPage({
  params,
}: PageProps<"/emergency/[slug]">) {
  const { slug } = await params;
  const handbook = findHandbook(slug);
  if (!handbook) notFound();
  return <HandbookArticle handbook={handbook} />;
}
