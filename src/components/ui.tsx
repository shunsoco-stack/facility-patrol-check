import type { ComponentProps, ReactNode } from "react";
import { Icon } from "./icons";

export function DocumentLink(props: ComponentProps<"a">) {
  // Document navigation uses the corresponding cached shell when offline.
  return <a {...props} />;
}

export function PageHeading({
  title,
  description,
  action,
  children,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header className="page-heading">
      <div>
        {children}
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {action}
    </header>
  );
}

export function PanelHeading({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="panel-heading">
      <div>
        <h2>{title}</h2>
        {children}
      </div>
      {action}
    </div>
  );
}

export function Notice({
  children,
  kind = "error",
}: {
  children: ReactNode;
  kind?: "error" | "success" | "info";
}) {
  return (
    <div className={`notice notice-${kind}`} role={kind === "error" ? "alert" : "status"}>
      <Icon name={kind === "error" ? "warning" : kind === "success" ? "check" : "info"} />
      <div>{children}</div>
    </div>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return <p className="empty-state">{children}</p>;
}

export function roundHref(roundId: string, pointId?: string) {
  const target = `/rounds/${encodeURIComponent(roundId)}`;
  return pointId ? `${target}#point-${encodeURIComponent(pointId)}` : target;
}

export function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "処理に失敗しました。もう一度お試しください。";
}
