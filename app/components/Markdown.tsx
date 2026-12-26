import type { Root, RootContent } from "mdast";
import type { Element } from "hast";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { VideoView } from "@/app/photos/VideoView";
import { isFilm, stillOf } from "@/lib/blog";
import { optimizedSrc, optimizedSrcSet } from "@/lib/image-url";
import { prose } from "@/mdx-components";

// Text typed by the admin (blog posts, the bio) as a page. It is only ever
// read as text: HTML in it is ignored and addresses like javascript: are
// dropped, so nothing in a post can run as code.

/** Enter makes a new line, as people expect who don't know markdown (where
 *  a single one means nothing). */
function lineBreaks() {
  return (tree: Root) => walk(tree);
}

function walk(node: { children: RootContent[] }) {
  node.children = node.children.flatMap((child): RootContent[] => {
    if (child.type === "text") {
      return child.value
        .split(/\r?\n/)
        .flatMap((value, i): RootContent[] => (i ? [{ type: "break" }, { type: "text", value }] : [{ type: "text", value }]));
    }
    if ("children" in child) walk(child as { children: RootContent[] });
    return [child];
  });
}

/** "…/a.jpg#1600x1067": the editor notes a picture's size, so the page
 *  doesn't jump when it arrives. A film's seconds come after it. */
function pictureSize(src: string): { url: string; width?: number; height?: number; seconds?: number } {
  const m = /^(.*)#([1-9]\d{0,4})x([1-9]\d{0,4})(?:x(\d{1,5}))?$/.exec(src);
  return m ? { url: m[1], width: Number(m[2]), height: Number(m[3]), seconds: Number(m[4]) || undefined } : { url: src };
}

/** As wide as the text, but never so high that it doesn't fit the screen. */
function Film({ url, width = 16, height = 9, seconds, words }: { url: string; width?: number; height?: number; seconds?: number; words: string }) {
  const still = stillOf(url);
  return (
    <span
      className="theme-keep relative mx-auto block overflow-hidden rounded-lg bg-black shadow-soft"
      style={{ aspectRatio: `${width} / ${height}`, width: `min(100%, ${((75 * width) / height).toFixed(1)}svh)` }}
    >
      <VideoView src={url} cover={still ? optimizedSrc(still, 1080) : undefined} label={words || "video"} seconds={seconds} />
    </span>
  );
}

const onlyPictures = (node: Element | undefined) =>
  !!node?.children.some((c) => c.type === "element" && c.tagName === "img") &&
  node.children.every(
    (c) =>
      (c.type === "element" && (c.tagName === "img" || c.tagName === "br")) ||
      (c.type === "text" && !c.value.trim())
  );

const P = prose.p;

const components: Components = {
  ...(prose as Components),
  // A picture on its own line isn't a paragraph of text.
  p: ({ node, children }) =>
    onlyPictures(node) ? <div className="my-8 flex flex-col gap-4">{children}</div> : <P>{children}</P>,
  img: ({ src, alt, title }) => {
    if (typeof src !== "string" || !src) return null;
    const { url, width, height, seconds } = pictureSize(src);
    const words = title || alt;
    return (
      <span className="block">
        {isFilm(url) ? (
          <Film url={url} width={width} height={height} seconds={seconds} words={words ?? ""} />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={optimizedSrc(url, 1080)}
            srcSet={optimizedSrcSet(url)}
            sizes="(min-width: 720px) 680px, 100vw"
            alt={alt ?? ""}
            width={width}
            height={height}
            loading="lazy"
            className="block mx-auto max-w-full h-auto rounded-lg border border-pink-100 shadow-soft"
          />
        )}
        {words ? (
          <span className="block text-center text-xs text-lavender-600 font-semibold mt-2">{words}</span>
        ) : null}
      </span>
    );
  },
  table: ({ children }) => (
    <div className="overflow-x-auto mb-5">
      <table className="font-serif text-ink/90 text-[15px] leading-relaxed border-collapse">{children}</table>
    </div>
  ),
  th: ({ children }) => (
    <th className="text-left font-semibold text-pink-800 border-b-2 border-pink-200 px-3 py-1.5">{children}</th>
  ),
  td: ({ children }) => <td className="border-b border-pink-100 px-3 py-1.5 align-top">{children}</td>,
};

export function Markdown({ children }: { children: string }) {
  return (
    <ReactMarkdown remarkPlugins={[remarkGfm, lineBreaks]} components={components}>
      {children}
    </ReactMarkdown>
  );
}
