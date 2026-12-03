import { promises as fs } from "node:fs";

const path = new URL("../apps/web/src/app/design.css", import.meta.url);
const marker = "/* READABLE_TYPE_SCALE_V1 */";
let css = await fs.readFile(path, "utf8");

if (!css.includes(marker)) {
  const scale = (size) => {
    if (size === 0 || size > 60) return size;
    const steps = [
      [6, 10],
      [7, 11],
      [8, 11.5],
      [9, 12],
      [10, 12.5],
      [11, 13],
      [12, 14],
      [13, 15],
      [14, 16],
      [15, 17],
      [16, 18],
      [17, 20],
      [18, 21],
      [19, 22],
      [20, 23],
      [22, 25],
      [24, 27],
      [26, 29],
      [28, 31],
      [31, 34],
      [35, 38],
      [42, 46],
      [47, 51],
      [53, 57],
      [60, 64],
    ];
    return steps.find(([maximum]) => size <= maximum)?.[1] ?? size;
  };

  css = css.replace(
    /font-size:\s*(\d+(?:\.\d+)?)px/g,
    (_match, rawSize) => `font-size: ${scale(Number(rawSize))}px`,
  );
  css += `\n\n${marker}\n`;
  await fs.writeFile(path, css);
}

console.log("Typography scale upgraded.");
