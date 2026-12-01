"use client";

import { useState } from "react";
import type { Data, Point, Route } from "@/lib/types";
import { Icon } from "./icons";
import { DataScreen } from "./patrol-provider";
import { PointForm } from "./point-form";
import { RouteForm } from "./route-form";
import { EmptyState, Notice, PageHeading, PanelHeading } from "./ui";

type Editor = { type: "point"; original: Point | null } | { type: "route"; original: Route | null };

export function MasterScreen() {
  return (
    <>
      <PageHeading
        title="点検マスタ"
        description="点検ポイントを管理し、順路ごとに回る順番を設定します。"
      />
      <DataScreen>{(data) => <MasterPanels data={data} />}</DataScreen>
    </>
  );
}

function MasterPanels({ data }: { data: Data }) {
  const [editor, setEditor] = useState<Editor | null>(null);
  const [notice, setNotice] = useState("");

  function open(next: Editor) {
    setNotice("");
    setEditor(next);
  }

  function close(message?: string) {
    setEditor(null);
    if (message) setNotice(message);
  }

  function nextNumber() {
    const numbers = new Set(data.points.map(({ number }) => number));
    let next = 1;
    while (numbers.has(next)) next += 1;
    return next;
  }

  return (
    <>
      {notice && <Notice kind="success">{notice}</Notice>}
      {editor?.type === "point" && (
        <PointForm
          key={editor.original?.id ?? "new-point"}
          original={editor.original}
          nextNumber={nextNumber()}
          onClose={close}
        />
      )}
      {editor?.type === "route" && (
        <RouteForm
          key={editor.original?.id ?? "new-route"}
          original={editor.original}
          points={data.points}
          onClose={close}
        />
      )}
      <div className="master-grid">
        <section className="panel">
          <PanelHeading
            title="点検ポイント"
            action={
              <button
                type="button"
                className="button button-secondary"
                onClick={() => open({ type: "point", original: null })}
              >
                <Icon name="plus" size={18} />
                追加
              </button>
            }
          />
          {data.points.length === 0 ? (
            <EmptyState>点検ポイントがありません。</EmptyState>
          ) : (
            <ul className="line-list master-list">
              {data.points.map((point) => (
                <li key={point.id}>
                  <span className="point-number">{String(point.number).padStart(2, "0")}</span>
                  <div className="master-item-copy">
                    <strong>{point.check}</strong>
                    <p>{point.location}</p>
                    <div className="chip-row">
                      <span
                        className={`chip ${point.importance === "important" ? "chip-amber" : "chip-neutral"}`}
                      >
                        {point.importance === "important" ? "重要" : "通常"}
                      </span>
                      <span className="chip chip-neutral">{point.required ? "必須" : "任意"}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="text-link"
                    aria-label={`${point.check}を編集`}
                    onClick={() => open({ type: "point", original: point })}
                  >
                    編集
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="panel">
          <PanelHeading
            title="順路"
            action={
              <button
                type="button"
                className="button button-secondary"
                onClick={() => open({ type: "route", original: null })}
              >
                <Icon name="plus" size={18} />
                追加
              </button>
            }
          />
          {data.routes.length === 0 ? (
            <EmptyState>順路がありません。</EmptyState>
          ) : (
            <ul className="line-list route-list">
              {data.routes.map((route) => (
                <li key={route.id}>
                  <div className="summary-top">
                    <h3>{route.name}</h3>
                    <button
                      type="button"
                      className="text-link"
                      aria-label={`${route.name}を編集`}
                      onClick={() => open({ type: "route", original: route })}
                    >
                      編集
                    </button>
                  </div>
                  <ol>
                    {route.pointIds.map((id) => {
                      const point = data.points.find((item) => item.id === id);
                      return <li key={id}>{point?.check ?? "点検ポイントが見つかりません"}</li>;
                    })}
                  </ol>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
