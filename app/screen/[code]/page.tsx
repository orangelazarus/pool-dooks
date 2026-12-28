import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db, sessions, sessionPlayers, profiles } from "@/lib/db";
import { createClient } from "@/lib/supabase/server";
import { getPlugin } from "@/lib/games/registry";
import { getViewerRole } from "@/lib/sessions/access";
import { EXPIRED_MESSAGE, expireIfStale } from "@/lib/sessions/expiry";
import { SessionNotice } from "@/components/session/SessionNotice";
import { ScreenFrame } from "@/components/screen/ScreenFrame";
import { ScreenLobby } from "@/components/screen/ScreenLobby";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Big screen · Pool Dooks", robots: { index: false, follow: false } };

/**
 * A session on a shared big screen: the lobby with a QR code, the game as an
 * observer sees it, then the results. The host may run it without a seat;
 * players may open it too. One page for every stage, so a TV left on it
 * follows the game from start to finish.
 */
export default async function ScreenPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;

  const [found] = await db.select().from(sessions).where(eq(sessions.shareCode, code));
  if (!found) redirect("/home");
  const session = await expireIfStale(found);
  if (session.status === "expired") return <SessionNotice title="This game expired" message={EXPIRED_MESSAGE} />;

  const plugin = getPlugin(session.gameType);
  if (!plugin.ScreenComponent) redirect(`/sessions/${code}`);

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const role = await getViewerRole(session, user?.id);
  if (role === "denied") {
    return (
      <SessionNotice
        title="This game is private"
        message="Only its host and players can put it on a big screen."
        signInNext={user ? undefined : `/screen/${code}`}
      />
    );
  }
  const isHost = !!user && user.id === session.hostId;

  const players = (
    await db
      .select({ playerId: sessionPlayers.playerId, username: profiles.username, avatarUrl: profiles.avatarUrl, seat: sessionPlayers.joinOrder })
      .from(sessionPlayers)
      .leftJoin(profiles, eq(sessionPlayers.playerId, profiles.id))
      .where(and(eq(sessionPlayers.sessionId, session.id), eq(sessionPlayers.isActive, true)))
      .orderBy(sessionPlayers.joinOrder)
  ).map((p) => ({ playerId: p.playerId!, username: p.username ?? "Unknown", avatarUrl: p.avatarUrl ?? undefined, seat: p.seat }));

  if (session.status === "lobby") {
    const { subtitle } = (await plugin.getLobbyMeta?.(session)) ?? { subtitle: "" };
    return (
      <ScreenFrame>
        <ScreenLobby
          shareCode={code}
          gameDisplayName={plugin.displayName}
          subtitle={subtitle}
          hostId={session.hostId}
          isHost={isHost}
          minPlayers={plugin.minPlayers}
          maxPlayers={plugin.maxPlayers}
          initialPlayers={players}
        />
      </ScreenFrame>
    );
  }

  if (session.status === "in_progress") {
    const screenProps = await plugin.buildScreenProps(session);
    // buildScreenProps settles an overdue deadline first, which may have ended the game.
    let deadline: Awaited<ReturnType<typeof plugin.getDeadline>> = null;
    if (plugin.usesDeadlines) {
      const [now] = await db.select({ status: sessions.status }).from(sessions).where(eq(sessions.id, session.id));
      if (now?.status === "completed") redirect(`/screen/${code}`);
      deadline = await plugin.getDeadline(session);
    }
    const { ScreenComponent } = plugin;
    return (
      <ScreenFrame>
        <ScreenComponent
          shareCode={code}
          // The screen is nobody's seat, whoever opened it.
          currentUserId=""
          hostId={session.hostId}
          isHost={isHost}
          deadline={deadline}
          players={players}
          {...screenProps}
        />
      </ScreenFrame>
    );
  }

  // Completed: the results, large.
  const result = await plugin.buildResult(session);
  const { RevealComponent, ScreenRevealComponent } = plugin;
  const onward = (
    <Link href={isHost ? plugin.browsePath : "/home"} className={cn(buttonVariants({ size: "lg" }))}>
      {isHost ? "Pick the next game" : "Home"}
    </Link>
  );
  if (ScreenRevealComponent) {
    return (
      <ScreenFrame>
        <ScreenRevealComponent {...result} shareCode={code} isHost={isHost} players={players} />
        <div className="fixed bottom-6 right-8">{onward}</div>
      </ScreenFrame>
    );
  }
  return (
    <ScreenFrame>
      {/* The reveal is laid out for a phone; zoomed, it reads from across a room. */}
      <div className="flex-1 w-full max-w-3xl mx-auto px-8 py-10 lg:[zoom:1.4]">
        <RevealComponent {...result} />
        <div className="flex justify-center gap-3 mt-10">{onward}</div>
      </div>
    </ScreenFrame>
  );
}
