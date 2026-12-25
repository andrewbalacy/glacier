import Image from "next/image";

// The approved iceberg emblem, supplied as a transparent PNG and used
// directly — never recreated as SVG paths or CSS geometry. Intrinsic
// aspect ratio (1298×1148 after trimming) is fixed here so callers can
// size by height alone without distorting the artwork.
const MARK_ASPECT = 1298 / 1148;

export function GlacierMark({ className, size = 28 }: { className?: string; size?: number }) {
  return (
    <Image
      src="/brand/glacier-mark.png"
      alt=""
      width={Math.round(size * MARK_ASPECT)}
      height={size}
      className={className}
      aria-hidden
    />
  );
}

// The combined icon + custom "GLACIER" wordmark lockup, supplied as one
// transparent PNG — the wordmark is a designed logotype, not set in a
// web font, so it's used as-is rather than retyped.
const WORDMARK_ASPECT = 2133 / 673;

// `height` sizes the source image (so it's crisp at its largest
// rendered size); `className` can additionally constrain the
// *rendered* size responsively (e.g. `h-10 short:h-8 w-auto`) — CSS
// height wins over the img's intrinsic attributes, and `w-auto` tracks
// it proportionally via the aspect ratio Next already sets.
export function Logo({ className, height = 24 }: { className?: string; height?: number }) {
  return (
    <Image
      src="/brand/glacier-wordmark.png"
      alt="GLACIER"
      width={Math.round(height * WORDMARK_ASPECT)}
      height={height}
      priority
      className={className}
    />
  );
}
