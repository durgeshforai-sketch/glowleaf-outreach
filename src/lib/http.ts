import { NextResponse } from "next/server";
import { AppError } from "./engine";

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "no-store", "Access-Control-Allow-Origin": "*" } });
}

/** Wrap a route so any failure comes back as a JSON error instead of crashing. */
export function safe<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    try {
      return await fn(...args);
    } catch (e) {
      if (e instanceof AppError) return json({ ok: false, error: e.message }, e.status);
      console.error(e);
      return json({ ok: false, error: "Something went wrong on our side. The request was not completed.", detail: (e as Error).message }, 500);
    }
  };
}

export function options() {
  return new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
    },
  });
}

/** Read JSON body, or form fields, tolerating bad input. */
export async function readBody(req: Request): Promise<Record<string, unknown>> {
  const ct = req.headers.get("content-type") || "";
  try {
    if (ct.includes("application/json")) return (await req.json()) ?? {};
    if (ct.includes("form")) {
      const f = await req.formData();
      return Object.fromEntries([...f.entries()].map(([k, v]) => [k, typeof v === "string" ? v : ""]));
    }
    const t = await req.text();
    if (!t.trim()) return {};
    try {
      return JSON.parse(t);
    } catch {
      return { message: t };
    }
  } catch {
    throw new AppError(400, "The request body could not be read. Send JSON like {\"invite_id\": \"INV-001\", \"message\": \"Yes!\"}.");
  }
}
