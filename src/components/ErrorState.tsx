import type { WidgetError } from "../types/widget";

export function ErrorState({ error }: { error?: WidgetError }) {
  const isAuthError = error?.code === "AUTH_ERROR";

  return (
    <div className="flex h-full min-h-24 flex-col items-center justify-center p-4 text-center">
      <p className="text-2xl font-medium text-alert">{isAuthError ? "再認証が必要です" : "データを取得できません"}</p>
      <p className="mt-1 text-base text-ink-muted">{isAuthError ? "認証が戻るまで表示できません" : (error?.message ?? "原因不明のエラー")}</p>
    </div>
  );
}
