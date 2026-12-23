"use client";

import { useEffect, useRef, useState } from "react";
import { createDetector, parseBarcode } from "@/lib/barcode";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Field";
import { BarcodeIcon } from "@/components/ui/icons";

const SCAN_EVERY_MS = 150;
/** Single frames may fail; this many in a row mean the reader doesn't work here. */
const MAX_FAILURES = 10;

const UNSUPPORTED = "הדפדפן הזה לא תומך בסריקה. אפשר להקליד את המספר.";

function cameraError(error: unknown): string {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError") {
    return "אין הרשאה למצלמה. אפשר לאשר אותה בהגדרות האתר בדפדפן, או להקליד את המספר.";
  }
  if (name === "NotFoundError") return "לא נמצאה מצלמה. אפשר להקליד את המספר.";
  return "לא ניתן לפתוח את המצלמה. ייתכן שאפליקציה אחרת משתמשת בה.";
}

interface Session {
  stream?: MediaStream;
  timer?: number;
  ended: boolean;
}

/** Proof of concept: reads a barcode and shows it. Nothing is looked up, saved or sent. */
export function BarcodeScanner() {
  const video = useRef<HTMLVideoElement>(null);
  const session = useRef<Session | null>(null);
  const [status, setStatus] = useState<"idle" | "starting" | "scanning">("idle");
  const [error, setError] = useState("");
  const [result, setResult] = useState<{ code: string; scanned: boolean } | null>(null);
  const [typed, setTyped] = useState("");
  const [typedError, setTypedError] = useState("");

  /** Turns the camera off. A start still waiting for permission ends as well. */
  const stop = () => {
    const current = session.current;
    session.current = null;
    if (!current) return;
    current.ended = true;
    window.clearTimeout(current.timer);
    current.stream?.getTracks().forEach((track) => track.stop());
    if (video.current) video.current.srcObject = null;
  };

  useEffect(() => {
    const onHide = () => {
      // Only once the camera is on: a permission dialog may hide the page too.
      if (!document.hidden || !session.current?.stream) return;
      stop();
      setStatus("idle");
    };
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      stop();
    };
  }, []);

  const finish = (message = "") => {
    stop();
    setStatus("idle");
    setError(message);
  };

  const start = async () => {
    stop();
    const current: Session = { ended: false };
    session.current = current;
    setStatus("starting");
    setError("");
    setResult(null);

    const detector = await createDetector();
    if (current.ended) return;
    if (!detector) return finish(UNSUPPORTED);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
      });
      // The screen was left while the permission was being asked for.
      if (current.ended) return stream.getTracks().forEach((track) => track.stop());
      current.stream = stream;
      stream.getVideoTracks()[0].onended = () => {
        if (!current.ended) finish("המצלמה נסגרה. אפשר לנסות שוב.");
      };
      video.current!.srcObject = stream;
      await video.current!.play();
    } catch (e) {
      if (!current.ended) finish(cameraError(e));
      return;
    }
    if (current.ended) return;
    setStatus("scanning");

    let failures = 0;
    const scan = async () => {
      try {
        const found = await detector.detect(video.current!);
        failures = 0;
        if (current.ended) return;
        // The checksum rejects misreads and other kinds of codes.
        const code = found.map((b) => parseBarcode(b.rawValue)).find((c) => c !== null);
        if (code) {
          finish();
          setResult({ code, scanned: true });
          return;
        }
      } catch {
        if (current.ended) return;
        if (++failures >= MAX_FAILURES) return finish(UNSUPPORTED);
      }
      current.timer = window.setTimeout(scan, SCAN_EVERY_MS);
    };
    void scan();
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const code = parseBarcode(typed);
    if (!code) {
      setTypedError("המספר לא תקין. צריך 8, 12 או 13 ספרות, כמו שמודפס מתחת לברקוד.");
      return;
    }
    finish();
    setTypedError("");
    setResult({ code, scanned: false });
  };

  const active = status !== "idle";

  return (
    <div className="space-y-4">
      <h1 className="text-[22px] font-extrabold text-foreground">סריקת ברקוד</h1>

      <div className={cn("space-y-3", !active && "hidden")}>
        <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-black">
          <video
            ref={video}
            muted
            playsInline
            aria-label="תצוגת המצלמה"
            className="h-full w-full object-cover"
          />
          <div
            aria-hidden="true"
            className="absolute inset-x-[12%] inset-y-[28%] rounded-xl border-2 border-white/80"
          />
        </div>
        <p role="status" className="text-center text-[13px] text-muted">
          {status === "starting"
            ? "פותח מצלמה…"
            : status === "scanning"
              ? "כוון את הברקוד למסגרת, בערך 15 ס״מ מהמצלמה."
              : ""}
        </p>
        <Button variant="secondary" className="w-full" onClick={() => finish()}>
          עצירה
        </Button>
      </div>

      {result && (
        <Card data-testid="barcode-result" role="status" className="text-center">
          <p className="text-[12.5px] font-semibold text-muted">
            {result.scanned ? "הברקוד שנסרק" : "הברקוד שהוקלד"}
          </p>
          <p
            dir="ltr"
            className="mt-1 select-all text-[28px] font-extrabold tabular-nums tracking-wide text-foreground"
          >
            {result.code}
          </p>
        </Card>
      )}

      {error && (
        <p role="alert" className="rounded-xl bg-surface-2 px-4 py-3 text-[13px] text-foreground">
          {error}
        </p>
      )}

      {!active && (
        <Button size="lg" className="w-full" onClick={start}>
          <BarcodeIcon className="h-5 w-5" />
          {result ? "סריקה נוספת" : "הפעלת מצלמה"}
        </Button>
      )}

      <form onSubmit={submit} noValidate className="space-y-1.5">
        <label htmlFor="barcode" className="block text-[13px] font-semibold text-foreground">
          או הקלדת המספר
        </label>
        <div className="flex gap-2">
          <Input
            id="barcode"
            dir="ltr"
            inputMode="numeric"
            autoComplete="off"
            enterKeyHint="done"
            value={typed}
            aria-invalid={typedError !== ""}
            aria-describedby={typedError ? "barcode-error" : undefined}
            onChange={(e) => {
              setTyped(e.target.value);
              setTypedError("");
            }}
            className="min-w-0 flex-1 tabular-nums"
          />
          <Button type="submit" variant="secondary" className="h-auto shrink-0">
            אישור
          </Button>
        </div>
        {typedError && (
          <p id="barcode-error" role="alert" className="text-[12.5px] text-red-500">
            {typedError}
          </p>
        )}
      </form>

      <p className="text-[12px] text-muted">
        גרסת ניסיון: המספר רק מוצג. דבר לא נשמר, והתמונה לא נשלחת.
      </p>
    </div>
  );
}
