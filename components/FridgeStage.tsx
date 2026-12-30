"use client";

import { useEffect, useImperativeHandle, useLayoutEffect, useRef, type ReactNode, type Ref } from "react";
import { frameAt, FRAMES, restPath, swingMs, type Doors } from "@/lib/fridge";
import { framesReady, loadFrames, wantsMotion, whenIdle } from "@/lib/fridge-frames";

export interface FridgeHandle {
  /** Plays the doors. Resolves when they have stopped, or at once when they can't or shouldn't move. */
  swing: (to: Doors) => Promise<void>;
}

/**
 * The kitchen picture that fills the screen, with whatever is put on top of it. The picture is only a picture: every
 * word and control is real text above it, and the screen works the same if it never loads.
 */
export default function FridgeStage({
  doors,
  push,
  as: Box = "div",
  ref,
  children,
}: {
  /** How the doors stand while nothing moves. */
  doors: Doors;
  /** Moves the picture in on the right-hand door, where notes are stuck up. */
  push?: boolean;
  /** "main" where the fridge is the whole screen. */
  as?: "div" | "main";
  ref?: Ref<FridgeHandle>;
  children: ReactNode;
}) {
  const stage = useRef<HTMLDivElement & HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const frame = useRef(0);

  useEffect(() => {
    if (!wantsMotion()) return;
    return whenIdle(() => void loadFrames());
  }, []);

  // Next keeps a page it has left, still in memory, and shows it again on the way back. Put the doors back as they were.
  useLayoutEffect(() => {
    const box = stage.current;
    const film = canvas.current;
    return () => {
      cancelAnimationFrame(frame.current);
      if (film) film.hidden = true;
      if (box) delete box.dataset.to;
    };
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      swing: (to) =>
        new Promise((done) => {
          const film = canvas.current;
          const frames = framesReady();
          const pen = film?.getContext("2d");
          if (!film || !pen || !frames || !wantsMotion()) return done();
          const draw = (i: number) => pen.drawImage(frames[i], 0, 0, film.width, film.height);
          draw(frameAt(0, to));
          film.hidden = false;
          if (stage.current) stage.current.dataset.to = to;
          let start = 0;
          let last = -1;
          const tick = (now: number) => {
            start ||= now;
            const i = frameAt(now - start, to);
            if (i !== last) draw((last = i));
            if (now - start >= swingMs) return done();
            frame.current = requestAnimationFrame(tick);
          };
          frame.current = requestAnimationFrame(tick);
        }),
    }),
    [],
  );

  return (
    <Box className={"stage" + (push ? " stage--push" : "")} data-doors={doors} ref={stage}>
      <div className="stage__pic" aria-hidden="true">
        {/* A plain picture tag: the file is already sized and packed for a phone, and it is the first thing on the screen. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={restPath(doors)} alt="" width={1170} height={2532} fetchPriority="high" decoding="sync" draggable={false} />
        <canvas ref={canvas} width={585} height={1266} hidden data-frames={FRAMES} />
      </div>
      {children}
    </Box>
  );
}
