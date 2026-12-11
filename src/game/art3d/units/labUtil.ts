/** Lab helpers shared by the squad and Vael lab views. */

/** Number of visible pixels on the outer border of a rendered frame (non-zero means the model is clipped). */
export function borderAlpha(im: HTMLCanvasElement): string {
  const t = document.createElement('canvas');
  t.width = im.width;
  t.height = im.height;
  const g = t.getContext('2d') as CanvasRenderingContext2D;
  g.drawImage(im, 0, 0);
  const px = g.getImageData(0, 0, im.width, im.height).data;
  const at = (x: number, y: number) => px[(y * im.width + x) * 4 + 3]! > 160;
  let top = 0;
  let bot = 0;
  let left = 0;
  let right = 0;
  for (let x = 0; x < im.width; x++) {
    if (at(x, 0)) top++;
    if (at(x, im.height - 1)) bot++;
  }
  for (let y = 0; y < im.height; y++) {
    if (at(0, y)) left++;
    if (at(im.width - 1, y)) right++;
  }
  return top + bot + left + right > 0 ? `T${top}B${bot}L${left}R${right}` : '';
}
