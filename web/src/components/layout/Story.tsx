import { lazy, Suspense } from "react";
import { useOptionalParam } from "@/lib/url-state";

const StoryOverlay = lazy(() => import("@/features/story/StoryOverlay"));

const STORY_STEPS = ["1", "2", "3", "4", "5", "6"] as const;

export function Story() {
  const [story] = useOptionalParam("story", STORY_STEPS);
  return story ? (
    <Suspense fallback={null}>
      <StoryOverlay />
    </Suspense>
  ) : null;
}
