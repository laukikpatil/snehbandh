import { beforeEach, describe, expect, it, vi } from "vitest";

// Making a payment link: the row is saved, the link made at Razorpay, then the
// row updated. These tests cover what happens when one of those steps fails.

const razorpay = vi.hoisted(() => ({
  createRazorpayLink: vi.fn(),
  cancelRazorpayLink: vi.fn(),
}));
vi.mock("./razorpay", () => razorpay);

type Call = { table: string; op: "insert" | "update"; values: Record<string, unknown> };
const db = vi.hoisted(() => ({ calls: [] as Call[], failCreatedUpdate: false }));

vi.mock("@/lib/supabase/server", () => ({
  createStaffClient: async () => ({
    from: (table: string) => ({
      insert: (values: Record<string, unknown>) => {
        db.calls.push({ table, op: "insert", values });
        return { select: () => ({ single: async () => ({ data: { id: "11111111-1111-4111-8111-111111111111" }, error: null }) }) };
      },
      update: (values: Record<string, unknown>) => {
        db.calls.push({ table, op: "update", values });
        const error = db.failCreatedUpdate && values.status === "created" ? { code: "XX000" } : null;
        return { eq: async () => ({ error }) };
      },
    }),
  }),
}));

const { createPaymentLink, stillShown, unfinishedAfterMs } = await import("./paymentLinks");

const booking = { id: "22222222-2222-4222-8222-222222222222", guest_name: "Asha Kulkarni", guest_phone: "9876543210" };

beforeEach(() => {
  db.calls = [];
  db.failCreatedUpdate = false;
  razorpay.createRazorpayLink.mockReset();
  razorpay.cancelRazorpayLink.mockReset().mockResolvedValue(true);
});

describe("making a payment link", () => {
  it("saves the Razorpay link when everything works", async () => {
    razorpay.createRazorpayLink.mockResolvedValue({ ok: true, razorpayId: "plink_A", shortUrl: "https://rzp.io/i/a" });
    expect(await createPaymentLink(booking, 12500, "December stay", "Snehabandh: December stay")).toBe("saved");
    expect(db.calls.at(-1)?.values).toEqual({ status: "created", razorpay_id: "plink_A", short_url: "https://rzp.io/i/a" });
    expect(razorpay.cancelRazorpayLink).not.toHaveBeenCalled();
  });

  it("marks the link as not made when Razorpay refuses", async () => {
    razorpay.createRazorpayLink.mockResolvedValue({ ok: false });
    expect(await createPaymentLink(booking, 12500, null, "Snehabandh: your stay")).toBe("razorpayRefused");
    expect(db.calls.at(-1)?.values).toEqual({ status: "failed" });
  });

  it("cancels the link at Razorpay when it cannot be saved here, so nobody can pay an unseen link", async () => {
    razorpay.createRazorpayLink.mockResolvedValue({ ok: true, razorpayId: "plink_B", shortUrl: "https://rzp.io/i/b" });
    db.failCreatedUpdate = true;
    expect(await createPaymentLink(booking, 12500, null, "Snehabandh: your stay")).toBe("failed");
    expect(razorpay.cancelRazorpayLink).toHaveBeenCalledWith("plink_B");
    expect(db.calls.at(-1)?.values).toEqual({ status: "failed" });
  });
});

describe("which links a booking shows", () => {
  const now = new Date("2026-12-16T10:00:00Z");
  const ago = (ms: number) => new Date(now.getTime() - ms).toISOString();

  it("hides links that were not made, and links never finished after ten minutes", () => {
    expect(stillShown({ status: "failed", created_at: ago(1000) }, now)).toBe(false);
    expect(stillShown({ status: "creating", created_at: ago(1000) }, now)).toBe(true);
    expect(stillShown({ status: "creating", created_at: ago(unfinishedAfterMs) }, now)).toBe(false);
    expect(stillShown({ status: "created", created_at: ago(30 * unfinishedAfterMs) }, now)).toBe(true);
    expect(stillShown({ status: "needs_attention", created_at: ago(30 * unfinishedAfterMs) }, now)).toBe(true);
  });
});
