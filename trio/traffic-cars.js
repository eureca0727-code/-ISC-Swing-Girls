// Each crop is a painted front or rear three-quarter view for its assigned lane.
// The anchor is the ground point between the axles, measured from the crop origin.
const TrafficCars = {
  atlas: null,
  models: {
    cab:           { crop: [20, 90, 476, 361],    anchor: [258, 260], size: 0.375, axleSlope: -0.68 },
    'panel-van':   { crop: [531, 96, 472, 348],   anchor: [244, 251], size: 0.397, axleSlope: -0.66 },
    'club-coupe':  { crop: [15, 609, 484, 345],   anchor: [248, 256], size: 0.351, axleSlope: -0.69 },
    woody:         { crop: [522, 591, 486, 364],  anchor: [250, 272], size: 0.397, axleSlope: -0.58 },
    streamliner:   { crop: [1029, 612, 500, 330], anchor: [253, 239], size: 0.398, axleSlope: -0.59 },
  },

  preload() {
    this.atlas = loadImage('assets/traffic/new-york-motorcars.webp');
  },

  draw(ctx, model, pose) {
    const { crop, anchor, size, axleSlope } = this.models[model];
    const [x, y, width, height] = crop;
    const k = size * pose.scale;
    const across = k * Math.max(0.91, Math.min(1.07, Math.abs(Math.cos(pose.heading)) / 0.74));
    const up = k * 0.86;
    // Match the painted wheel contact line to the street tangent while keeping door pillars upright.
    const skew = across * pose.slope - up * axleSlope;
    ctx.save();
    ctx.transform(across, skew, 0, up, pose.x, pose.y);
    ctx.drawImage(this.atlas.canvas, x, y, width, height, -anchor[0], -anchor[1], width, height);
    ctx.restore();
  },
};
