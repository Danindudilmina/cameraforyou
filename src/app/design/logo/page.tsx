/* eslint-disable @next/next/no-img-element -- review page compares raw image files side by side */
import type { Metadata } from "next";
import { getMessages } from "@/i18n";

export const metadata: Metadata = { title: "Logo check", robots: { index: false, follow: false } };

const t = getMessages().logoReview;

function Panel({ label, dark, children }: { label: string; dark?: boolean; children: React.ReactNode }) {
  return (
    <figure className="flex flex-col gap-2">
      <div
        className={`flex min-h-40 items-center justify-center overflow-hidden rounded-card border p-4 ${
          dark ? "border-ink bg-black" : "border-line bg-off-white"
        }`}
      >
        {children}
      </div>
      <figcaption className="text-sm text-muted">{label}</figcaption>
    </figure>
  );
}

function Section({ title, children, note }: { title: string; children: React.ReactNode; note?: string }) {
  return (
    <section className="flex flex-col gap-4 border-t border-line pt-6">
      <h2 className="text-xl font-semibold">{title}</h2>
      {note && <p className="text-muted">{note}</p>}
      {children}
    </section>
  );
}

export default function LogoReview() {
  return (
    <main className="mx-auto flex w-full max-w-content flex-col gap-8 px-4 py-6 sm:px-6 md:py-10">
      <header className="-mx-4 -mt-6 flex h-14 items-center bg-black px-4 sm:-mx-6 sm:px-6 md:-mt-10">
        <img src="/brand/wordmark-on-dark.svg" alt="Camera For You" className="h-5 w-auto" />
      </header>

      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-bold">{t.title}</h1>
        <p className="text-muted">{t.intro}</p>
      </div>

      <Section title={t.wordmark}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Panel label={`${t.original}: brand/cover.jpg (${t.zoomed})`} dark>
            <div
              role="img"
              aria-label="Original wordmark, enlarged from the cover image"
              className="aspect-[185/40] w-4/5"
              style={{
                backgroundImage: "url(/brand/originals/cover.jpg)",
                backgroundSize: "443% auto",
                backgroundPosition: "26% 34.4%",
              }}
            />
          </Panel>
          <Panel label={`${t.redrawn}: wordmark-on-dark.svg`} dark>
            <img src="/brand/wordmark-on-dark.svg" alt="Redrawn wordmark on black" className="w-4/5" />
          </Panel>
        </div>
      </Section>

      <Section title={t.icon}>
        <div className="grid grid-cols-2 gap-4">
          <Panel label={`${t.original}: brand/profile.jpg`} dark>
            <img src="/brand/originals/profile.jpg" alt="Original icon image" className="w-full" />
          </Panel>
          <Panel label={`${t.redrawn}: icon-on-black.svg`} dark>
            <img src="/brand/icon-on-black.svg" alt="Redrawn icon on black" className="w-full" />
          </Panel>
        </div>
      </Section>

      <Section title={t.cover}>
        <Panel label={`${t.original}: brand/cover.jpg`} dark>
          <img src="/brand/originals/cover.jpg" alt="Original cover image" className="w-full" />
        </Panel>
      </Section>

      <Section title={t.overlay} note={t.overlayNote}>
        <div className="relative mx-auto aspect-square w-full max-w-md overflow-hidden rounded-card bg-black">
          <img src="/brand/originals/profile.jpg" alt="" className="absolute inset-0 h-full w-full" />
          <img
            src="/brand/icon.svg"
            alt="Redrawn icon placed over the original"
            className="absolute mix-blend-difference"
            style={{ left: "20.556%", top: "31.25%", width: "58.889%" }}
          />
        </div>
      </Section>

      <Section title={t.onLight}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Panel label="wordmark-on-light.svg">
            <img src="/brand/wordmark-on-light.svg" alt="Wordmark on a light background" className="w-4/5" />
          </Panel>
          <Panel label="icon.svg">
            <img src="/brand/icon.svg" alt="Icon on a light background" className="w-1/2" />
          </Panel>
        </div>
      </Section>

      <Section title={t.sizes} note={t.sizesNote}>
        <div className="flex flex-wrap items-end gap-6 rounded-card border border-line bg-surface p-4">
          {[64, 48, 32].map((s) => (
            <div key={s} className="flex flex-col items-center gap-2">
              <img src="/brand/icon.svg" alt={`Icon at ${s}px`} style={{ width: s }} />
              <span className="text-sm text-muted tabular">{s}px</span>
            </div>
          ))}
          {[24, 16].map((s) => (
            <div key={s} className="flex flex-col items-center gap-2">
              <img src="/brand/icon-small.svg" alt={`Small icon at ${s}px`} style={{ width: s }} />
              <span className="text-sm text-muted tabular">{s}px</span>
            </div>
          ))}
        </div>
      </Section>

      <Section title={t.appIcon}>
        <div className="flex flex-wrap items-end gap-6">
          <div className="flex flex-col items-center gap-2">
            <img src="/brand/icon-on-black.svg" alt="App icon" className="w-32 rounded-[22%]" />
            <span className="text-sm text-muted">icon-on-black.svg</span>
          </div>
          <div className="flex flex-col items-center gap-2">
            <img src="/brand/icon-small-on-black.svg" alt="Favicon" className="w-8 rounded" />
            <span className="text-sm text-muted">icon-small-on-black.svg</span>
          </div>
        </div>
      </Section>

      <Section title={t.differences}>
        <ul className="flex list-disc flex-col gap-3 pl-5">
          <li>{t.noteYou}</li>
          <li>{t.noteFont}</li>
          <li>{t.noteColour}</li>
        </ul>
      </Section>
    </main>
  );
}
