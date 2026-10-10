export function EmptyState({ message = "No data available." }: { message?: string }) {
  return (
    <div className="flex h-full min-h-24 items-center justify-center rounded-lg border border-dashed border-line bg-surface-sunken p-4 text-center text-ink">
      {message}
    </div>
  );
}
