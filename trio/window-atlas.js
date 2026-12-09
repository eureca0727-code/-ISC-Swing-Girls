// Roof positions use the same 1536 × 1024 coordinates as the illustration.
// Adjacent piano keys share a roof, each with its own set of lights.
const CITY_BUILDINGS = Object.freeze([
  { name: '북서쪽 석조 빌딩', roof: [81, 287], scale: 0.38, keys: 'QW' },
  { name: '서쪽 극장가', roof: [250, 358], scale: 0.45, keys: 'AS' },
  { name: '세로 간판 옆 상가', roof: [306, 358], scale: 0.46, keys: 'ERD' },
  { name: '타임스퀘어 광고 타워', roof: [1254, 263], scale: 0.37, keys: 'OPL' },
  { name: '모퉁이 음반 상가', roof: [535, 370], scale: 0.61, keys: 'TFGV' },
  { name: '음반 간판 앞 옥상', roof: [746, 378], scale: 0.64, keys: 'YHJBN' },
  { name: '극장 위 옥상', roof: [1006, 363], scale: 0.59, keys: 'UIKM' },
  { name: '앞쪽 곡선 건물', roof: [165, 745], scale: 0.85, keys: 'ZXC' },
]);

const BUILDING_BY_KEY = {};
const WINDOW_ATLAS = {};
for (const [index, building] of CITY_BUILDINGS.entries()) {
  const codes = Array.from(building.keys, letter => 'Key' + letter);
  for (const code of codes) {
    BUILDING_BY_KEY[code] = index;
    WINDOW_ATLAS[code] = [];
  }

  // Keep all panes of a window or sign together when distributing the fixtures.
  const fixtures = CITY_LIGHT_FIXTURES.filter(fixture => fixture.building === index);
  fixtures.forEach((fixture, i) => {
    WINDOW_ATLAS[codes[i % codes.length]].push(...fixture.panes);
  });
}
