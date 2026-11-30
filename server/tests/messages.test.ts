import { describe, expect, it } from "vitest";
import { formatPendingLeads, pendingLeadsTable, type Lead } from "../src/modules/messages/pendingLeads.js";

const now = new Date("2026-11-30T06:00:00Z");
const lead = (over: Partial<Lead>): Lead => ({
  id: "a".repeat(24),
  name: "Sevak",
  phone: "+919000000000",
  status: "contacted",
  amount: 1100,
  frequency: "Monthly",
  monthly: 1100,
  assignee: { name: "Lalita", active: true },
  ...over,
});

const leads = [
  lead({ name: "Ramesh Kumar", likelihood: "likely" }),
  lead({ name: "Asha *Devi*", likelihood: "very_likely", amount: 500, monthly: 500, nextFollowUpAt: new Date("2026-11-25T04:30:00Z") }),
  lead({ name: "Gopal", amount: 6000, frequency: "Yearly", monthly: 500, nextFollowUpAt: new Date("2026-12-05T04:30:00Z"), followUpReason: "after his exams" }),
  lead({ name: "Mohan", amount: 0, monthly: 0, assignee: null }),
  lead({ name: "Old Friend", likelihood: "unlikely", assignee: { name: "Kiran", active: false } }),
];

describe("pending leads table", () => {
  const table = pendingLeadsTable(leads, now, "https://example.org/portal/");

  it("has the message's rows, in the same order", () => {
    expect(table.rows.map((r) => r[1])).toEqual(["Asha *Devi*", "Ramesh Kumar", "Gopal", "Old Friend", "Mohan"]);
    const gopal = table.rows.find((r) => r[1] === "Gopal")!;
    const col = (name: string) => table.columns.findIndex((c) => c.name === name);
    expect(gopal[col("Follow-up")]).toBe("Upcoming");
    expect(table.rows.find((r) => r[1] === "Ramesh Kumar")![col("Follow-up")]).toBe("Not scheduled");
    expect(table.rows.find((r) => r[1] === "Asha *Devi*")![col("Follow-up")]).toBe("Overdue");
    expect(gopal[col("Follow-up date")]).toBe("2026-12-05");
    expect(gopal[col("Reason")]).toBe("after his exams");
    expect(gopal[col("Open")]).toBe(`https://example.org/portal/#/pledges/${"a".repeat(24)}`);
    expect(table.rows.find((r) => r[1] === "Mohan")![col("Following up")]).toBe("Not assigned yet");
  });
});

describe("pending leads message", () => {
  const text = formatPendingLeads(leads, now, "https://example.org/portal/");

  it("opens with a summary", () => {
    expect(text).toContain("Mon, 30 Nov 2026");
    expect(text).toContain("• 5 pledges to close, up to ₹3,200 a month");
    expect(text).toContain("• 4 to contact now, 1 with a follow-up date ahead\n• 3 pledges with no follow-up scheduled");
    expect(text).toContain("• Very likely 1 · Likely 1 · Unlikely 1 · Not set 2");
    expect(text).toContain("• 1 pledge not assigned to anyone");
  });

  it("lists each person's leads, best prospects first, with dates still ahead", () => {
    expect(text).toContain(
      "*Lalita* – 3 to close\n_Contact now_\n1. Asha Devi · Very likely · ₹500/month · was due 25 Nov\n2. Ramesh Kumar · Likely · ₹1,100/month · no follow-up scheduled\n" +
        "_Follow-up date ahead_\n• Gopal · Not set · ₹6,000/year · 5 Dec (after his exams)",
    );
    expect(text).toContain("*Kiran (inactive)* – 1 to close\n_Contact now_\n1. Old Friend · Unlikely · ₹1,100/month · no follow-up scheduled");
    expect(text.indexOf("*Not assigned yet*")).toBeGreaterThan(text.indexOf("*Kiran"));
    expect(text).toContain("1. Mohan · Not set · amount not decided · no follow-up scheduled");
    expect(text.endsWith("Numbers and details: https://example.org/portal/")).toBe(true);
  });

  it("says so when nothing is left", () => {
    expect(formatPendingLeads([], now, "")).toContain("No pledges waiting to be closed");
  });
});
