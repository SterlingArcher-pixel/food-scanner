import type { PhotoPrint } from "@/lib/photo-print";

/** The person's own photo, as the machine prints it: black dots on paper. */
export default function PhotoPicture({ print, small }: { print: PhotoPrint; /** The size of a stamp, for beside the food's name. */ small?: boolean }) {
  return (
    <figure className={small ? "dots dots--small" : "dots"}>
      {/* Made on the phone a moment ago, so there is nothing for an image service to do. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={print.url} width={print.w} height={print.h} alt="Your photo, printed" />
    </figure>
  );
}
