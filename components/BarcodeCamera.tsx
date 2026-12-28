"use client";

import { useEffect, useRef, useState, type Ref } from "react";
import { normalizeCode } from "@/lib/product";
import { cameraLine, createFailureCounter, NO_BARCODE_HINT_MS, type CameraProblem } from "@/lib/scan-watch";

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

/**
 * What the camera view shows. It reads barcodes and nothing else, so it says that from the start, says when no
 * barcode has turned up, and always has a way out. Kept apart from the camera itself so each state can be tested.
 */
export function CameraFrame({
  video,
  problem,
  waited,
  onPhoto,
  onClose,
}: {
  video?: Ref<HTMLVideoElement>;
  problem?: CameraProblem;
  /** True once the camera has looked for a while without finding a barcode. */
  waited: boolean;
  /** Opens the phone's own camera for a photo. Left out when photo reading is off. */
  onPhoto?: () => void;
  onClose: () => void;
}) {
  // Closing is the main button until there is a reason to leave. After the wait, or a camera problem, the photo is.
  const nudge = Boolean(onPhoto) && (waited || Boolean(problem));
  return (
    <div className="camera" role="dialog" aria-label="Scan a barcode">
      <div className="camera__box">
        {/* One region, on the page from the start, so a screen reader announces each change. */}
        <p className={problem || waited ? "status" : undefined} role="status">
          {cameraLine({ problem, waited, photo: Boolean(onPhoto) })}
        </p>
        {/* A camera that was refused or isn't there has nothing to show, and a black box would push the buttons away from the message. */}
        {!problem && <video ref={video} playsInline muted />}
        {onPhoto && (
          <button type="button" className={nudge ? "btn" : "btn btn--ghost"} onClick={onPhoto}>
            Take a photo instead
          </button>
        )}
        <button type="button" className={nudge ? "btn btn--ghost" : "btn"} onClick={onClose}>
          Close camera
        </button>
      </div>
    </div>
  );
}

/** Full-screen camera view. Calls onCode once with the first valid barcode it sees. */
export default function BarcodeCamera({
  onCode,
  onPhoto,
  onClose,
}: {
  onCode: (code: string) => void;
  onPhoto?: () => void;
  onClose: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const onCodeRef = useRef(onCode);
  const [problem, setProblem] = useState<CameraProblem>();
  const [waited, setWaited] = useState(false);

  useEffect(() => {
    onCodeRef.current = onCode;
  }, [onCode]);

  useEffect(() => {
    let stopped = false;
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let hint: ReturnType<typeof setTimeout> | undefined;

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
        // The wait starts once the camera is looking, not while the phone is still asking for permission.
        hint = setTimeout(() => {
          if (!stopped) setWaited(true);
        }, NO_BARCODE_HINT_MS);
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
              setProblem("reader");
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
        setProblem(name === "NotAllowedError" || name === "SecurityError" ? "refused" : "unavailable");
      }
    })();

    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      if (hint) clearTimeout(hint);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  return <CameraFrame video={videoRef} problem={problem} waited={waited} onPhoto={onPhoto} onClose={onClose} />;
}
