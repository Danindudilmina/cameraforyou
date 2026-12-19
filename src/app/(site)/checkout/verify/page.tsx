import { redirect } from "next/navigation";

/** The online ID step was removed (19 Dec 2026): ID is checked at pickup. Old links go to Review. */
export default async function VerifyPage({ searchParams }: PageProps<"/checkout/verify">) {
  const { b } = await searchParams;
  redirect(typeof b === "string" ? `/checkout/review?b=${encodeURIComponent(b)}` : "/checkout");
}
