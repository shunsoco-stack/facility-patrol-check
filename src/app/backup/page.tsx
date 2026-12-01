import type { Metadata } from "next";
import { BackupScreen } from "@/components/backup-screen";

export const metadata: Metadata = { title: "バックアップ" };

export default function BackupPage() {
  return <BackupScreen />;
}
