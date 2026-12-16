import { redirect } from "next/navigation";

// Phase 1 preview: the home page is built in Phase 2. Until then, open the design system page.
// A redirect has nothing to show instantly, so skip instant-navigation validation here.
export const instant = false;

export default function Home() {
  redirect("/design");
}
