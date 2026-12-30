import type { PhotoThumb } from "@/lib/photo-thumb";

/** The person's own photo. */
export default function PhotoPicture({ photo, small }: { photo: PhotoThumb; /** The size that sits beside the food's name. */ small?: boolean }) {
  return (
    // Made on the phone a moment ago, so there is nothing for an image service to do.
    // eslint-disable-next-line @next/next/no-img-element
    <img className={small ? "photo photo--small" : "photo"} src={photo.url} width={photo.w} height={photo.h} alt="Your photo" />
  );
}
