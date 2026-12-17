import { connection } from "next/server";
import { json } from "@/lib/http";

/** Which optional features are switched on. Photo reading needs both the Claude key and a passcode. */
export async function GET() {
  await connection();
  return json({ photo: Boolean(process.env.ANTHROPIC_API_KEY && process.env.SCAN_PASSCODE) });
}
