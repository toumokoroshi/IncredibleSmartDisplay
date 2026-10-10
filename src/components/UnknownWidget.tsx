import { Card } from "./Card";

export function UnknownWidget({ title, type }: { title: string; type: string }) {
  return (
    <Card className="border-warn/40 bg-warn-soft">
      <p className="text-sm uppercase tracking-[0.2em] text-warn">Unknown Widget</p>
      <p className="mt-3 text-2xl font-semibold text-ink">{title}</p>
      <p className="mt-2 text-sm text-warn/80">Type: {type}</p>
    </Card>
  );
}
