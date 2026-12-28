"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

/** Lobbies this browser tab has shown its viewer a seat in, since it was loaded. */
const seatedHere = new Set<string>();

/** Called by the lobby while its viewer has a seat. */
export function rememberSeat(shareCode: string) {
  seatedHere.add(shareCode);
}

/**
 * The lobby page for a player who left. Opening the invite again takes them
 * straight back to their seat, but a page that was already open when they left
 * must not: lobbies refresh themselves all the time, and a refresh under way
 * during the leave lands here after it. Those only get the button.
 */
export function Rejoin({ shareCode }: { shareCode: string }) {
  const router = useRouter();
  const [waiting, setWaiting] = useState(() => seatedHere.has(shareCode));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (waiting) return;
    fetch(`/api/sessions/${shareCode}/join`, { method: "POST" })
      .then(async (res) => {
        if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "Something went wrong");
        router.refresh();
      })
      .catch((e) => {
        setError(e instanceof Error ? e.message : "Something went wrong");
        setWaiting(true);
      });
  }, [waiting, shareCode, router]);

  return (
    <div className="min-h-[60vh] flex items-center justify-center px-4">
      <Card className="w-full max-w-sm text-center" data-rejoin>
        <CardHeader>
          <CardTitle>{waiting ? "You left this game" : "Rejoining…"}</CardTitle>
          <CardDescription>{error ?? (waiting ? "Changed your mind? It hasn't started yet." : "Taking you back to your seat.")}</CardDescription>
        </CardHeader>
        {waiting && (
          <CardContent className="space-y-2">
            <Button className="w-full" onClick={() => setWaiting(false)}>
              Rejoin
            </Button>
            <Link href="/home" className={cn(buttonVariants({ variant: "outline" }), "w-full")}>
              Back to games
            </Link>
          </CardContent>
        )}
      </Card>
    </div>
  );
}
