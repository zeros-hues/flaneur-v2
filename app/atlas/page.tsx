import type { Metadata } from "next";
import Link from "next/link";
import { requireSession } from "@/lib/auth";
import "@/components/sheet/sheet.css";
import "@/components/sheet/atlas.css";

export const metadata: Metadata = { title: "atlas — flaneur" };

// Clusters are not computed yet, so the atlas only ever shows its cold start. Nothing here is faked.
export default async function AtlasPage() {
  await requireSession();
  return (
    <main className="atlas">
      <div className="atlas__map">
        <div className="atlas__cold">
          <span className="atlas__mark" aria-hidden="true" />
          <p className="atlas__cold-lead">Your map of ideas and people is still taking shape.</p>
          <p className="atlas__cold-sub">
            Keep saving what catches your attention — clusters emerge around 30 people.
          </p>
        </div>
      </div>
      <p className="atlas__foot">
        <Link href="/city">browse everyone</Link>
      </p>
    </main>
  );
}
