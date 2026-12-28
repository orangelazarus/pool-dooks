"use client";
import { useMemo } from "react";
import { motion } from "framer-motion";
import { PlayerTag, SlideControls, Stage, useSlides, type StagePlayer } from "@/lib/game-sdk/client";
import { cn } from "@/lib/utils";
import { storyPages } from "../storyPages";

interface PoolDooksScreenRevealProps {
  players: StagePlayer[];
  title: string;
  resultText: string;
  answersWithMeta: Array<{ tokenId: string; label: string; value: string; player: string }>;
}

const TITLE_MS = 3500;
/** Slow enough to read aloud. */
const MS_PER_CHAR = 75;
const MIN_PAGE_MS = 5000;

/** The story read out to the room a few sentences at a time, with whose word is whose. */
export function PoolDooksScreenReveal({ players, title, resultText, answersWithMeta }: PoolDooksScreenRevealProps) {
  const pages = useMemo(() => storyPages(resultText), [resultText]);
  const chars = (i: number) => (pages[i - 1] ?? []).reduce((n, p) => n + p.text.length, 0);
  // The title, the story, and everyone's words.
  const show = useSlides(pages.length + 2, (i) => (i === 0 ? TITLE_MS : Math.max(MIN_PAGE_MS, chars(i) * MS_PER_CHAR)));
  const tag = (username: string) => <PlayerTag players={players} id={players.find((p) => p.username === username)?.playerId ?? ""} name={username} />;
  const giver = (value: string) => answersWithMeta.find((a) => a.value === value)?.player;
  const frame = { title: "Pool Dooks", headlineKey: show.index === 0 ? 0 : show.index > pages.length ? 2 : 1, controls: <SlideControls {...show} /> };

  if (show.index === 0) {
    return <Stage {...frame} headline={title} detail={<>A story by {players.map((p) => p.username).join(", ")}</>} />;
  }

  if (show.index > pages.length) {
    return (
      <Stage {...frame} headline="The end!" detail="Who is to blame for what">
        <ul className="flex max-w-[92rem] flex-wrap justify-center gap-3" data-screen-credits>
          {answersWithMeta.map((a) => (
            <li key={a.tokenId} className={cn("flex items-center gap-3 rounded-2xl bg-card px-5 py-2", answersWithMeta.length > 20 ? "text-xl" : "text-2xl")}>
              <strong>{a.value}</strong> {tag(a.player)}
            </li>
          ))}
        </ul>
      </Stage>
    );
  }

  const page = pages[show.index - 1];
  const givers = [...new Set(page.flatMap((p) => (p.given ? [giver(p.text)] : [])).filter((n) => n !== undefined))];
  const long = chars(show.index) > 260;
  return (
    <Stage
      {...frame}
      status={`${show.index} of ${pages.length}`}
      headline={title}
      footer={
        <p className="flex min-h-12 items-center justify-center gap-3 text-2xl text-muted-foreground">
          {givers.length > 0 && <>Words by {givers.map((g) => <span key={g}>{tag(g)}</span>)}</>}
        </p>
      }
    >
      <motion.p
        key={show.index}
        initial={{ opacity: 0, x: 60 }}
        animate={{ opacity: 1, x: 0 }}
        className={cn("max-w-[84rem] whitespace-pre-wrap text-center font-medium", long ? "text-4xl leading-normal" : "text-6xl leading-normal")}
        data-screen-story
      >
        {page.map((part, i) =>
          part.given ? (
            <motion.strong
              key={i}
              initial={{ opacity: 0, scale: 0.3 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.5 + i * 0.25, type: "spring", stiffness: 300, damping: 13 }}
              className="mx-1 inline-block rounded-xl bg-primary px-4 font-black text-primary-foreground"
            >
              {part.text}
            </motion.strong>
          ) : (
            <span key={i}>{part.text}</span>
          )
        )}
      </motion.p>
    </Stage>
  );
}
