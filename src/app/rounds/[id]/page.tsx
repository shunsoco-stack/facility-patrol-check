import type { Metadata } from "next";
import { RoundScreen } from "@/components/round-screen";

export const metadata: Metadata = { title: "巡回の記録" };

export default async function RoundPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <RoundScreen roundId={id} />;
}
