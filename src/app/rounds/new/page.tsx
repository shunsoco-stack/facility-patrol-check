import type { Metadata } from "next";
import { RoundScreen } from "@/components/round-screen";

export const metadata: Metadata = { title: "巡回の記録" };

export default function NewRoundPage() {
  return <RoundScreen />;
}
