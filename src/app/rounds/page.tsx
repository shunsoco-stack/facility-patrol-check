import type { Metadata } from "next";
import { RoundHistory } from "@/components/round-history";

export const metadata: Metadata = { title: "巡回・履歴" };

export default function RoundsPage() {
  return <RoundHistory />;
}
