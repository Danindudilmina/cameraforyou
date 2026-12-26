import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const state = { mine: [] as { code: string; k: string }[], rows: [] as { id: string; code: string; status: string; access_token_hash: string }[], fail: false };
const moved: { p_booking: string; p_to: string }[] = [];
vi.mock("./mine", () => ({ readMine: async () => state.mine }));
vi.mock("./token", () => ({ tokenMatches: (k: string | null, hash: string) => k === hash }));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    // Like the database: only the rows asked for, by code and status.
    from: () => {
      let rows = state.rows;
      const q = {
        select: () => q,
        in: (col: "code", list: string[]) => ((rows = rows.filter((r) => list.includes(r[col]))), q),
        eq: (col: "status", v: string) => ((rows = rows.filter((r) => r[col] === v)), q),
        then: (done: (r: unknown) => unknown) => Promise.resolve({ data: rows, error: null }).then(done),
      };
      return q;
    },
    rpc: async (_: string, args: { p_booking: string; p_to: string }) => (moved.push(args), { error: state.fail ? { message: "no" } : null }),
  }),
}));
const { releaseOwnHolds } = await import("./own-hold");

describe("Cancel this booking, before it is sent", () => {
  beforeEach(() => {
    moved.length = 0;
    state.fail = false;
    state.mine = [{ code: "A", k: "ka" }, { code: "B", k: "kb" }, { code: "C", k: "wrong" }];
    state.rows = [
      { id: "held", code: "A", status: "held", access_token_hash: "ka" },
      { id: "sent", code: "B", status: "confirmed", access_token_hash: "kb" },
      { id: "copied", code: "C", status: "held", access_token_hash: "kc" },
      { id: "other", code: "D", status: "held", access_token_hash: "kd" },
    ];
  });
  it("frees this device's held booking and nothing else", async () => {
    expect(await releaseOwnHolds()).toBe(true);
    expect(moved.map((m) => [m.p_booking, m.p_to])).toEqual([["held", "expired"]]);
  });
  it("is fine when nothing is held", async () => {
    state.mine = [];
    expect(await releaseOwnHolds()).toBe(true);
    expect(moved).toEqual([]);
  });
  it("says so when the gear could not be freed", async () => {
    state.fail = true;
    expect(await releaseOwnHolds()).toBe(false);
  });
});
