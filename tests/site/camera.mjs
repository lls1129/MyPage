// The camera (/camera). There is none here, so the browser gets a pretended
// one that shows a painting, or a photo of it is used.

import fs from "node:fs";
import path from "node:path";
import { byText, contrast } from "../support/browser.mjs";
import { eventually, sleep } from "../support/patience.mjs";
import { OUTPUT } from "../support/site.mjs";
import { picture } from "../support/pictures.mjs";

const PEARL = path.join(import.meta.dirname, "../support/files/pearl.jpg");
const PHONE = { phone: true, width: 390, height: 780 };
const SCREEN = "document.querySelector('canvas.camera-screen')";
const RESULT = "document.querySelector('img.camera-screen')";
const stage = (s) => `document.querySelector('[data-camera]')?.dataset.camera==='${s}'`;
const choice = (id) => `document.querySelector('[data-choice="${id}"]')`;
const tabOf = (id) => `document.querySelector('#camera-tab-${id}')`;
const label = (text) => `document.querySelector('[data-camera] button[aria-label="${text}"]')`;
const FILE = "[data-camera] input[type=file]";
/** The new page has come to rest. */
const arrived = (p) => p.until(`${stage("closed")}&&scrollY===0&&!document.querySelector('main').getAnimations().length`);
const alert = "document.querySelector('[data-camera] [role=alert]')?.textContent??''";

/** What the browser hands over instead of a camera. */
const pretendCamera = async (p, { faces = true, two = true } = {}) =>
  p.evaluate(`(async()=>{
    const img=new Image();img.src='data:image/jpeg;base64,${fs.readFileSync(PEARL).toString("base64")}';await img.decode();
    const c=Object.assign(document.createElement('canvas'),{width:480,height:568}),g=c.getContext('2d');
    window.__cam={asked:[],open:[]};
    const paint=()=>{${faces ? "g.drawImage(img,0,0,480,568)" : "g.fillStyle='#6fa8dc';g.fillRect(0,0,480,568);g.fillStyle='#5c7a3a';g.fillRect(0,380,480,188)"};g.fillStyle='rgb('+(performance.now()%200|0)+',0,0)';g.fillRect(476,564,4,4)};
    paint();setInterval(paint,40);
    navigator.mediaDevices.getUserMedia=async(w)=>{__cam.asked.push(w.video.facingMode.ideal);if(__cam.fail)throw new DOMException('no',__cam.fail);const s=c.captureStream(25);const t=s.getVideoTracks()[0];const back=w.video.facingMode.ideal==='environment';t.getSettings=()=>({facingMode:back?'environment':'user'});__cam.open.push(t);return s};
    navigator.mediaDevices.enumerateDevices=async()=>${two ? "[{kind:'videoinput'},{kind:'videoinput'}]" : "[{kind:'videoinput'}]"};
  })()`);

/** How the screen looks in one part of it (0–1), as an average color. */
const color = (p, x, y, w, h, el = SCREEN) =>
  p.evaluate(`(()=>{const s=${el},c=Object.assign(document.createElement('canvas'),{width:1,height:1}),g=c.getContext('2d'),W=s.naturalWidth||s.width,H=s.naturalHeight||s.height;g.imageSmoothingQuality='high';
    const m=Object.assign(document.createElement('canvas'),{width:64,height:64}),n=m.getContext('2d',{willReadFrequently:true});n.drawImage(s,W*${x},H*${y},W*${w},H*${h},0,0,64,64);const d=n.getImageData(0,0,64,64).data;let r=[0,0,0];for(let i=0;i<d.length;i+=4)for(let k=0;k<3;k++)r[k]+=d[i+k]/4096;return r.map(Math.round)})()`);
const sum = (c) => c[0] + c[1] + c[2];
const wait = async (p, look, right) => {
  let last;
  await eventually(async () => right((last = await look())), 15000);
  return [right(last), last];
};

export default async function (ctx) {
  await ctx.together(selfie, photo, admin);
}

async function selfie({ site, check, tab, shot }) {
  const p = await tab(PHONE);
  await p.goto(site);
  await p.click("document.querySelector('[data-testid=camera-strip]')");
  check("the home page leads to the camera", (await p.until("location.pathname==='/camera'")) && (await arrived(p)));
  check("nothing is fetched for faces before it's needed", !p.requests.some((r) => r.url.includes("/face/")));
  await shot(p, "closed");

  const before = p.requests.length;
  await pretendCamera(p);
  await p.evaluate("(__cam.fail='NotAllowedError',0)");
  await p.click(byText("open the camera"));
  check("when the camera isn't allowed, it says what to do", await p.until(`(${alert}).includes('settings')&&${stage("closed")}`), await p.evaluate(alert));
  await p.evaluate("(__cam.fail='NotFoundError',0)");
  await p.click(byText("open the camera"));
  check("without a camera it offers a photo", await p.until(`(${alert}).includes('no camera')`), await p.evaluate(alert));
  await p.evaluate("(__cam.fail=null,0)");
  await p.click(byText("open the camera"));
  check("the camera opens", await p.until(`${stage("live")}&&${SCREEN}.width>300&&!!${choice("kitten")}`));
  check("it looks at whoever holds the phone first", (await p.evaluate("__cam.asked.at(-1)")) === "user");
  // The face is on the left of the painting. In a mirror it's on the right.
  const mirrored = await wait(p, async () => [await color(p, 0.1, 0.3, 0.3, 0.25), await color(p, 0.6, 0.3, 0.3, 0.25)], ([l, r]) => sum(r) > 40);
  check("like in a mirror", mirrored[0], mirrored[1]);
  check("phone: nothing sticks out", await p.evaluate("document.documentElement.scrollWidth<=innerWidth"), await p.evaluate("[document.documentElement.scrollWidth,innerWidth]"));
  check("phone: the shutter is on the screen without scrolling", await p.evaluate(`${label("take a picture")}.getBoundingClientRect().bottom<innerHeight`), await p.evaluate(`${label("take a picture")}.getBoundingClientRect().bottom`));

  check("phone: and so are all the choices", await p.evaluate(`document.querySelector('[data-choice=kitten]').getBoundingClientRect().bottom<innerHeight&&(t=>t.at(-1).getBoundingClientRect().right<innerWidth&&t[0].getBoundingClientRect().top===t.at(-1).getBoundingClientRect().top)([...document.querySelectorAll('[role=tab]')])`), await p.evaluate("[document.querySelector('[data-choice=kitten]').getBoundingClientRect().bottom,innerHeight]"));

  // Ears: pink and light above the forehead, where it's dark otherwise.
  const above = () => p.evaluate(`(()=>{const s=${SCREEN},g=s.getContext('2d'),d=g.getImageData(0,0,s.width,s.height*.35|0).data;let n=0;for(let i=0;i<d.length;i+=4)if(d[i]>225&&d[i+1]>125&&d[i+1]<200&&d[i+2]>150&&d[i+2]<215)n++;return n/(d.length/4)*1000})()`);
  const bare = await above();
  await p.click(choice("kitten"));
  const ears = await wait(p, above, (n) => n > bare + 2);
  check("a kitten's ears are on the head", ears[0], [bare, ears[1]]);
  check("whoever can't see it hears what's on", await p.evaluate(`${SCREEN}.ariaLabel.includes('kitten')`));
  await shot(p, "kitten");
  const home = new URL(site).origin;
  const sent = p.requests.slice(before).filter((r) => !r.url.startsWith("data:") && !r.url.startsWith("blob:"));
  check("the finder comes from the site itself, and nothing is sent anywhere", sent.some((r) => r.url === `${home}/face/1/face.task`) && sent.every((r) => r.url.startsWith(home) && !r.body), sent.filter((r) => !r.url.startsWith(home) || r.body).map((r) => r.url));

  await p.click(tabOf("look"));
  const samples = await wait(p, () => p.evaluate("[...document.querySelectorAll('[data-choice] canvas')].map(c=>{const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let r=0,b=0;for(let i=0;i<d.length;i+=4){r+=d[i];b+=d[i+2]}return Math.round(r/d.length*40)+'/'+Math.round(b/d.length*40)})"), (all) => all.length >= 16 && new Set(all).size >= 14);
  check("each theme shows itself on the picture", samples[0], samples[1]);
  const plain = await color(p, 0, 0, 1, 1);
  await p.click(choice("golden"));
  const warm = await wait(p, () => color(p, 0, 0, 1, 1), (c) => c[0] - c[2] > plain[0] - plain[2] + 12);
  check("golden hour makes it warmer", warm[0], [plain, warm[1]]);

  // Something else behind.
  await p.click(tabOf("behind"));
  await p.click(choice("clouds"));
  const light = await wait(p, () => color(p, 0.02, 0.02, 0.2, 0.2), (c) => sum(c) > 450);
  check("clouds behind the person", light[0], light[1]);
  const coat = await color(p, 0.45, 0.75, 0.2, 0.2);
  check("who is still there", coat[0] - coat[2] > 50, coat);
  await shot(p, "behind");

  // The picture.
  await p.click(label("take a picture"));
  check("the picture is there", await p.until(`${stage("taken")}&&${RESULT}?.naturalWidth===480&&${RESULT}.naturalHeight===568`), await p.evaluate(`[${RESULT}?.naturalWidth,${RESULT}?.naturalHeight]`));
  check("with everything that was on the screen", sum(await color(p, 0.02, 0.02, 0.2, 0.2, RESULT)) > 450 && (await p.evaluate(`!!${byText("save it")}`)));
  check("a visitor isn't offered the site's own photos", !(await p.evaluate(`!!${byText("to my photos")}`)));
  // The phone's own sheet for sharing gets the file.
  await p.evaluate("(navigator.canShare=()=>true,navigator.share=async(x)=>{window.__shared=x.files.map(f=>[f.name,f.type,f.size])},0)");
  await p.click(byText("save it"));
  check("on a phone it goes to the sheet for sharing", await p.until("window.__shared?.[0]?.[1]==='image/jpeg'&&__shared[0][2]>10000&&/^my-world-\\d{4}-\\d\\d-\\d\\d-\\d{6}\\.jpg$/.test(__shared[0][0])"), await p.evaluate("window.__shared"));
  await shot(p, "taken");
  await p.click(byText("another one"));
  check("and the next one can come", await p.until(stage("live")));

  // The timer.
  await p.click(label("timer: off"));
  await p.click(label("take a picture"));
  check("the timer counts down", await p.until("document.querySelector('[aria-live=assertive]')?.textContent==='2'"));
  await p.click(label("stop the timer"));
  await sleep(1300);
  check("and can be stopped", await p.evaluate(`${stage("live")}&&!document.querySelector('[aria-live=assertive]')`));

  // Away and back.
  await p.click(label("look the other way"));
  check("the other camera", await p.until("__cam.asked.at(-1)==='environment'&&__cam.open.slice(0,-1).every(t=>t.readyState==='ended')&&__cam.open.at(-1).readyState==='live'"));
  const straight = await wait(p, async () => sum(await color(p, 0.3, 0.3, 0.25, 0.25)), (n) => n > 60);
  check("which isn't a mirror", straight[0], straight[1]);
  const seen = (hidden) => p.evaluate(`(Object.defineProperty(document,'hidden',{configurable:true,value:${hidden}}),document.dispatchEvent(new Event('visibilitychange')),0)`);
  await seen(true);
  check("the camera is off while nobody looks", await p.until("__cam.open.every(t=>t.readyState==='ended')"));
  await seen(false);
  check("and on again afterwards", await p.until(`__cam.open.at(-1).readyState==='live'&&${stage("live")}`));
  await p.click(label("close the camera"));
  check("closed is closed", await p.until(`${stage("closed")}&&__cam.open.every(t=>t.readyState==='ended')`));
  await p.click(byText("open the camera"));
  await p.until(stage("live"));
  await p.evaluate("(history.back(),0)");
  check("going to another page closes it, too", await p.until("location.pathname==='/'&&__cam.open.every(t=>t.readyState==='ended')"));

  // A second visit, with the same finder.
  await p.click("document.querySelector('[data-testid=camera-strip]')");
  await arrived(p);
  await p.click(byText("open the camera"));
  await p.until(stage("live"));
  await p.click(choice("kitten"));
  check("it works on a second visit as well", (await wait(p, above, (n) => n > bare + 2))[0]);
  check("selfie: no errors", !p.problems.filter((x) => !/XNNPACK|^console: INFO/.test(x)).length, p.problems.slice(0, 5));
}

async function photo({ site, check, tab, shot }) {
  const p = await tab({ width: 1280, height: 800 });
  const files = path.join(OUTPUT, "camera-files");
  await p.downloadTo(files);
  await p.goto(`${site}/photos`);
  await p.click(byText("camera"));
  check("the photos lead to it as well", await p.until(`location.pathname==='/camera'&&${stage("closed")}`));
  const input = FILE;
  fs.mkdirSync(files, { recursive: true });
  fs.writeFileSync(path.join(files, "words.jpg"), "not a picture");
  await p.attach(input, [path.join(files, "words.jpg")]);
  check("a broken file is said to be one", await p.until(`(${alert}).includes('couldn’t be opened')`), await p.evaluate(alert));
  await p.attach(input, [PEARL]);
  check("a photo can be used", await p.until(`${stage("photo")}&&${SCREEN}.width>300&&!!${choice("kitten")}`));
  check("laptop: picture and choices fit side by side", await p.evaluate(`document.documentElement.scrollWidth<=innerWidth&&${SCREEN}.getBoundingClientRect().right<document.querySelector('#camera-choices').getBoundingClientRect().left`));
  const natural = await p.evaluate(`[${SCREEN}.width,${SCREEN}.height]`);

  await p.click(tabOf("touch"));
  const before = await color(p, 0.3, 0.42, 0.25, 0.2);
  await p.click(choice("rosy"));
  const rosy = await wait(p, () => color(p, 0.3, 0.42, 0.25, 0.2), (c) => c[0] - c[1] > before[0] - before[1] + 1);
  check("a touch-up adds a little color to the face", rosy[0], [before, rosy[1]]);
  check("but doesn't change how light the skin is", Math.abs(sum(rosy[1]) - sum(before)) < sum(before) * 0.12, [before, rosy[1]]);

  await p.click(tabOf("frame"));
  await p.click(choice("postcard"));
  await p.fill("document.querySelector('#camera-choices input:not([type=range])')", "Delft");
  check("a postcard is larger than the photo", await p.until(`${SCREEN}.width>${natural[0]}&&${SCREEN}.height>${natural[1]}`));
  await shot(p, "postcard");
  await p.click(byText("done"));
  check("it's finished as large as the photo is", await p.until(`${stage("taken")}&&${RESULT}?.naturalWidth>${natural[0]}`));
  await p.click(byText("save it"));
  const saved = await eventually(() => fs.readdirSync(files).find((f) => /^my-world-.*\.jpg$/.test(f)));
  const bytes = saved ? fs.readFileSync(path.join(files, saved)) : Buffer.alloc(0);
  check("on a laptop it's downloaded", bytes.length > 20000 && bytes[0] === 0xff && bytes[1] === 0xd8, [saved, bytes.length]);
  await p.click(byText("change something"));
  check("and can be changed once more", await p.until(`${stage("photo")}&&${choice("postcard")}.ariaPressed==='true'`));
  await p.evaluate("(document.documentElement.dataset.theme='midnight',0)");
  const readable = await Promise.all([choice("ribbon"), tabOf("wear"), byText("take everything off"), byText("another photo")].map((el) => contrast(p, `(${el}.querySelector('span:last-child:not([aria-hidden])')??${el})`)));
  check("it can be read in the midnight style, too", readable.every((c) => c > 4.5), readable);
  await shot(p, "midnight");
  await p.evaluate("(delete document.documentElement.dataset.theme,0)");
  await p.click(byText("take everything off"));
  check("or be as it was", await p.until(`${SCREEN}.width===${natural[0]}&&!${byText("take everything off")}`));

  // Without a face, and without a connection.
  const plain = path.join(files, "plain.jpg");
  fs.writeFileSync(plain, picture({ width: 600, height: 400 }));
  await p.attach(input, [plain]);
  await p.until(`${SCREEN}.width===600`);
  await p.click(tabOf("wear"));
  await p.click(choice("crown"));
  check("when there's no face, it says that it looks for one", await p.until("document.querySelector('[data-camera] [role=status]')?.textContent.includes('looking for a face')"));
  await p.block("*/face/1/person.tflite");
  await p.click(tabOf("behind"));
  await p.click(choice("blur"));
  check("what can't be fetched is said, and the rest goes on", await p.until(`(${alert}).includes('couldn’t be fetched')&&${stage("photo")}`), await p.evaluate(alert));
  const others = p.problems.filter((x) => !/XNNPACK|console: INFO|person\.tflite|Failed to fetch|words\.jpg/.test(x));
  check("photo: no other errors", !others.length, others.slice(0, 5));
}

async function admin({ site, check, tab }) {
  const p = await tab({ as: "admin", width: 1280, height: 800 });
  await p.goto(`${site}/camera`);
  await p.attach(FILE, [PEARL]);
  await p.until(stage("photo"));
  await p.click(byText("done"));
  await p.until(stage("taken"));
  await p.click(byText("to my photos"));
  check("admin: the picture is chosen in the upload form", await p.until("location.pathname==='/admin/photos/upload'&&/^my-world-.*\\.jpg$/.test(document.querySelector('#file')?.files[0]?.name??'')"), await p.evaluate("[location.pathname,document.querySelector('#file')?.files.length]"));
  check("admin: once, and not again next time", await p.goto(`${site}/admin/photos/upload`).then(() => p.evaluate("document.querySelector('#file').files.length===0")));
}
