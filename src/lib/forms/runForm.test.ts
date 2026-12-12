import { describe, expect, it, vi } from "vitest";
import { initialFormState } from "./formState";
import { readForm, runForm } from "./runForm";

function formData(entries: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(entries)) data.set(key, value);
  return data;
}

describe("readForm", () => {
  it("reads the named fields and treats missing ones as blank", () => {
    expect(readForm(formData({ name: "Asha", extra: "x" }), ["name", "phone"])).toEqual({
      name: "Asha",
      phone: "",
    });
  });
});

describe("runForm", () => {
  it("passes the visitor's values on and keeps them for the next screen", async () => {
    const submit = vi.fn().mockResolvedValue({ status: "invalid", errors: { phone: "required" } });
    const state = await runForm(initialFormState, formData({ name: "Asha" }), ["name", "phone"], submit);
    expect(submit).toHaveBeenCalledWith({ name: "Asha", phone: "" });
    expect(state).toEqual({
      status: "invalid",
      errors: { phone: "required" },
      values: { name: "Asha", phone: "" },
      attempt: 1,
    });
  });

  it("counts each attempt so the form can refresh", async () => {
    const submit = vi.fn().mockResolvedValue({ status: "failed" });
    const first = await runForm(initialFormState, formData({}), [], submit);
    const second = await runForm(first, formData({}), [], submit);
    expect(second).toMatchObject({ status: "failed", attempt: 2, errors: {} });
  });

  it("passes on the WhatsApp text for the confirmation screen", async () => {
    const submit = vi.fn().mockResolvedValue({ status: "sent", whatsappText: "Hello" });
    expect(await runForm(initialFormState, formData({}), [], submit)).toMatchObject({
      status: "sent",
      whatsappText: "Hello",
    });
  });

  it("quietly ignores spam that fills in the hidden field", async () => {
    const submit = vi.fn();
    const state = await runForm(
      initialFormState,
      formData({ name: "Bot", website: "http://spam.example" }),
      ["name"],
      submit,
    );
    expect(state.status).toBe("sent");
    expect(submit).not.toHaveBeenCalled();
  });
});
