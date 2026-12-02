// The illustration uses one stable 1500 x 1000 coordinate system.
// Characters can be placed at foregroundAnchors and converted to CSS pixels
// with sceneToClient without depending on the browser's aspect ratio.
const CityStage = {
  width: 1500,
  height: 1000,
  assetPath: 'assets/city/city-stage.png',
  artwork: null,
  foregroundAnchors: Object.freeze({
    left: Object.freeze({ x: 1090, y: 950 }),
    center: Object.freeze({ x: 1210, y: 950 }),
    right: Object.freeze({ x: 1330, y: 950 }),
  }),

  preload() {
    this.artwork = loadImage(this.assetPath);
  },

  draw() {
    background('#101c2d');
    if (this.artwork && this.artwork.width > 0) {
      image(this.artwork, 0, 0, this.width, this.height);
    }
  },

  sceneToClient(x, y, canvasElement) {
    const rect = canvasElement.getBoundingClientRect();
    return {
      x: rect.left + (x / this.width) * rect.width,
      y: rect.top + (y / this.height) * rect.height,
    };
  },

  clientToScene(clientX, clientY, canvasElement) {
    const rect = canvasElement.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * this.width,
      y: ((clientY - rect.top) / rect.height) * this.height,
    };
  },
};
