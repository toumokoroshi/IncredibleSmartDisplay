import type { PropsWithChildren } from "react";

export function Card({ children, className = "", paddingClassName = "p-5" }: PropsWithChildren<{ className?: string; paddingClassName?: string }>) {
  return <section className={`widget-card h-full min-w-0 overflow-hidden rounded-[var(--radius-card)] bg-surface ${paddingClassName} ${className}`}>{children}</section>;
}
