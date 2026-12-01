import type { Metadata } from "next";
import { MasterScreen } from "@/components/master-screen";

export const metadata: Metadata = { title: "点検マスタ" };

export default function PointsPage() {
  return <MasterScreen />;
}
