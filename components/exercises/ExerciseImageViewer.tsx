"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import type { ExerciseVideo } from "@/lib/fitness-types";
import { useBodyScrollLock } from "@/lib/use-body-scroll-lock";
import { XIcon } from "@/components/ui/icons";
import { ExerciseVideoButton } from "./ExerciseVideoButton";

// Fullscreen lightbox for exercise images. Unlike the in-card image (which
// crops with object-cover), this shows the complete image with object-contain.
// Closes on the X button, a backdrop tap, or Escape; locks background scroll
// while open. Rendered in a portal above the bottom nav (z-50 > nav's z-40).
// `children` adds a scrollable details panel below the image.
export function ExerciseImageViewer({
  imagePath,
  title,
  subtitle,
  video,
  open,
  onClose,
  fallback,
  children,
}: {
  imagePath?: string;
  title: string;
  subtitle?: string;
  video?: ExerciseVideo;
  open: boolean;
  onClose: () => void;
  /** Shown when there is no image or it fails to load. */
  fallback?: React.ReactNode;
  children?: React.ReactNode;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const [errored, setErrored] = useState(false);

  // Background scroll lock goes through the shared counter-based hook (active
  // only while open); this effect wires Escape-to-close and initial focus.
  useBodyScrollLock(open);
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  // Focus goes back to whatever opened the viewer, without moving the page.
  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement;
    closeRef.current?.focus();
    return () => {
      if (opener instanceof HTMLElement) opener.focus({ preventScroll: true });
    };
  }, [open]);

  if (!open) return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
      className="animate-fade-in fixed inset-0 z-50 flex flex-col bg-black/85 backdrop-blur-sm"
      style={{
        paddingTop: "env(safe-area-inset-top)",
        paddingBottom: "env(safe-area-inset-bottom)",
      }}
    >
      {/* Top bar: exercise name + close. stopPropagation keeps taps on the
          bar (e.g. missing the X slightly) from closing via the backdrop. */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex items-center justify-between gap-2.5 px-4 py-3"
      >
        <div className="min-w-0">
          <p className="truncate text-[15px] font-bold leading-tight text-white">
            {title}
          </p>
          {subtitle && (
            <p className="truncate text-[12px] text-white/60">{subtitle}</p>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-2.5">
          {video && <ExerciseVideoButton video={video} variant="overlay" />}
          <button
            ref={closeRef}
            onClick={onClose}
            aria-label="סגור תמונה"
            className="tap flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
          >
            <XIcon className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Image area — full image, centered, never cropped or stretched.
          Tapping anywhere here (image included) closes the viewer, since the
          contained image is surrounded by letterbox space that is visually
          indistinguishable from the backdrop. */}
      <div className="relative min-h-0 flex-1 px-3 pb-6">
        <div className="animate-zoom-in relative h-full w-full overflow-hidden rounded-3xl">
          {imagePath && !errored ? (
            <Image
              src={imagePath}
              alt={title}
              fill
              sizes="100vw"
              className="object-contain"
              onError={() => setErrored(true)}
            />
          ) : (
            fallback
          )}
        </div>
      </div>

      {children && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="mx-auto max-h-[45%] w-full max-w-md shrink-0 overflow-y-auto overscroll-contain rounded-t-3xl bg-surface p-4"
        >
          {children}
        </div>
      )}
    </div>,
    document.body,
  );
}
