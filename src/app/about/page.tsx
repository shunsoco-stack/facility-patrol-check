import type { Metadata } from "next";
import { DocumentLink, PageHeading } from "@/components/ui";

export const metadata: Metadata = { title: "このデモについて" };

export default function AboutPage() {
  return (
    <>
      <PageHeading
        title="このデモについて"
        description="事務所内の巡回点検と是正を記録するデモです。"
      />
      <div className="panel info-panel">
        <dl className="info-list">
          <div>
            <dt>デモデータ</dt>
            <dd>デモ用の架空データです。事業所名と担当者名は架空です。</dd>
          </div>
          <div>
            <dt>保存先</dt>
            <dd>
              この端末のブラウザ内に保存します。端末を移行するときはJSONバックアップを利用できます。
            </dd>
          </div>
          <div>
            <dt>日時</dt>
            <dd>巡回時刻と是正期限は日本時間で表示します。</dd>
          </div>
          <div>
            <dt>作者</dt>
            <dd>きんじょー</dd>
          </div>
        </dl>
        <DocumentLink href="/backup" className="button button-secondary">
          バックアップを開く
        </DocumentLink>
      </div>
    </>
  );
}
