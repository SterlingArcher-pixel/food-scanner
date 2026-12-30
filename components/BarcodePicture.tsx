import { bars } from "@/lib/ean";

/** A scanned number drawn as its own bars, with its digits under it. A number it can't draw shows as digits alone. */
export default function BarcodePicture({ code }: { code: string }) {
  const all = bars(code);
  const starts = all?.reduce<number[]>((xs, b, i) => [...xs, i ? xs[i - 1] + all[i - 1].w : 0], []) ?? [];
  const wide = all?.reduce((n, b) => n + b.w, 0) ?? 0;
  return (
    <figure className="barcode">
      {all && (
        <svg viewBox={`0 0 ${wide} 30`} preserveAspectRatio="none" aria-hidden="true" shapeRendering="crispEdges">
          {all.map((b, i) => b.black && <rect key={i} x={starts[i]} y="0" width={b.w} height="30" />)}
        </svg>
      )}
      <figcaption>
        <span className="sr">Barcode </span>
        {code}
      </figcaption>
    </figure>
  );
}
