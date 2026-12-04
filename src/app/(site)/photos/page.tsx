import type { Metadata } from "next";
import { PhotoGallery } from "@/components/site/PhotoGallery";
import { PhotoSubmit } from "@/components/site/PhotoSubmit";
import { PageHeader } from "@/components/ui";
import { getPhotos } from "@/lib/data";

export const metadata: Metadata = {
  title: "Photos",
  description: "Photos from past Tuesdays at Warehouse Swing in Wixom, MI.",
};

export default async function PhotosPage() {
  "use cache";
  const photos = await getPhotos();

  return (
    <div className="wrap fold-one pt-12 pb-[72px]">
      <PageHeader eyebrow="THE GALLERY" hi="FLOOR" lead="Tuesdays, as they happened.">
        FROM THE
      </PageHeader>

      {photos.length ? (
        <PhotoGallery photos={photos} />
      ) : (
        <div className="mt-8 grid auto-rows-[110px] grid-cols-2 gap-2.5 min-[700px]:auto-rows-[150px] min-[700px]:grid-cols-4 min-[700px]:gap-3.5">
          {Array.from({ length: 8 }, (_, i) => (
            <div key={i} className="hatch border border-line" />
          ))}
        </div>
      )}

      <PhotoSubmit />
    </div>
  );
}
