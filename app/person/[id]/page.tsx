import { TrajectoryRelationships } from "@/components/inspection/TrajectoryRelationships";
import { CareerRelationships } from "@/components/inspection/CareerRelationships";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Notes } from "@/components/person/Notes";
import { ObservationInspector } from "@/components/person/ObservationInspector";
import { IdentityInspector } from "@/components/person/IdentityInspector";
import { PersonArchive } from "@/components/person/PersonArchive";
import { PersonBroadsheet } from "@/components/person/PersonBroadsheet";
import { MemoryTrail } from "@/components/inspection/MemoryTrail";
import { ProfileRelationships } from "@/components/inspection/ProfileRelationships";
import { AuthorshipRelationships } from "@/components/inspection/AuthorshipRelationships";
import { ConceptRelationships } from "@/components/inspection/ConceptRelationships";
import { requireSession } from "@/lib/auth";
import { loadPerson } from "@/lib/views/person";
import { buildPersonViewModel } from "@/lib/person/view-model";
import { safeSourceUrl } from "@/lib/inspection/source";
import { readTrail } from "@/lib/trail/runtime";
import { trailQuery, type TrailParams } from "@/lib/trail/params";
import { Archive } from "./archive";
import "@/components/sheet/sheet.css";
import "@/components/person/person.css";
import "@/components/person/person-broadsheet.css";

export const metadata = { title: "Person · flaneur" };
export const dynamic = "force-dynamic";

export default async function PersonPage({ params, searchParams }: TrailParams) {
  await requireSession();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  let query;
  try {
    query = trailQuery(await searchParams);
  } catch {
    notFound();
  }
  let view, trail;
  try {
    [view, trail] = await Promise.all([loadPerson(id), readTrail("person", id, query)]);
  } catch {
    return (
      <main className="sheet">
        <p role="alert">Person inspection is unavailable. Please try again.</p>
      </main>
    );
  }
  if (!view || !trail) notFound();

  const profileUrl = safeSourceUrl(view.profileUrl);
  const model = buildPersonViewModel(view);

  return (
    <PersonBroadsheet
      model={model}
      profileUrl={profileUrl}
      archiveControlSlot={
        <PersonArchive
          personId={view.id}
          name={view.name}
          archivedAt={view.archivedAt?.toISOString() ?? null}
        />
      }
      notesSlot={
        <Notes
          personId={view.id}
          initial={view.notes}
          authored={view.authoredNotes}
          readOnly={view.archivedAt !== null}
        />
      }
      trailSlot={<MemoryTrail view={trail} query={query} />}
      relationshipsSlot={
        <div className="person-rel-stack">
          <ProfileRelationships kind="person" id={view.id} />
          <AuthorshipRelationships kind="person" id={view.id} />
          <ConceptRelationships kind="person" id={view.id} />
          <CareerRelationships id={view.id} />
          <TrajectoryRelationships id={view.id} />
        </div>
      }
      ledgerSlot={
        <div className="person-ledger-stack">
          <ObservationInspector personId={view.id} />
          <IdentityInspector personId={view.id} personName={view.name} />
          <Archive view={view} />
        </div>
      }
    />
  );
}
