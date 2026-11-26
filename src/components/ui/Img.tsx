import clsx from "clsx";
import { useState, type ImgHTMLAttributes } from "react";
import { bestSrc, fetchPriority, srcSetFor } from "@/lib/images";
import type { ImageRef } from "@/lib/types";

interface Props extends Omit<ImgHTMLAttributes<HTMLImageElement>, "src"> {
  image?: Pick<ImageRef, "url" | "variants"> | null;
  src?: string;
  alt: string;
  /** e.g. "4/5", "1/1", "16/9" */
  ratio?: string;
  sizes?: string;
  priority?: boolean;
  placeholderColor?: string;
  wrapperClassName?: string;
  preferredWidth?: number;
}

/** Fixed aspect-ratio box, object-fit cover, srcset/sizes, lazy below the fold, soft colour placeholder. */
export function Img({
  image,
  src,
  alt,
  ratio = "4/5",
  sizes = "(min-width: 1024px) 25vw, 50vw",
  priority,
  placeholderColor = "#F3EDE3",
  className,
  wrapperClassName,
  preferredWidth = 800,
  ...rest
}: Props) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const url = src ?? bestSrc(image, preferredWidth);
  return (
    <div
      className={clsx("relative overflow-hidden", wrapperClassName)}
      style={{ aspectRatio: ratio, backgroundColor: placeholderColor }}
    >
      {url && !failed && (
        <img
          src={url}
          srcSet={src ? undefined : srcSetFor(image)}
          sizes={sizes}
          alt={alt}
          loading={priority ? "eager" : "lazy"}
          decoding="async"
          {...fetchPriority(priority)}
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
          className={clsx(
            "absolute inset-0 h-full w-full object-cover transition-opacity duration-500",
            loaded ? "opacity-100" : "opacity-0",
            className,
          )}
          {...rest}
        />
      )}
    </div>
  );
}
