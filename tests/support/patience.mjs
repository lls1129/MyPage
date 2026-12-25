// How long to wait before calling something broken. On a computer that is
// busy with other things everything takes longer, and that isn't the site's
// fault: the limits stretch with the load instead of failing for no reason.

import os from "node:os";

const cores = os.availableParallelism();

/** 1 on a quiet computer, up to 6 on a very busy one. */
export const patience = () => Math.min(6, Math.max(1, (2 * os.loadavg()[0]) / cores));

/** How many suites to run side by side: half of the cores that are free. */
export const suitesAtATime = () => Math.max(2, Math.floor((cores - os.loadavg()[0]) / 2));

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Try until it works out. Gives the last answer when time runs out. */
export async function eventually(test, ms = 15000) {
  const began = Date.now();
  for (;;) {
    const v = await test();
    if (v || Date.now() - began > ms * patience()) return v;
    await sleep(80);
  }
}

/** Without the pictures that another part of the tests replaces meanwhile:
 *  the one on the bio page, and covers of albums. */
export const ours = (problems) => problems.filter((p) => !/\/photos\/(bio|rendered\/album)\//.test(p));
