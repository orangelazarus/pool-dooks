"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { MonitorUp, UserPlus } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

/**
 * The lobby page for a host who runs the game on a big screen and has no seat:
 * on this device (say, their phone) they can go to the screen, or sit down and play.
 */
export function ScreenHostNotice({ shareCode }: { shareCode: string }) {
  const router = useRouter();
  const [joining, setJoining] = useState(false);

  const takeSeat = async () => {
    setJoining(true);
    try {
      const res = await fetch(`/api/sessions/${shareCode}/join`, { method: "POST" });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "Something went wrong");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Something went wrong");
      setJoining(false);
    }
  };

  return (
    <div className="min-h-[60vh] flex items-center justify-center px-4">
      <Card className="w-full max-w-sm text-center" data-screen-host>
        <CardHeader>
          <CardTitle>You&apos;re running the big screen</CardTitle>
          <CardDescription>
            You host this game from a shared screen and don&apos;t have a seat. You can still play: take a seat
            here, and keep the big screen open on the other device.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          <Link href={`/screen/${shareCode}`} className={cn(buttonVariants(), "w-full gap-2")}>
            <MonitorUp className="h-4 w-4" /> Open the big screen
          </Link>
          <Button variant="outline" className="w-full gap-2" disabled={joining} onClick={takeSeat}>
            <UserPlus className="h-4 w-4" /> {joining ? "Joining…" : "Take a seat and play"}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
