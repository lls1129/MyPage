// From the camera to the upload form, without a detour through the storage:
// both are pages of one visit.

let waiting: File[] = [];

export const leave = (file: File) => (waiting = [file]);
/** Gives them once. */
export const pickUp = () => waiting.splice(0);
