// Videos: cut and converted in the browser, stored, played, copied, deleted.
// The practice clip (tests/support/files/clip.mp4) is five seconds long and
// says it was filmed at 12.3456, 65.4321 on May 4, 2026.

import fs from "node:fs";
import path from "node:path";
import { byText } from "../support/browser.mjs";
import { eventually } from "../support/patience.mjs";
import { OUTPUT } from "../support/site.mjs";

const CLIP = path.resolve(import.meta.dirname, "../support/files/clip.mp4");
const LENGTH = "document.querySelector('[data-testid=clip-length]')?.textContent";
const SEND = "[...document.querySelectorAll('button[type=submit]')].find(b=>/upload →/.test(b.textContent))";
const slide = (name, value) =>
  `(()=>{const e=document.querySelector('[aria-label="${name}"]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,'${value}');e.dispatchEvent(new Event('input',{bubbles:true}));return e.value})()`;

export default async function ({ site, tab, check, db, backend, shot }) {
  // (“Kites” belongs to post-extras.mjs, which may run at the same time.)
  const videos = async () => (await db.query("select * from photos where video_url is not null and caption is distinct from 'Kites' order by created_at")).rows;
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
  check("with its sound, in the format that plays everywhere", film?.body.includes("mp4a") && !film.body.includes("Opus"));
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

  // Stopped while the video still loads: play() then fails, a little late.
  await v.click(byText("pause", "[role=dialog] button"));
  await v.key("ArrowLeft");
  await v.until("document.querySelector('[role=dialog] video')");
  await v.evaluate("HTMLMediaElement.prototype.play=function(){return new Promise((_,no)=>{this.pause=()=>no(new DOMException('stopped','AbortError'))})}");
  await v.click(byText("▶ slideshow", "[role=dialog] button"));
  await v.click(byText("pause", "[role=dialog] button"));
  const stopped = Date.now();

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

  check("a slideshow that was stopped doesn't jump on", (await new Promise((ok) => setTimeout(ok, Math.max(0, stopped + 4600 - Date.now()))), await v.evaluate("!!document.querySelector('[role=dialog] video')")));

  // A browser that can't make this sound, and a connection that breaks off.
  const again = async (file, prepare = "0") => {
    await p.goto(`${site}/admin/photos/upload`);
    await p.evaluate(prepare);
    await p.attach("#file", [file]);
    await p.until(`${LENGTH}?.includes('of 0:05')`, 20000);
    await p.click(SEND);
  };
  const alert = "[...document.querySelectorAll('form p,[role=alert]')].map(e=>e.textContent).join(' ')";
  await again(CLIP, "(()=>{const o=AudioEncoder.isConfigSupported;AudioEncoder.isConfigSupported=async c=>/^mp4a/.test(c.codec)?{supported:false,config:c}:o.call(AudioEncoder,c);return 0})()");
  const plain = await eventually(async () => (await videos())[0], 40000);
  check("where the sound can't be made, it's taken over as it is", fileOf(plain?.video_url)?.body.includes("mp4a") && !fileOf(plain.video_url).body.includes("Opus"));
  const strange = path.join(OUTPUT, "strange-sound.mp4");
  const bytes = fs.readFileSync(CLIP);
  for (const box of ["mp4a", "esds"]) bytes.write("zzzz", bytes.indexOf(box), "latin1");
  fs.writeFileSync(strange, bytes);
  await again(strange);
  check("a video never loses its sound without a word", await p.until(`${alert}.includes('can’t read the sound')`, 20000), await p.evaluate(alert));
  p.problems.length = 0;
  for (const [bucket, what] of [["videos", "film"], ["photos", "still"]]) {
    await p.block(`*/upload/sign/${bucket}/*`);
    const before = p.requests.length;
    await again(CLIP);
    check(`when the ${what} doesn't arrive, that is said`, await p.until(`/${bucket === "videos" ? "connection broke off" : "clip.mp4: "}/.test(${alert})`, 40000), await p.evaluate(alert));
    // (Only its own files: other parts of the tests upload things meanwhile.)
    const sent = p.requests.slice(before).map((r) => r.url.match(/\/upload\/sign\/([^?]+)/)?.[1]).filter(Boolean);
    check("and nothing stays behind", sent.length > 0 && (await eventually(() => !sent.some((k) => backend.files.has(k)))) && (await videos()).length === 1, sent);
    await p.block();
  }
  await p.goto(`${site}/admin/photos/upload`);
  await p.attach("#file", [strange, CLIP]);
  await p.until("document.querySelectorAll('[data-testid=clip] canvas').length===18", 20000);
  await p.click(SEND);
  check("one that fails doesn't stop the others", !!(await eventually(async () => (await videos()).length === 2, 40000)));
  check("and is named next to those that arrived", await p.until("document.querySelector('[role=alert]')?.textContent.includes('strange-sound.mp4: this browser can’t read the sound')"), await p.evaluate("document.querySelector('[role=alert]')?.textContent"));
  await shot(p, "one-failed");
  p.problems.length = 0; // (the browser reports what was cut off on purpose)

  // files that aren't what they seem
  await p.goto(`${site}/admin/photos/upload`);
  await p.attach("#file", [path.resolve(import.meta.dirname, "videos.mjs")]);
  await p.evaluate("(()=>{const i=document.querySelector('#file');const d=new DataTransfer();d.items.add(new File(['not a film'],'fake.mp4',{type:'video/mp4'}));i.files=d.files;i.dispatchEvent(new Event('change',{bubbles:true}))})()");
  check("a file that only claims to be a video is refused in plain words", await p.until("[...document.querySelectorAll('[role=alert]')].some(e=>e.textContent.includes('can’t be read as a video'))"));
  check("no errors while uploading", !p.problems.length, p.problems.slice(0, 3));
}
