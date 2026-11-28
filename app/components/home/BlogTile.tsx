import Link from "next/link";
import { posts } from "@/content/blog/posts";

function shortDate(iso: string): string {
  return new Date(iso + "T00:00:00")
    .toLocaleDateString("en-US", { month: "short", day: "numeric" })
    .toLowerCase();
}

// Latest post from the blog manifest (newest date first), so new posts
// show up here automatically.
export function BlogTile() {
  const latest = [...posts].sort((a, b) => (a.date < b.date ? 1 : -1))[0];
  return (
    <Link
      href={latest ? `/blog/${latest.slug}` : "/blog"}
      className="lift rounded-lg bg-white border border-pink-100 shadow-soft p-5 flex flex-col gap-2 hover:border-pink-200"
    >
      <div className="label text-pink-600">latest post</div>
      <div className="font-serif text-pink-800 text-lg leading-snug">
        {latest ? latest.title : "nothing here yet ✿"}
      </div>
      {latest ? (
        <div className="text-xs text-lavender-600 font-medium mt-auto">
          {shortDate(latest.date)} · {latest.readMinutes} min read
        </div>
      ) : null}
    </Link>
  );
}
