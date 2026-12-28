export function EmptyState({ message = "表示できるデータがありません" }: { message?: string }) {
  return <p className="grid h-full min-h-24 place-items-center p-4 text-center text-xl text-ink-muted">{message}</p>;
}
