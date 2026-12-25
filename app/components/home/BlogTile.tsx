import Link from "next/link";
import { listPosts } from "@/lib/supabase/posts";

function shortDate(iso: string): string {
  return new Date(iso + "T00:00:00")
    .toLocaleDateString("en-US", { month: "short", day: "numeric" })
    .toLowerCase();
}

// The latest post.
export async function BlogTile() {
  const latest = (await listPosts())?.[0];
  return (
    <Link
      href={latest ? `/blog/${latest.slug}` : "/blog"}
      className="lift rounded-lg bg-white border border-pink-100 shadow-soft p-5 flex flex-col gap-1.5 hover:border-pink-200"
    >
      <div className="flex items-baseline justify-between gap-3">
        <span className="label text-pink-600">latest post</span>
        {latest ? (
          <span className="text-xs text-lavender-600 font-medium">
            {shortDate(latest.date)} · {latest.readMinutes} min
          </span>
        ) : null}
      </div>
      <div className="font-serif text-pink-800 text-lg leading-snug">{latest ? latest.title : "nothing here yet ✿"}</div>
      {latest?.excerpt ? <p className="line-clamp-2 text-[13px] leading-relaxed text-ink/70">{latest.excerpt}</p> : null}
    </Link>
  );
}
