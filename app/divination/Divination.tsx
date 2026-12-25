import { Bagua } from "./Bagua";
import { FortuneSticks } from "./FortuneSticks";
import { IChing } from "./IChing";
import { MoonBlocks } from "./MoonBlocks";
import { Tarot } from "./Tarot";
import { Zodiac } from "./Zodiac";

/** Six ways to ask. Everything is drawn in the browser; nothing is kept. */
export const Divination = () => (
  <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
    <Tarot />
    <IChing />
    <Bagua />
    <FortuneSticks />
    <MoonBlocks />
    <Zodiac />
  </div>
);
