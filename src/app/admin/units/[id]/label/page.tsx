import { redirect } from "next/navigation";
import { connection } from "next/server";
import { z } from "zod";

export const instant = false;

/** Old label page (it put the admin address in the QR). Labels are now printed from QR labels. */
export default async function OldLabelPage({ params }: PageProps<"/admin/units/[id]/label">) {
  await connection();
  const { id } = await params;
  redirect(z.uuid().safeParse(id).success ? `/admin/labels?unit=${id}` : "/admin/labels");
}
