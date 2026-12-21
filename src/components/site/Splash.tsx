import { getMessages } from "@/i18n";

/** Splash screen, premium and calm (owner, 22 Dec 2026). Shown once per visit; timing in globals.css.
 * One slow motion on black: the CFY icon opens out of a small round aperture and settles, the wordmark
 * rises in, the short tagline follows, then everything fades into the page. Tap to skip. No JavaScript. */
export function Splash() {
  const t = getMessages();
  return (
    <div className="cfy-splash" aria-hidden>
      {/* eslint-disable-next-line @next/next/no-img-element -- tiny local SVG that must paint first */}
      <img className="cfy-splash-icon" src="/brand/icon-on-black.svg" alt="" width={112} height={112} />
      {/* eslint-disable-next-line @next/next/no-img-element -- see above */}
      <img className="cfy-splash-word" src="/brand/wordmark-on-dark.svg" alt="" width={188} height={24} />
      <p className="cfy-splash-tag">{t.brand.taglineShort}</p>
    </div>
  );
}
