// A stand-in for Supabase and Resend, used only by the browser tests so they
// never touch the real database or send real email.
//
// - POST /rest/v1/<table>  saves a row (like Supabase)   -> 201 [{ id }]
// - PATCH /rest/v1/<table> marks a row as emailed         -> 204
// - POST /emails           "sends" an email (like Resend) -> 200 { id }
// - GET /records           everything received, for tests to check
// A request mentioning "Service Down" is refused, to test the failure screen.
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";

const port = Number(process.env.PORT ?? 3199);
const records = [];

createServer((request, response) => {
  let body = "";
  request.on("data", (chunk) => (body += chunk));
  request.on("end", () => {
    const reply = (status, data) => {
      response.writeHead(status, { "Content-Type": "application/json" });
      response.end(data === undefined ? undefined : JSON.stringify(data));
    };
    const { method, url = "" } = request;
    if (method === "GET" && url === "/health") return reply(200, { ok: true });
    if (method === "GET" && url === "/records") return reply(200, records);
    if (body.includes("Service Down")) return reply(503, { message: "unavailable" });

    if (method === "POST" && url.startsWith("/rest/v1/")) {
      const table = url.slice("/rest/v1/".length).split("?")[0];
      const id = randomUUID();
      records.push({ kind: "row", table, id, apikey: request.headers.apikey, row: JSON.parse(body) });
      return reply(201, [{ id }]);
    }
    if (method === "PATCH" && url.startsWith("/rest/v1/")) {
      const id = url.split("id=eq.")[1];
      const saved = records.find((record) => record.id === id);
      if (saved) saved.alertSent = true;
      return reply(204);
    }
    if (method === "POST" && url === "/emails") {
      records.push({ kind: "email", email: JSON.parse(body) });
      return reply(200, { id: randomUUID() });
    }
    return reply(404, { message: "not found" });
  });
}).listen(port);
