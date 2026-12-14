import Image from "next/image";
import type { Photo } from "@/lib/content/siteContent";

/**
 * A photograph staff uploaded. Photos are already resized in the browser
 * before upload, so they are shown as they are (no image optimisation).
 */
export function SitePhoto({ photo, className = "h-40", priority = false }: { photo: Photo; className?: string; priority?: boolean }) {
  return (
    <div className={`relative w-full overflow-hidden rounded-lg bg-sand ${className}`}>
      <Image src={photo.src} alt={photo.alt} fill unoptimized priority={priority} sizes="100vw" className="object-cover" />
    </div>
  );
}
