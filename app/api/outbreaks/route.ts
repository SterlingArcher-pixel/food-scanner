import { cacheLife } from "next/cache";
import { connection } from "next/server";
import { reason } from "@/lib/fetching";
import { json } from "@/lib/http";
import { CDC_PAGE, cdcNotices, type Notice } from "@/lib/outbreaks";

/** CDC's list of notices, read at most once a day. A failure or an unreadable list throws, so neither is cached. */
async function cachedNotices(): Promise<{ at: string; notices: Notice[] }> {
  "use cache: remote";
  cacheLife({ stale: 300, revalidate: 86400, expire: 172800 });
  const notices = await cdcNotices();
  return { at: new Date().toISOString(), notices };
}

export async function GET() {
  // Run at request time. Without this the build would call CDC and bake the answer into a static file.
  await connection();
  try {
    const { at, notices } = await cachedNotices();
    return json({ checkedAt: at, status: "ok", notices, pageUrl: CDC_PAGE });
  } catch (e) {
    console.error(`[outbreaks] CDC failed: ${reason(e)}`);
    return json({ checkedAt: new Date().toISOString(), status: "error", notices: [], pageUrl: CDC_PAGE });
  }
}
