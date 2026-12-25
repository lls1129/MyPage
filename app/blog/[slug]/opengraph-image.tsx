import { ImageResponse } from "next/og";
import { PREVIEW_SIZE, PreviewCard } from "../../components/PreviewCard";
import { formatDate } from "@/content/blog/posts";
import { getPost } from "@/lib/supabase/posts";

// Link preview picture of a post without pictures: its title on a card.
export const alt = "a post on my world";
export const size = PREVIEW_SIZE;
export const contentType = "image/png";
export const dynamic = "force-dynamic";

export default async function PostImage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const post = await getPost(slug); // never a draft: everybody can open this address
  if (!post) return new Response("not found", { status: 404 });
  const title = post.title || "untitled";
  return new ImageResponse(
    (
      <PreviewCard>
        <div style={{ fontSize: 28, color: "#534AB7", letterSpacing: 6, textTransform: "uppercase" }}>my world · blog</div>
        <div
          style={{
            display: "block",
            lineClamp: 3,
            maxWidth: 960, // (with `width`, a title of one line ends up on the left)
            marginTop: 30,
            textAlign: "center",
            fontSize: title.length > 60 ? 60 : title.length > 30 ? 76 : 96,
            lineHeight: 1.15,
            letterSpacing: -1,
          }}
        >
          {title}
        </div>
        <div style={{ fontSize: 30, marginTop: 34, color: "#993556" }}>
          {[post.date && formatDate(post.date), `${post.readMinutes} min read`].filter(Boolean).join(" · ")}
        </div>
      </PreviewCard>
    ),
    size
  );
}
