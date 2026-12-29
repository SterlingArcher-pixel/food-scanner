import { connection } from "next/server";
import { photoStatus } from "@/lib/claude-guard";
import { json } from "@/lib/http";
import { PASSCODE_ON } from "@/lib/limits";

/** Which optional features are switched on. Photo reading needs the Claude key and, while PASSCODE_ON is true, a passcode of 12 characters or more. */
export async function GET() {
  await connection();
  return json(photoStatus(process.env.ANTHROPIC_API_KEY, process.env.SCAN_PASSCODE, PASSCODE_ON));
}
