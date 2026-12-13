import type { APIRequestContext } from "@playwright/test";

export type Received =
  | { kind: "row"; table: string; id: string; apikey: string; row: Record<string, unknown>; alertSent?: boolean }
  | { kind: "email"; email: { to: string[]; subject: string; text: string } };

/** Everything the stand-in database and email service have received so far. */
export async function received(request: APIRequestContext): Promise<Received[]> {
  const response = await request.get("http://localhost:3199/records");
  return (await response.json()) as Received[];
}
