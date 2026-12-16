import { redirect } from "next/navigation";

// Phase 1 preview: the home page is built in Phase 2. Until then, open the design system page.
export default function Home() {
  redirect("/design");
}
