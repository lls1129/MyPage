// What there is for the virtual pet: food, clothes, things for its room, and
// what it finds on its walks.

export const KINDS = [
  { id: "cat", name: "cat" },
  { id: "bunny", name: "bunny" },
  { id: "pup", name: "puppy" },
  { id: "bear", name: "bear" },
  { id: "fox", name: "fox" },
] as const;
export type Kind = (typeof KINDS)[number]["id"];

export const FURS = [
  { id: "honey", name: "honey", fur: "#FAC775", edge: "#C98320", light: "#FFF1D6" },
  { id: "milk", name: "milk", fur: "#FFF8EE", edge: "#C9A78A", light: "#FFFFFF" },
  { id: "rose", name: "rose", fur: "#F7B3C8", edge: "#C75C80", light: "#FFE9F0" },
  { id: "cocoa", name: "cocoa", fur: "#B98562", edge: "#7C4E30", light: "#EFD9C3" },
  { id: "cloud", name: "cloud", fur: "#C5CCDC", edge: "#7E88A3", light: "#F2F5FB" },
  { id: "lilac", name: "lilac", fur: "#CDBCF4", edge: "#8570C4", light: "#F1EBFF" },
  { id: "mint", name: "mint", fur: "#B4E0CB", edge: "#5E9F82", light: "#EAF8F1" },
  { id: "night", name: "night", fur: "#5D5F8D", edge: "#36375C", light: "#A9ABD4" },
] as const;
export type Fur = (typeof FURS)[number]["id"];

export const MARKS = [
  { id: "plain", name: "plain" },
  { id: "patch", name: "with a patch" },
  { id: "star", name: "with a star" },
] as const;
export type Mark = (typeof MARKS)[number]["id"];

/** `fills`: how much it helps an empty tummy. The first two cost nothing. */
export const FOODS = [
  { id: "rice", name: "rice ball", fills: 22, price: 0 },
  { id: "carrot", name: "carrot", fills: 16, price: 0 },
  { id: "strawberry", name: "strawberry", fills: 14, price: 2 },
  { id: "fish", name: "little fish", fills: 30, price: 3 },
  { id: "pancake", name: "pancakes", fills: 34, price: 4 },
  { id: "tea", name: "milk tea", fills: 18, price: 4 },
  { id: "cake", name: "piece of cake", fills: 26, price: 5 },
] as const;
export type Food = (typeof FOODS)[number]["id"];

/** What it can wear, and what its room can have. In each slot is room for one. */
export const THINGS = [
  { id: "bow", slot: "head", name: "bow", price: 10 },
  { id: "sprout", slot: "head", name: "sprout", price: 12 },
  { id: "flowers", slot: "head", name: "flower crown", price: 25 },
  { id: "beret", slot: "head", name: "beret", price: 30 },
  { id: "stars", slot: "head", name: "star hat", price: 45 },
  { id: "crown", slot: "head", name: "crown", price: 80 },
  { id: "bell", slot: "neck", name: "little bell", price: 12 },
  { id: "scarf", slot: "neck", name: "warm scarf", price: 20 },
  { id: "tie", slot: "neck", name: "bow tie", price: 25 },
  { id: "glasses", slot: "face", name: "round glasses", price: 30 },
  { id: "dots", slot: "wall", name: "dotted wallpaper", price: 20 },
  { id: "stripes", slot: "wall", name: "striped wallpaper", price: 20 },
  { id: "hearts", slot: "wall", name: "heart wallpaper", price: 30 },
  { id: "dusk", slot: "wall", name: "evening sky wallpaper", price: 50 },
  { id: "daisy", slot: "rug", name: "daisy rug", price: 20 },
  { id: "heart", slot: "rug", name: "heart rug", price: 25 },
  { id: "moon", slot: "rug", name: "moon rug", price: 35 },
  { id: "plant", slot: "corner", name: "big plant", price: 18 },
  { id: "books", slot: "corner", name: "pile of books", price: 24 },
  { id: "tent", slot: "corner", name: "small tent", price: 60 },
  { id: "flags", slot: "hang", name: "little flags", price: 15 },
  { id: "lights", slot: "hang", name: "string of lights", price: 35 },
] as const;
export type Thing = (typeof THINGS)[number];
export type ThingId = Thing["id"];
export type Slot = Thing["slot"];
export const SLOTS: readonly { slot: Slot; name: string }[] = [
  { slot: "head", name: "on its head" },
  { slot: "neck", name: "around its neck" },
  { slot: "face", name: "on its nose" },
  { slot: "wall", name: "wallpaper" },
  { slot: "rug", name: "rug" },
  { slot: "corner", name: "in the corner" },
  { slot: "hang", name: "under the ceiling" },
];
export const thingOf = (id: string): Thing | undefined => THINGS.find((t) => t.id === id);

/** What it brings home from a walk while one is away. */
export const FINDS = [
  { id: "button", name: "a red button" },
  { id: "shell", name: "a shell" },
  { id: "feather", name: "a blue feather" },
  { id: "acorn", name: "an acorn" },
  { id: "marble", name: "a marble" },
  { id: "key", name: "a tiny key" },
  { id: "clover", name: "a four-leaf clover" },
  { id: "ribbon", name: "a piece of ribbon" },
  { id: "pebble", name: "a pebble shaped like a heart" },
  { id: "ticket", name: "an old ticket" },
  { id: "bottle", name: "a letter in a bottle" },
  { id: "star", name: "a fallen star" },
] as const;
export type Find = (typeof FINDS)[number]["id"];
