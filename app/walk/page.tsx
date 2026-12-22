import type { Metadata } from "next";
import { Walk } from "@/components/walk/Walk";
import { requireSession } from "@/lib/auth";

export const metadata: Metadata = { title: "The Walk — Flaneur." };
export const dynamic = "force-dynamic";

export default async function WalkPage() {
  await requireSession();
  return (
    <main className="walk-page">
      <Walk />
    </main>
  );
}
