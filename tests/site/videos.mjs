// Videos: cut and converted in the browser, stored, played, copied, deleted.
// The practice clip (tests/support/files/clip.mp4) is five seconds long and
// says it was filmed at 12.3456, 65.4321 on May 4, 2026.

import path from "node:path";
import { byText } from "../support/browser.mjs";
import { eventually } from "../support/patience.mjs";

const CLIP = path.resolve(import.meta.dirname, "../support/files/clip.mp4");
const LENGTH = "document.querySelector('[data-testid=clip-length]')?.textContent";
const SEND = "[...document.querySelectorAll('button[type=submit]')].find(b=>/upload →/.test(b.textContent))";
const slide = (name, value) =>
  `(()=>{const e=document.querySelector('[aria-label="${name}"]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,'${value}');e.dispatchEvent(new Event('input',{bubbles:true}));return e.value})()`;

export default async function ({ site, tab, check, db, backend, shot }) {
  const videos = async () => (await db.query("select * from photos where video_url is not null order by created_at")).rows;
  const fileOf = (url) => backend.files.get(url?.split("/object/public/")[1]);

  const p = await tab({ as: "admin", height: 1100 });
  await p.goto(`${site}/admin/photos/upload`);
  await p.attach("#file", [CLIP]);
  check("a video opens in the form", await p.until(`${LENGTH}==='0:00 to 0:05 of 0:05'`, 20000), await p.evaluate(LENGTH));
  check("with a strip of pictures from it", await p.until("document.querySelectorAll('[data-testid=clip] canvas').length===9", 20000));
  await p.evaluate(slide("where the video begins", 1));
  await p.evaluate(slide("where the video ends", 4));
  check("its ends can be moved", await p.until(`${LENGTH}==='0:01 to 0:04 of 0:05'`), await p.evaluate(LENGTH));
  check("and don't pass each other", (await p.evaluate(slide("where the video ends", 0.2)), await p.until(`${LENGTH}==='0:01 to 0:02 of 0:05'`)), await p.evaluate(LENGTH));
  await p.evaluate(slide("where the video ends", 4));
  await shot(p, "form");
  await p.fill("document.querySelector('#caption')", "Colours, moving");
  await p.click(SEND);
  const row = await eventually(async () => (await videos())[0], 40000);
  check("it is stored as a photo that can be played", row?.caption === "Colours, moving" && /\/videos\/[0-9a-f-]+\.mp4$/.test(row.video_url) && Math.abs(row.video_seconds - 3) < 0.3, row);
  check("with the day from its file", row && new Date(row.taken_at).toISOString().startsWith("2026-05-0"), row?.taken_at);
  const film = fileOf(row?.video_url);
  const still = fileOf(row?.image_url);
  check("the film is an MP4", film?.type === "video/mp4" && film.body.subarray(4, 8).toString() === "ftyp", film?.type);
  check("that no longer says where it was filmed", film && !/12\.34|065\.4|ISO6709|2026-05/.test(film.body.toString("latin1")));
  check("the still is a picture of the same size", still?.body[0] === 0xff && row.width === 320 && row.height === 180, [row?.width, row?.height]);

  // what visitors get
  const v = await tab();
  await v.goto(`${site}/photos`);
  const tile = `document.querySelector('[data-photo-id="${row.id}"]')`;
  check("its tile says that it's a video, and how long", await v.until(`${tile}?.textContent.includes('0:03')`), await v.evaluate(`${tile}?.textContent`));
  await v.click(`${tile}.querySelector('button')`);
  await v.until("document.querySelector('[role=dialog] video')");
  check("the film isn't fetched before someone wants to see it", !v.requests.some((r) => r.url.includes("/videos/")));
  await v.click("document.querySelector('[aria-label=\"play the video\"]')");
  check("it plays", await v.until("document.querySelector('[role=dialog] video').currentTime>0.3", 15000), await v.evaluate("document.querySelector('[role=dialog] video').error?.message ?? 'no error'"));
  await v.key(" ");
  check("the space bar stops it", await v.until("document.querySelector('[role=dialog] video').paused"));
  check("and doesn't start the slideshow", await v.evaluate(`!!${byText("▶ slideshow", "[role=dialog] button")}`));
  check("“save” saves the film", /\/videos\/.*\.mp4\?download=colours-moving\.mp4$/.test(await v.evaluate(`${byText("save", "[role=dialog] a")}.href`)));
  await shot(v, "viewer");
  await v.key("ArrowRight");
  check("the arrow keys still go on", await v.until("!document.querySelector('[role=dialog] video')"));
  await v.key("ArrowLeft");
  await v.until("document.querySelector('[role=dialog] video')");
  await v.click(byText("▶ slideshow", "[role=dialog] button"));
  check("in a slideshow it plays without sound and then goes on", (await v.until("document.querySelector('[role=dialog] video')?.muted&&!document.querySelector('[role=dialog] video').paused")) && (await v.until("!document.querySelector('[role=dialog] video')", 15000)));
  check("no errors while watching", !v.problems.length, v.problems.slice(0, 3));

  // two versions share one film
  await p.goto(`${site}/photos`);
  check("a video isn't rotated or moved to the astrophotos", !(await p.evaluate(`!!${tile}.querySelector('[aria-label="rotate left"]')`)));
  await p.click(`${tile}.querySelector('[aria-label="make a copy to edit"]')`);
  const twin = await eventually(async () => (await videos()).find((r) => r.id !== row.id));
  check("a copy plays the same film", twin?.video_url === row.video_url && twin.video_seconds === row.video_seconds);
  const forever = async (id) => {
    await db.query("update photos set removed_at = now() where id = $1", [id]);
    await p.goto(`${site}/admin/deleted`);
    await p.until("!document.body.textContent.includes('updating pictures')", 20000);
    await p.click(`[...document.querySelector('[data-deleted-id="${id}"]').querySelectorAll('button')].find(b=>b.textContent.includes('forever'))`);
    return eventually(async () => !(await videos()).some((r) => r.id === id));
  };
  check("deleting one for good keeps the film for the other", (await forever(row.id)) && !!fileOf(row.video_url));
  check("deleting the last one takes the film along", (await forever(twin.id)) && (await eventually(() => !fileOf(row.video_url))));

  // files that aren't what they seem
  await p.goto(`${site}/admin/photos/upload`);
  await p.attach("#file", [path.resolve(import.meta.dirname, "videos.mjs")]);
  await p.evaluate("(()=>{const i=document.querySelector('#file');const d=new DataTransfer();d.items.add(new File(['not a film'],'fake.mp4',{type:'video/mp4'}));i.files=d.files;i.dispatchEvent(new Event('change',{bubbles:true}))})()");
  check("a file that only claims to be a video is refused in plain words", await p.until("[...document.querySelectorAll('[role=alert]')].some(e=>e.textContent.includes('can’t be read as a video'))"));
  check("no errors while uploading", !p.problems.length, p.problems.slice(0, 3));
}
