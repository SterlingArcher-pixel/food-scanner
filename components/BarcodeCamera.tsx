"use client";

import { useEffect, useRef, useState } from "react";
import { normalizeCode } from "@/lib/product";
import { createFailureCounter } from "@/lib/scan-watch";

interface Detected {
  rawValue: string;
}
interface Detector {
  detect(source: HTMLVideoElement): Promise<Detected[]>;
}
interface DetectorClass {
  new (options: { formats: string[] }): Detector;
  getSupportedFormats?: () => Promise<string[]>;
}

const FORMATS = ["ean_13", "ean_8", "upc_a", "upc_e"];

/** Use the browser's own barcode detector when it reads retail codes; otherwise load the JavaScript fallback. */
async function pickDetector(): Promise<Detector> {
  let Native = (window as unknown as { BarcodeDetector?: DetectorClass }).BarcodeDetector;
  if (Native?.getSupportedFormats) {
    try {
      const supported = await Native.getSupportedFormats();
      if (!FORMATS.some((f) => supported.includes(f))) Native = undefined;
    } catch {
      Native = undefined;
    }
  }
  if (Native) return new Native({ formats: FORMATS });
  const mod = await import("barcode-detector/ponyfill");
  // The reader's program is served from this site (public/zxing_reader.wasm), not from an outside CDN.
  mod.prepareZXingModule({
    overrides: { locateFile: (path: string, prefix: string) => (path.endsWith(".wasm") ? "/zxing_reader.wasm" : prefix + path) },
  });
  return new (mod.BarcodeDetector as unknown as DetectorClass)({ formats: FORMATS });
}

/** Full-screen camera view. Calls onCode once with the first valid barcode it sees. */
export default function BarcodeCamera({ onCode, onClose }: { onCode: (code: string) => void; onClose: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const onCodeRef = useRef(onCode);
  const [error, setError] = useState("");

  useEffect(() => {
    onCodeRef.current = onCode;
  }, [onCode]);

  useEffect(() => {
    let stopped = false;
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;

    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("unsupported");
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
        if (stopped) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        await video.play();
        const detector = await pickDetector();
        // About five seconds of frames the reader couldn't process at all means it isn't working on this phone.
        const frames = createFailureCounter(20);
        const tick = async () => {
          if (stopped) return;
          try {
            const hit = (await detector.detect(video)).find((c) => normalizeCode(c.rawValue));
            frames.ok();
            if (hit) {
              stopped = true;
              stream?.getTracks().forEach((t) => t.stop());
              onCodeRef.current(hit.rawValue);
              return;
            }
          } catch {
            // One unreadable frame is normal while the camera starts. A long run of them is not.
            if (frames.fail()) {
              stopped = true;
              stream?.getTracks().forEach((t) => t.stop());
              setError("The barcode reader isn't working on this phone. Type the number instead.");
              return;
            }
          }
          timer = setTimeout(tick, 250);
        };
        tick();
      } catch (e) {
        // Don't leave the camera running behind an error message.
        stopped = true;
        stream?.getTracks().forEach((t) => t.stop());
        const name = e instanceof Error ? e.name : "";
        setError(
          name === "NotAllowedError" || name === "SecurityError"
            ? "Camera access was refused. Type the number instead."
            : "The camera isn't available here. Type the number instead.",
        );
      }
    })();

    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  return (
    <div className="camera" role="dialog" aria-label="Scan a barcode">
      <div className="camera__box">
        {error ? <p className="status">{error}</p> : <p>Hold the barcode inside the frame.</p>}
        <video ref={videoRef} playsInline muted />
        <button type="button" className="btn" onClick={onClose}>
          Close camera
        </button>
      </div>
    </div>
  );
}
