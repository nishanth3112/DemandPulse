import { lazy, Suspense } from "react";
import { LoadingCard, QueryView } from "@/components/states";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { useStoreFile } from "@/lib/data/queries";
import { useIsPhone } from "@/lib/media";
import { useStoreDrawer } from "@/lib/store-drawer";

// Recharts lives in the body chunk so the app shell (which mounts the drawer) stays light.
const StoreDrawerBody = lazy(() => import("./StoreDrawerBody"));

export function StoreDrawer() {
  const { code, close } = useStoreDrawer();
  const phone = useIsPhone();
  const file = useStoreFile(code);
  const profile = file.data?.profile;
  return (
    <Sheet open={code !== null} onOpenChange={(open) => !open && close()}>
      <SheetContent
        side={phone ? "bottom" : "right"}
        className={phone ? "max-h-[88dvh] overflow-y-auto border-line bg-background p-4" : "w-full overflow-y-auto border-line bg-background p-6 sm:max-w-xl"}
      >
        <SheetTitle className="text-lg font-semibold tracking-tight">{code ?? "Store"}</SheetTitle>
        <SheetDescription className="text-sm text-muted">
          {profile ? `${profile.store_region} · ${profile.store_format} · ${profile.lifecycle.replaceAll("_", " ")} · ${profile.weeks_active} weeks trading` : "Store details"}
        </SheetDescription>
        {code ? (
          <QueryView query={file} loading={<LoadingCard height={260} />}>
            {(f) => (
              <Suspense fallback={<LoadingCard height={260} />}>
                <StoreDrawerBody file={f} />
              </Suspense>
            )}
          </QueryView>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
