import type { Metadata } from "next";
import { DesignSystem } from "./DesignSystem";

export const metadata: Metadata = {
  title: "Design system",
  robots: { index: false, follow: false },
};

/** Internal page: every building block in the Camera For You brand. Not linked from the public site. */
export default function DesignPage() {
  return <DesignSystem />;
}
