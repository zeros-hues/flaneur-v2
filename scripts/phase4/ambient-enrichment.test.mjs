import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";
import { parseHTML } from "linkedom";

const ROOT = process.cwd();
const read = (rel) => readFileSync(resolve(ROOT, rel), "utf8");

const outfile = resolve(ROOT, "node_modules/.cache/flaneur/ambient-enrichment.mjs");
mkdirSync(dirname(outfile), { recursive: true });
await build({
  stdin: {
    contents: `
      export * from './lib/ambient/profile-parser';
      export * from './lib/ambient/postgres-enrich';
      export * from './extension/lib/ambient-settings';
    `,
    resolveDir: ROOT,
  },
  outfile,
  bundle: true,
  platform: "node",
  format: "esm",
  packages: "external",
  tsconfig: resolve(ROOT, "tsconfig.json"),
});

const lib = await import(pathToFileURL(outfile).href);

function makeSqlMock(handler) {
  const fn = (strings, ...values) => {
    const text = strings.join(" ? ").replace(/\s+/g, " ").trim().toLowerCase();
    return Promise.resolve(handler(text, values));
  };
  fn.begin = async (...args) => {
    const work = args.length === 1 ? args[0] : args[1];
    return work(fn);
  };
  return fn;
}

// 1. Profile Parser: Extracts Full Sections AND Stays Safe on Partial Unscrolled DOM
test("parseAmbientProfileHtml extracts About, Experience, Education, and Skills cleanly, and handles partial DOM safely", () => {
  const fullHtml = `
    <main id="workspace">
      <section componentkey="profileTopcard">
        <h1>Yuvraj Singh</h1>
        <div class="text-body-medium break-words">AI Design Engineer · Building Rifa AI · Ex- Myntra | HRX</div>
        <span class="text-body-small inline t-black--light break-words">Bengaluru, Karnataka, India</span>
      </section>
      <section>
        <div id="about"></div>
        <h2>About</h2>
        <div class="inline-show-more-text"><span aria-hidden="true">Design engineer building expressive AI-native products and spatial tooling.</span></div>
      </section>
      <section>
        <div id="experience"></div>
        <h2>Experience</h2>
        <ul>
          <li class="artdeco-list__item">
            <span class="t-bold"><span aria-hidden="true">Founding Design Engineer</span></span>
            <span class="t-14 t-normal"><span aria-hidden="true">Rifa AI · Full-time</span></span>
            <span class="t-14 t-normal">Jan 2025 - Present</span>
          </li>
          <li class="artdeco-list__item">
            <span class="t-bold"><span aria-hidden="true">Product Designer</span></span>
            <span class="t-14 t-normal"><span aria-hidden="true">Myntra · Full-time</span></span>
            <span class="t-14 t-normal">Jun 2022 - Dec 2024</span>
          </li>
        </ul>
      </section>
      <section>
        <div id="education"></div>
        <h2>Education</h2>
        <ul>
          <li class="artdeco-list__item">
            <span class="t-bold"><span aria-hidden="true">Indian Institute of Science (IISc)</span></span>
            <span class="t-14 t-normal"><span aria-hidden="true">M.Des, Product Design</span></span>
          </li>
        </ul>
      </section>
      <section>
        <div id="skills"></div>
        <h2>Skills</h2>
        <ul>
          <li><span class="t-bold"><span aria-hidden="true">Design Engineering</span></span></li>
          <li><span class="t-bold"><span aria-hidden="true">Spatial Interfaces</span></span></li>
        </ul>
      </section>
    </main>
  `;

  const parsed = lib.parseAmbientProfileHtml(fullHtml);
  assert.equal(parsed.headline, "AI Design Engineer · Building Rifa AI · Ex- Myntra | HRX");
  assert.equal(parsed.location, "Bengaluru, Karnataka, India");
  assert.match(parsed.about, /expressive AI-native products/);
  assert.equal(parsed.roles.length, 2);
  assert.equal(parsed.roles[0].title, "Founding Design Engineer");
  assert.equal(parsed.roles[0].company, "Rifa AI");
  assert.equal(parsed.roles[0].isCurrent, true);
  assert.equal(parsed.roles[1].company, "Myntra");
  assert.equal(parsed.roles[1].isCurrent, false);
  assert.equal(parsed.education.length, 1);
  assert.equal(parsed.education[0].school, "Indian Institute of Science (IISc)");
  assert.equal(parsed.education[0].degree, "M.Des");
  assert.equal(parsed.education[0].fieldOfStudy, "Product Design");
  assert.deepEqual(parsed.skills, ["Design Engineering", "Spatial Interfaces"]);
  assert.deepEqual(parsed.sectionsCovered, ["topcard", "about", "experience", "education", "skills"]);

  // Partial unscrolled DOM should never fail or fabricate roles
  const partial = lib.parseAmbientProfileHtml(
    `<section componentkey="profileTopcard"><h1>Yuvraj Singh</h1><div class="text-body-medium">AI Design Engineer</div></section>`,
  );
  assert.equal(partial.headline, "AI Design Engineer");
  assert.deepEqual(partial.roles, []);
  assert.deepEqual(partial.education, []);
});

// 2. Closed-World Eligibility & Cooldown Guard
test("checkAmbientEligibility rejects unknown strangers, archived people, and recent syncs; allows same-hour scroll follow-up", async () => {
  const now = new Date("2026-12-24T08:00:00Z");
  const knownUrl = "https://www.linkedin.com/in/yuvraj-singh/";
  const recentSync = new Date("2026-12-24T07:40:00Z"); // 20 mins ago

  const mockSql = makeSqlMock((query, values) => {
    if (query.includes("from public.person p")) {
      const url = values[0];
      if (url === knownUrl) {
        return [
          {
            id: "11111111-1111-4111-8111-111111111111",
            name: "Yuvraj Singh",
            headline: "Product Designer",
            about: null,
            location: null,
            archivedAt: null,
            attentionTier: "dormant",
            lastProfileSyncAt: recentSync,
          },
        ];
      }
      if (url === "https://www.linkedin.com/in/archived-person/") {
        return [
          {
            id: "22222222-2222-4222-8222-222222222222",
            name: "Archived",
            headline: null,
            about: null,
            location: null,
            archivedAt: "2026-01-01T00:00:00Z",
            attentionTier: "stamped",
            lastProfileSyncAt: null,
          },
        ];
      }
      return [];
    }
    return [];
  });

  const stranger = await lib.checkAmbientEligibility(mockSql, "https://www.linkedin.com/in/random-stranger/", { now });
  assert.equal(stranger.eligible, false);
  assert.equal(stranger.reason, "unknown");

  const archived = await lib.checkAmbientEligibility(mockSql, "https://www.linkedin.com/in/archived-person/", { now });
  assert.equal(archived.eligible, false);
  assert.equal(archived.reason, "archived");

  const recent = await lib.checkAmbientEligibility(mockSql, knownUrl, { now });
  assert.equal(recent.eligible, false);
  assert.equal(recent.reason, "recent");

  const followUp = await lib.checkAmbientEligibility(mockSql, knownUrl, {
    now,
    allowScrollFollowUp: true,
  });
  assert.equal(followUp.eligible, true);
  assert.equal(followUp.attentionTier, "dormant");
});

// 3. Additive-Only Server Merge: Preserves Dormant Tier, Creates Zero Encounters, Preserves Existing Roles
test("applyAmbientProfileEnrichment merges additively, preserves attention_tier='dormant', and creates zero encounters", async () => {
  const existingRoles = [{ title: "Product Designer", company: "Myntra", sortIndex: 0 }];
  const insertedRoles = [];
  const insertedEducation = [];
  const insertedSkills = [];
  const insertedSnapshots = [];
  const touchedEncounters = [];
  const touchedAttentionTier = [];

  const mockConn = makeSqlMock((query, values) => {
    if (query.includes("from public.person p") && query.includes("last_profile_sync_at")) {
      return [
        {
          id: "11111111-1111-4111-8111-111111111111",
          name: "Yuvraj Singh",
          headline: "Designer at Myntra",
          about: null,
          location: null,
          archivedAt: null,
          attentionTier: "dormant",
          lastProfileSyncAt: null,
        },
      ];
    }
    if (query.includes("update public.object_ref") && query.includes("attention_tier")) {
      touchedAttentionTier.push(query);
      return [];
    }
    if (query.includes("into public.encounter")) {
      touchedEncounters.push(query);
      return [];
    }
    if (query.startsWith("insert into public.snapshot")) {
      insertedSnapshots.push(values);
      return [];
    }
    if (query.startsWith("select r.title, o.display_name")) {
      return existingRoles;
    }
    if (query.startsWith("select id from public.organisation where slug")) {
      return [];
    }
    if (query.startsWith("insert into public.role")) {
      insertedRoles.push(values);
      return [];
    }
    if (query.startsWith("select school, degree, sort_index")) {
      return [];
    }
    if (query.startsWith("insert into public.education")) {
      insertedEducation.push(values);
      return [];
    }
    if (query.startsWith("insert into public.skill")) {
      insertedSkills.push(values[2]);
      return [{ id: values[0] }];
    }
    return [];
  });

  const html = `
    <section componentkey="profileTopcard">
      <h1>Yuvraj Singh</h1>
      <div class="text-body-medium">AI Design Engineer · Building Rifa AI · Ex- Myntra</div>
    </section>
    <section>
      <div id="experience"></div><h2>Experience</h2>
      <ul>
        <li class="artdeco-list__item">
          <span class="t-bold"><span aria-hidden="true">Founding Design Engineer</span></span>
          <span class="t-14 t-normal"><span aria-hidden="true">Rifa AI</span></span>
          <span class="t-14 t-normal">Jan 2025 - Present</span>
        </li>
        <li class="artdeco-list__item">
          <span class="t-bold"><span aria-hidden="true">Product Designer</span></span>
          <span class="t-14 t-normal"><span aria-hidden="true">Myntra</span></span>
        </li>
      </ul>
    </section>
    <section>
      <div id="skills"></div><h2>Skills</h2>
      <ul><li><span class="t-bold"><span aria-hidden="true">AI Systems</span></span></li></ul>
    </section>
  `;

  const outcome = await lib.applyAmbientProfileEnrichment(mockConn, {
    profileUrl: "https://www.linkedin.com/in/yuvraj-singh/",
    html,
    extensionVersion: "0.3.3",
    clientCapturedAt: "2026-12-24T08:00:00.000Z",
    now: new Date("2026-12-24T08:00:00.000Z"),
  });

  assert.equal(outcome.status, "enriched");
  assert.equal(outcome.attentionTier, "dormant");
  assert.equal(outcome.addedRoles, 1, "should add only the new Rifa AI role and skip existing Myntra role");
  assert.equal(outcome.addedSkills, 1);
  assert.equal(insertedSnapshots.length, 1);
  assert.equal(touchedEncounters.length, 0, "must create zero synthetic encounters");
  assert.equal(touchedAttentionTier.length, 0, "must never alter attention_tier");
});

// 4. Extension Contracts: Default-OFF, Route/Self Guards, Cooldown, Zero New Permissions & Options IDs
test("extension v0.3.3 enforces default-OFF, canonical overview route guard, self-profile guard, and empty host_permissions", () => {
  assert.equal(lib.DEFAULT_AMBIENT_STATE.enabled, false);

  assert.equal(lib.extractCanonicalProfileSlug("https://www.linkedin.com/in/Elena-Vance/"), "elena-vance");
  assert.equal(lib.extractCanonicalProfileSlug("https://www.linkedin.com/in/elena-vance"), "elena-vance");
  assert.equal(lib.extractCanonicalProfileSlug("https://www.linkedin.com/in/elena-vance/recent-activity/all/"), null);
  assert.equal(lib.extractCanonicalProfileSlug("https://www.linkedin.com/in/elena-vance/details/experience/"), null);
  assert.equal(lib.extractCanonicalProfileSlug("https://www.linkedin.com/feed/"), null);

  const selfDom = parseHTML(
    `<section componentkey="profileTopcard"><h1>Dinesh</h1><button aria-label="Edit intro">Edit</button></section>`,
  ).document;
  assert.equal(lib.isSelfProfileDom(selfDom), true);

  const otherDom = parseHTML(
    `<section componentkey="profileTopcard"><h1>Elena Vance</h1><button aria-label="Message Elena">Message</button></section>`,
  ).document;
  assert.equal(lib.isSelfProfileDom(otherDom), false);

  const now = 1_000_000;
  assert.equal(
    lib.hasActiveLocalCooldown({ enabled: true, cooldowns: { "elena-vance": now + 60_000 }, recent: [] }, "elena-vance", now),
    true,
  );
  assert.equal(
    lib.hasActiveLocalCooldown({ enabled: true, cooldowns: { "elena-vance": now - 1 }, recent: [] }, "elena-vance", now),
    false,
  );

  const manifest = JSON.parse(read("extension/manifest.json"));
  const optionsHtml = read("extension/options.html");
  assert.equal(manifest.version, "0.3.3");
  assert.deepEqual(manifest.host_permissions, []);
  for (const id of ["secret", "status", "refresh", "queue", "media-section", "media-queue", "ambient-toggle", "ambient-log"]) {
    assert.match(optionsHtml, new RegExp(`id="${id}"`), `options.html must contain #${id}`);
  }
});
