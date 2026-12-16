import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { buildLabelSheet, buildTestPage } from "@/lib/labels/pdf";
import { labelItems, labelMode } from "@/lib/labels/server";

/** QR labels as a PDF at exact size: ?units=<id,id>&size=standard|small&kind=sheet|test */
export async function GET(request: Request) {
  const me = await requireStaff(["owner", "staff"]);
  const q = new URL(request.url).searchParams;
  const ids = (q.get("units") ?? "").split(",").filter((x) => z.uuid().safeParse(x).success).slice(0, 500);
  const size = q.get("size") === "small" ? "small" : "standard";
  const items = await labelItems(ids, me.role === "partner" ? me.locationId : null);
  if (!items.length) return new Response("No labels to print.", { status: 404 });
  const { site, final } = labelMode();
  const test = q.get("kind") === "test";
  const pdf = test ? await buildTestPage(site, items[0]) : await buildLabelSheet(site, items, size, !final);
  const name = test ? "cfy-label-test.pdf" : `cfy-labels-${final ? "" : "TEST-"}${size}.pdf`;
  return new Response(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${name}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
