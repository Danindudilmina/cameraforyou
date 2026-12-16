import { redirect } from "next/navigation";

// Phase 1 preview: the home page is built in Phase 2. Until then, open the logo check.
export default function Home() {
  redirect("/design/logo");
}
