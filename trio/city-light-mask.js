// Lighting materials registered to the approved 1536 × 1024 stage illustration.
// Classify the source pixels once; street lamps, pavement and the road are outside
// the facade stencils. Keep the original artwork available for individual lit panes.
const CityLightMask = (() => {
  const width = 1536;
  const height = 1024;
  const facades = [
    // Skyline down to the row of shops along the left bank and center block.
    [[0,0],[1536,0],[1536,375],[1460,398],[1416,404],[1358,407],
     [1308,406],[1260,414],[1250,425],[1210,429],[1144,431],[1080,440],
     [1020,442],[977,449],[938,496],[912,562],[897,592],[847,617],
     [784,651],[763,670],[720,672],[686,666],[635,640],[588,620],
     [536,591],[477,560],[412,522],[347,484],[285,453],[211,418],
     [169,396],[130,414],[112,428],[76,448],[0,478]],
    // Lower-left block, including its roof lights, ribbon windows and shop doors.
    [[0,428],[101,396],[111,437],[167,478],[173,538],[262,570],
     [280,597],[354,618],[393,643],[400,668],[399,846],[357,868],
     [305,888],[256,901],[202,918],[147,932],[95,955],[28,958],[0,969]],
    // Inside the elevated footbridge only; the external staircase remains legible.
    [[997,453],[1460,504],[1460,535],[995,485]]
  ];
  // Lower facade silhouettes meet the sidewalk at a different elevation on
  // each block; these narrow terraces cover the final row of shop panes.
  facades.push(
    [[140,378],[539,562],[539,600],[409,537],[262,460],[140,408]],
    [[543,569],[718,641],[758,641],[873,580],[871,611],[783,661],
     [754,671],[711,674],[538,603]]
  );

  // Backlit facade panels and mint-colored storefront signs. Coral canvas awnings
  // remain readable as objects; they are not windows or light sources.
  const panels = [
    // Three distant panes use mint ink rather than the warm glazing color.
    [[464,238],[483,238],[483,253],[464,253]],
    [[888,280],[897,278],[897,300],[888,301]],
    [[118,195],[219,206],[216,277],[119,282]],
    [[131,295],[166,294],[166,410],[132,415]],
    [[196,300],[226,309],[225,392],[194,383]],
    [[715,426],[762,417],[761,542],[715,551]],
    [[766,518],[804,506],[804,593],[767,607]],
    [[878,396],[910,385],[910,487],[877,498]],
    [[910,413],[938,402],[938,469],[911,482]],
    [[1117,246],[1142,245],[1141,308],[1117,307]],
    [[1178,205],[1211,197],[1211,290],[1177,289]],
    [[1208,141],[1253,140],[1252,240],[1208,245]],
    [[1209,253],[1265,253],[1265,299],[1209,301]],
    [[1433,295],[1471,290],[1469,374],[1433,380]],
    [[482,475],[538,493],[539,528],[481,506]],
    [[165,832],[215,817],[217,851],[165,871]],
    [[211,806],[318,780],[319,824],[216,850]],
    [[313,787],[361,773],[363,813],[313,829]],
    [[360,763],[397,743],[395,806],[361,822]]
  ];
  // Warm street-lamp heads inside projected facade bounds.
  const lampHeads = [[871,547,915,568],[1438,436,1475,461],[1473,493,1511,517],
                     [153,947,171,991],[391,858,405,899]];
  // Each small box encloses reflection strokes, clear of the inked canal banks.
  const reflections = [
    [114,443,156,476],[168,474,214,510],[237,509,281,552],
    [294,539,346,585],[365,580,410,613],[423,606,473,637],
    [484,632,533,662],[1030,729,1092,768],[1092,761,1155,812],
    [1171,794,1236,824],[1266,822,1339,873],[1364,855,1436,898],
    [1457,884,1526,930]
  ];

  function paintPolygons(ctx, shapes, color) {
    ctx.fillStyle = color;
    for (const [start, ...rest] of shapes) {
      ctx.beginPath();
      ctx.moveTo(...start);
      for (const point of rest) ctx.lineTo(...point);
      ctx.closePath();
      ctx.fill();
    }
  }

  function createFacadeStencil(ctx) {
    paintPolygons(ctx, facades, '#f00');
    paintPolygons(ctx, panels, '#0f0');
    for (const [left, top, right, bottom] of lampHeads) {
      ctx.clearRect(left, top, right - left, bottom - top);
    }
    return ctx.getImageData(0, 0, width, height).data;
  }

  // Remove the warm paint component from glazed facades, preserving the
  // black mullions and blue walls. The stencil's green channel marks panels
  // which had a color of their own; the tower retains a cool, visible shaft.
  function darkenFacades(pixels, stencil) {
    for (let i = 0; i < pixels.length; i += 4) {
      if (!stencil[i + 3]) continue;
      const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2];
      const panel = stencil[i + 1] > 128;
      const x = (i / 4) % width;
      const tower = x >= 990 && x < 1029 && i < 118 * width * 4;
      const warmth = r - b * 0.8;
      if (panel && Math.max(r, g, b) < 48) continue;
      if (!panel && (warmth < 12 || (!tower && g < r * 0.67) || g < b * 0.86)) continue;

      const alpha = stencil[i + 3] / 255 * (panel ? 1 : Math.min(1, (warmth - 12) / 24));
      const value = Math.max(r, g, b) / 255;
      let dark;
      if (tower) dark = [10 + 7 * value, 30 + 21 * value, 44 + 22 * value];
      else if (panel) dark = [5 + 4 * value, 13 + 9 * value, 19 + 12 * value];
      else dark = [3 + 2 * value, 8 + 4 * value, 13 + 7 * value];

      pixels[i] += (dark[0] - r) * alpha;
      pixels[i + 1] += (dark[1] - g) * alpha;
      pixels[i + 2] += (dark[2] - b) * alpha;
    }
  }

  function isolateReflections(original, box) {
    const { left, top, w, h } = box;
    const mask = new Uint8Array(w * h);
    const pigment = new Uint8Array(w * h);
    // Leave five unmarked pixels around the search area, enough to include
    // a three-pixel anti-aliasing rim without touching the buffer edges.
    const margin = 5;
    for (let y = margin; y < h - margin; y++) {
      for (let x = margin; x < w - margin; x++) {
        const i = ((top + y) * width + left + x) * 4;
        const r = original[i], g = original[i + 1], b = original[i + 2];
        if (r >= 40 && r >= g * 0.76 && r >= b * 0.86) pigment[y * w + x] = 1;
      }
    }
    // Railings clip the corners of some boxes. Keep connected strokes that
    // extend beyond a box; the highlights in the water are isolated.
    for (let seed = 0; seed < pigment.length; seed++) {
      if (!pigment[seed]) continue;
      const component = [seed];
      pigment[seed] = 0;
      let touchesEdge = false;
      for (let n = 0; n < component.length; n++) {
        const p = component[n], x = p % w, y = Math.floor(p / w);
        if (x === margin || y === margin || x === w - margin - 1 || y === h - margin - 1) {
          touchesEdge = true;
        }
        for (const neighbor of [p - 1, p + 1, p - w, p + w]) {
          if (!pigment[neighbor]) continue;
          pigment[neighbor] = 0;
          component.push(neighbor);
        }
      }
      if (touchesEdge) continue;
      for (const p of component) {
        for (let dy = -3; dy <= 3; dy++) mask.fill(1, p + dy * w - 3, p + dy * w + 4);
      }
    }
    return mask;
  }

  function isWater(original, i) {
    const r = original[i], g = original[i + 1], b = original[i + 2];
    return r < g * 0.4 && g > 19 && g < 75 && b > g * 1.1;
  }

  // Interpolate across each reflection using clean water on the same row.
  // Sampling the untouched image keeps successive repairs independent.
  function removeReflections(pixels) {
    const original = new Uint8ClampedArray(pixels);
    const waterColor = [3, 43, 61];
    for (const [x0, y0, x1, y1] of reflections) {
      const box = { left: x0 - 7, top: y0 - 7, w: x1 - x0 + 15, h: y1 - y0 + 15 };
      const mask = isolateReflections(original, box);
      for (let y = 1; y < box.h - 1; y++) {
        const row = y * box.w;
        const imageRow = ((box.top + y) * width + box.left) * 4;
        for (let x = 1; x < box.w - 1; x++) {
          if (!mask[row + x]) continue;
          const left = x - 1;
          while (mask[row + x]) x++;
          const right = x;
          let a = imageRow + left * 4;
          let b = imageRow + right * 4;
          if (!isWater(original, a)) a = b;
          if (!isWater(original, b)) b = a;
          const useSamples = isWater(original, a);
          for (let k = left + 1; k < right; k++) {
            const t = (k - left) / (right - left);
            const i = imageRow + k * 4;
            for (let c = 0; c < 3; c++) {
              pixels[i + c] = useSamples ? original[a + c] * (1 - t) + original[b + c] * t : waterColor[c];
            }
          }
        }
      }
    }
  }

  function createUnlitCanvas(source) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const stencil = createFacadeStencil(ctx);
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(source, 0, 0, width, height);
    const frame = ctx.getImageData(0, 0, width, height);
    removeReflections(frame.data);
    darkenFacades(frame.data, stencil);
    ctx.putImageData(frame, 0, 0);
    return canvas;
  }
  return { createUnlitCanvas };
})();
