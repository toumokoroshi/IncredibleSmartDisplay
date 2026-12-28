import { WidgetFrame } from "../../components/WidgetFrame";
import type { WidgetProps } from "../../types/widget";
import type { PetPhotoData, PetPhotoSettings } from "./types";

export function PetPhotoWidget({ config, data, error, isEmpty, isHighlighted, status }: WidgetProps<PetPhotoSettings, PetPhotoData>) {
  const photo = data?.photo;

  if (isHighlighted && photo && status !== "error" && status !== "loading") {
    return (
      <div className="widget-detail-root widget-detail-primary petPhoto-detail-root grid h-full grid-rows-[minmax(0,1fr)] place-items-center">
        <img className="max-h-full max-w-full rounded-[var(--radius-card)]" src={photo.src} alt="" />
      </div>
    );
  }

  return (
    <WidgetFrame cardPaddingClassName="p-0" error={error} hasData={photo !== undefined} isEmpty={isEmpty} showHeading={false} status={status} title={config.title}>
      {/* Never cropped: photos of another shape leave the card color above and below. */}
      {photo ? <img className="petPhoto-home h-full w-full object-contain" src={photo.src} alt="" /> : null}
    </WidgetFrame>
  );
}
