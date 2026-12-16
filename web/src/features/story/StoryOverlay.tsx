import { motion, useReducedMotion } from "motion/react";
import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { Button } from "@/components/ui/button";
import { usePage, useManifest } from "@/lib/data/queries";
import { useOptionalParam } from "@/lib/url-state";
import { caption, STEPS, type StoryData } from "./steps";

const STORY_PARAMS = ["1", "2", "3", "4", "5", "6"];
const PAD = 8;
const FIND_EVERY_MS = 100;
const FIND_FOR_MS = 5000;
const IGNORED_KEY_TARGETS = 'input, textarea, select, [role="slider"]';
// The sticky top bar is 64 px; the caption card plus margins takes about 220 px at the bottom on phones.
const HEADER_OFFSET_PX = 80;
const TALL_RESERVE_PX = 300;

function useSpotlight(target: string, path: string, reduced: boolean) {
  const [rect, setRect] = useState<DOMRect | null>(null);
  useEffect(() => {
    let el: Element | null = null;
    let observer: ResizeObserver | undefined;
    let frame = 0;
    let timer = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => el && setRect(el.getBoundingClientRect()));
    };
    const attach = (found: Element) => {
      el = found;
      // A section taller than the room above the caption card goes to the top, under the sticky header,
      // so its title and first controls stay visible; shorter ones are centred.
      const box = found.getBoundingClientRect();
      const behavior = reduced ? "auto" : "smooth";
      if (box.height > window.innerHeight - TALL_RESERVE_PX) {
        window.scrollTo({ top: window.scrollY + box.top - HEADER_OFFSET_PX, behavior });
      } else {
        found.scrollIntoView({ block: "center", behavior });
      }
      setRect(found.getBoundingClientRect());
      window.addEventListener("scroll", measure, true);
      window.addEventListener("resize", measure);
      // Late-loading charts and page-transition offsets move the target without a scroll or resize event.
      observer = new ResizeObserver(measure);
      observer.observe(found);
      observer.observe(document.body);
    };
    const started = Date.now();
    const find = () => {
      const found = document.querySelector(`section[aria-label="${target}"]`);
      if (found) return attach(found);
      if (Date.now() - started < FIND_FOR_MS) timer = window.setTimeout(find, FIND_EVERY_MS);
    };
    find();
    return () => {
      clearTimeout(timer);
      setRect(null);
      cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener("scroll", measure, true);
      window.removeEventListener("resize", measure);
    };
  }, [target, path, reduced]);
  return rect;
}

export default function StoryOverlay() {
  const [story, setStory] = useOptionalParam("story", STORY_PARAMS);
  const navigate = useNavigate();
  const reduced = useReducedMotion() ?? false;
  const manifest = useManifest().data;
  const index = story ? Number(story) - 1 : 0;
  const step = STEPS[index] ?? STEPS[0]!;
  const page = usePage(step.page);
  const rect = useSpotlight(step.target, step.path, reduced);
  const nextRef = useRef<HTMLButtonElement>(null);
  const last = index === STEPS.length - 1;

  const go = (n: number) => navigate(`${STEPS[n]?.path ?? "/"}?story=${n + 1}`);
  const end = () => setStory(null);
  useEffect(() => {
    nextRef.current?.focus();
  }, [index]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.metaKey || e.ctrlKey || e.shiftKey) return;
      if (e.key === "Escape") {
        // The palette and store drawer close on this same Escape; leave the story for the next one.
        const open = document.querySelector('[role="dialog"][data-state="open"]');
        if (open && !open.querySelector("#story-title")) return;
        return setStory(null);
      }
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      if (e.target instanceof Element && e.target.closest(IGNORED_KEY_TARGETS)) return;
      const n = index + (e.key === "ArrowRight" ? 1 : -1);
      if (n >= 0 && n < STEPS.length) navigate(`${STEPS[n]?.path ?? "/"}?story=${n + 1}`);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, navigate, setStory]);

  if (!story) return null;

  const text =
    page.isPending || !manifest
      ? "Loading the figures…"
      : (caption(index, manifest, { [step.page]: page.data } as StoryData) ?? "This view has no figures for this step.");
  const glide = reduced ? { duration: 0 } : { type: "spring" as const, stiffness: 260, damping: 30 };

  return (
    <>
      {rect ? (
        <motion.div
          aria-hidden
          className="pointer-events-none fixed z-40 rounded-2xl ring-2 ring-accent"
          style={{ boxShadow: "0 0 0 9999px rgb(2 6 23 / 0.55)" }}
          initial={false}
          animate={{ top: rect.top - PAD, left: rect.left - PAD, width: rect.width + PAD * 2, height: rect.height + PAD * 2 }}
          transition={glide}
        />
      ) : null}
      <motion.div
        role="dialog"
        aria-modal="false"
        aria-labelledby="story-title"
        className="card-surface fixed inset-x-3 bottom-3 z-50 border border-line bg-panel p-4 shadow-lg md:inset-x-auto md:right-6 md:bottom-6 md:w-[380px]"
        initial={reduced ? false : { opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-xs text-muted">Step {index + 1} of {STEPS.length}</p>
            <h2 id="story-title" className="text-base font-semibold tracking-tight">{step.title}</h2>
          </div>
          <Button variant="ghost" aria-label="End the story" onClick={end} className="-mr-2 -mt-2 size-11 px-0 md:size-9">
            <X className="size-4" aria-hidden />
          </Button>
        </div>
        <motion.p
          key={index}
          className="mt-2 text-sm text-muted"
          initial={reduced ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
        >
          {text}
        </motion.p>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="outline" disabled={index === 0} onClick={() => go(index - 1)} className="h-11 md:h-9">
            Back
          </Button>
          <Button ref={nextRef} onClick={last ? end : () => go(index + 1)} className="h-11 md:h-9">
            {last ? "Finish" : "Next"}
          </Button>
        </div>
      </motion.div>
    </>
  );
}
