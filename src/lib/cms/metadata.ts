import "server-only";
import type { Metadata } from "next";
import type { ImageReference } from "../../../cms/shared/media";
import { cmsImageSource } from "./images";
import { mediaDelivery } from "./media-delivery";
import { workerOrigin } from "./worker";

export function pageMetadata(title: string, description: string, ogImage?: ImageReference | null): Metadata {
  const localImage = typeof ogImage === "string" ? cmsImageSource(ogImage) : null;
  const image = ogImage && typeof ogImage !== "string"
    ? { url: mediaDelivery(ogImage, false, false, workerOrigin()), width: ogImage.width, height: ogImage.height, alt: ogImage.alt }
    : localImage ? { url: localImage, alt: title } : undefined;
  const images = image ? [image] : undefined;
  return {
    title,
    description,
    openGraph: { title, description, type: "website", locale: "en_US", images },
    twitter: { card: images ? "summary_large_image" : "summary", title, description, images },
  };
}
