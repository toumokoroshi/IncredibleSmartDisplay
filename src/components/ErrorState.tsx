import type { WidgetError } from "../types/widget";

export function ErrorState({ error }: { error?: WidgetError }) {
  const isAuthError = error?.code === "AUTH_ERROR";

  return (
    <div className="flex h-full min-h-24 flex-col items-center justify-center rounded-lg border border-alert/30 bg-alert-soft p-4 text-center">
      <p className="text-lg font-semibold text-alert">{isAuthError ? "Reauthentication required" : "Unable to load widget"}</p>
      <p className="mt-2 text-sm text-alert/80">{isAuthError ? "Private data is unavailable until access is restored." : error?.message ?? "Unknown error"}</p>
    </div>
  );
}
