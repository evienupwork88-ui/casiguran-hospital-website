"use client";

import { useEffect, useState, type ImgHTMLAttributes } from "react";
import { getPublicImageAttribution } from "@/lib/image-attribution";

type CreditedImageProps = ImgHTMLAttributes<HTMLImageElement> & {
  figureClassName?: string;
};

export function useImageAttribution(imageUrl: string) {
  const [result, setResult] = useState<{
    imageUrl: string;
    attribution: string | null;
    hasError: boolean;
  }>({ imageUrl: "", attribution: null, hasError: false });
  useEffect(() => {
    let active = true;
    if (!imageUrl) return () => { active = false; };
    getPublicImageAttribution(imageUrl)
      .then((attribution) => {
        if (active) setResult({ imageUrl, attribution, hasError: false });
      })
      .catch(() => {
        if (active) setResult({ imageUrl, attribution: null, hasError: true });
      });
    return () => { active = false; };
  }, [imageUrl]);
  return result.imageUrl === imageUrl
    ? { attribution: result.attribution, hasError: result.hasError }
    : { attribution: null, hasError: false };
}

export function ImageAttributionCaption({ src, className }: { src: string; className?: string }) {
  const { attribution, hasError } = useImageAttribution(src);
  if (!attribution && !hasError) return null;
  return (
    <span className={className ?? "block px-2 py-1 text-left text-xs leading-5 text-slate-600"}>
      {attribution ? `Photo credit: ${attribution}` : "Photo credit could not be loaded."}
    </span>
  );
}

export function CreditedImage({ src, alt = "", className, figureClassName, ...imageProps }: CreditedImageProps) {
  const imageUrl = typeof src === "string" ? src : "";
  const { attribution, hasError } = useImageAttribution(imageUrl);

  return (
    <figure className={figureClassName ?? "m-0"}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img {...imageProps} src={src} alt={alt} className={className} />
      {attribution || hasError ? (
        <figcaption className="px-2 py-1 text-left text-xs leading-5 text-slate-600">
          {attribution ? `Photo credit: ${attribution}` : "Photo credit could not be loaded."}
        </figcaption>
      ) : null}
    </figure>
  );
}
