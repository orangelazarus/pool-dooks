"use client";
import { ArrowRight } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { PlayerTag, SlideControls, Stage, useSlides, type StagePlayer } from "@/lib/game-sdk/client";
import { cn } from "@/lib/utils";
import { DrawingView } from "./DrawingView";

type Page = { kind: "text"; text: string; by: string } | { kind: "drawing"; drawing: string; by: string } | { kind: "skipped"; by: string };
interface RevealBook {
  id: string;
  owner: string;
  entries: Page[];
}

type Slide = { kind: "cover"; book: RevealBook } | { kind: "ending"; book: RevealBook } | { kind: "page"; book: RevealBook; at: number } | { kind: "end" };

interface EpycScreenRevealProps {
  players: StagePlayer[];
  title: string;
  books: RevealBook[];
}

const COVER_MS = 3000;
const PAGE_MS = 5500;

/** The books read out to the room: one page at a time, each beside the page it came from. */
export function EpycScreenReveal({ players, title, books }: EpycScreenRevealProps) {
  const slides: Slide[] = [
    ...books
      .map((b) => ({ ...b, entries: b.entries.filter((e) => e.kind !== "skipped") }))
      .filter((b) => b.entries.length > 0)
      .flatMap((book): Slide[] => [
        { kind: "cover", book },
        ...book.entries.map((_, at): Slide => ({ kind: "page", book, at })),
        { kind: "ending", book },
      ]),
    { kind: "end" },
  ];
  const show = useSlides(slides.length, (i) => (slides[i]?.kind === "cover" ? COVER_MS : PAGE_MS));
  const slide = slides[show.index];
  // The reveal has names, not ids.
  const tag = (username: string) => <PlayerTag players={players} id={players.find((p) => p.username === username)?.playerId ?? ""} name={username} />;
  const frame = { title, headlineKey: show.index, controls: <SlideControls {...show} /> };

  if (slide.kind === "end") {
    return (
      <Stage {...frame} headline="The end!" detail="How every book started, and where it ended up">
        <ul className={cn("w-full max-w-[90rem] space-y-3", books.length > 7 ? "text-xl" : "text-3xl")}>
          {books.map((b) => {
            const [first, last] = ends(b);
            return (
              first && (
                <li key={b.id} className="flex items-center justify-center gap-4 rounded-2xl bg-card px-6 py-3 text-center">
                  <span className="flex-1">“{first}”</span>
                  <ArrowRight className="size-8 shrink-0 text-primary" />
                  <span className="flex-1 font-bold">“{last}”</span>
                </li>
              )
            );
          })}
        </ul>
      </Stage>
    );
  }

  const { book } = slide;
  if (slide.kind === "cover") {
    return <Stage {...frame} headline={<>{tag(book.owner)}&apos;s book</>} detail={`Page by page, ${book.entries.length} in all`} />;
  }

  if (slide.kind === "ending") {
    const [first, last] = ends(book);
    return (
      <Stage {...frame} headline={first === last ? "And that was the whole book!" : "So that went well!"} detail={<>From {tag(book.owner)}&apos;s book</>}>
        <p className="max-w-[80rem] text-center text-5xl leading-snug">
          “{first}”
          {first !== last && (
            <>
              <span className="my-4 block text-3xl text-muted-foreground">somehow became</span>
              <strong className="text-primary">“{last}”</strong>
            </>
          )}
        </p>
      </Stage>
    );
  }

  const page = book.entries[slide.at];
  const before = slide.at > 0 ? book.entries[slide.at - 1] : null;
  return (
    <Stage
      {...frame}
      status={`${book.owner}'s book · page ${slide.at + 1} of ${book.entries.length}`}
      headline={
        <>
          {tag(page.by)} {page.kind === "drawing" ? "drew this" : slide.at === 0 ? "started with" : "thought it was"}
        </>
      }
    >
      <div className="flex w-full items-center justify-center gap-12" data-screen-page={slide.at}>
        {before && (
          <div className="w-[26rem] shrink-0 opacity-70">
            <PageView page={before} small />
          </div>
        )}
        {before && <ArrowRight className="size-16 shrink-0 text-primary" />}
        <AnimatePresence mode="wait">
          <motion.div
            key={show.index}
            initial={{ opacity: 0, scale: 0.6, rotate: 3 }}
            animate={{ opacity: 1, scale: 1, rotate: 0 }}
            transition={{ type: "spring", stiffness: 200, damping: 16 }}
            className="flex max-w-[52rem] flex-1 justify-center"
          >
            <PageView page={page} />
          </motion.div>
        </AnimatePresence>
      </div>
    </Stage>
  );
}

/** The book's first and last words. */
function ends(book: RevealBook): [string | undefined, string | undefined] {
  const words = book.entries.flatMap((e) => (e.kind === "text" ? [e.text] : []));
  return [words[0], words.at(-1)];
}

function PageView({ page, small = false }: { page: Page; small?: boolean }) {
  if (page.kind === "drawing") return <DrawingView drawing={page.drawing} className={small ? "max-w-[22rem]" : "max-w-[34rem]"} />;
  if (page.kind === "text") {
    return (
      <p className={cn("w-full rounded-3xl bg-card text-center font-bold leading-snug", small ? "px-6 py-8 text-3xl" : "px-12 py-16 text-6xl")}>“{page.text}”</p>
    );
  }
  return null;
}
