import type { Metadata } from "next";
import { getPlugin } from "@/lib/games/registry";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { listFinishedSessions } from "@/lib/sessions/history";
import { RecentGames } from "@/components/session/RecentGames";
import { SITE_IMAGE } from "@/lib/site";

export const dynamic = "force-dynamic";

// Each game's page is public, so this is what a search result or a pasted link shows.
export async function generateMetadata({ params }: { params: Promise<{ gameType: string }> }): Promise<Metadata> {
  const { gameType } = await params;
  let plugin;
  try {
    plugin = getPlugin(gameType);
  } catch {
    return {};
  }
  const title = `${plugin.displayName} · Play online with friends`;
  const description = `${plugin.description}. Free on any device, no account needed.`.replace(/([.!?])\./, "$1");
  return {
    title: `${title} | Pool Dooks`,
    description,
    alternates: { canonical: plugin.browsePath },
    openGraph: { title, description, url: plugin.browsePath, siteName: "Pool Dooks", type: "website", images: [SITE_IMAGE] },
    twitter: { card: "summary", title, description, images: [SITE_IMAGE] },
  };
}

export default async function GameBrowsePage({
  params,
  searchParams,
}: {
  params: Promise<{ gameType: string }>;
  searchParams?: Promise<Record<string, string>>;
}) {
  const { gameType } = await params;

  let plugin;
  try {
    plugin = getPlugin(gameType);
  } catch {
    notFound();
  }

  const { data: { user } } = await (await createClient()).auth.getUser();
  const finished = await listFinishedSessions(gameType, user?.id ?? null);

  const { BrowsePage } = plugin;
  return (
    <>
      <BrowsePage searchParams={searchParams} />
      {/* Every game gets its finished games listed, without any code of its own. */}
      <RecentGames gameType={gameType} games={finished} />
    </>
  );
}
