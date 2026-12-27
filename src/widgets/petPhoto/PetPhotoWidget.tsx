import { Card } from "../../components/Card";
import { EmptyState } from "../../components/EmptyState";
import { ErrorState } from "../../components/ErrorState";
import { LoadingState } from "../../components/LoadingState";
import { WidgetFrame } from "../../components/WidgetFrame";
import type { WidgetProps } from "../../types/widget";
import type { PetPhotoData, PetPhotoSettings } from "./types";

export function PetPhotoWidget({ config, data, error, isEmpty, isHighlighted, status }: WidgetProps<PetPhotoSettings, PetPhotoData>) {
  if (isHighlighted) {
    return (
      <Card paddingClassName="p-0">
        {status === "loading" ? <LoadingState /> : null}
        {status === "error" ? <ErrorState error={error} /> : null}
        {isEmpty ? <EmptyState /> : null}
        {data?.photo && status !== "error" && status !== "loading" ? <PetPhotoDetail src={data.photo.src} /> : null}
      </Card>
    );
  }

  return (
    <WidgetFrame cardPaddingClassName="p-0" error={error} hasData={data?.photo !== undefined} isEmpty={isEmpty} showHeading={false} status={status} title={config.title}>
      {/* Never cropped: photos of another shape leave the card color above and below. */}
      {data?.photo ? <img className="petPhoto-home h-full w-full object-contain" src={data.photo.src} alt="" /> : null}
    </WidgetFrame>
  );
}

function PetPhotoDetail({ src }: { src: string }) {
  return (
    <div className="widget-detail-root widget-detail-primary petPhoto-detail-root petPhoto-detail-media h-full w-full overflow-hidden rounded-[var(--radius-card)] bg-media">
      <img className="h-full w-full object-contain" src={src} alt="" />
    </div>
  );
}
