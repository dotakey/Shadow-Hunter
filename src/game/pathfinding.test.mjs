import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildDoorMap,
  castRay,
  findNearestWalkable,
  findPath,
  hasLineOfSight,
  isCellOpaque,
  isCellSolid,
} from "./pathfinding.ts";

/**
 * @param {string[]} rows
 * @param {import('./types.ts').DoorEntity[]} [doors]
 * @returns {import('./pathfinding.ts').NavGrid}
 */
function grid(rows, doors = []) {
  const tiles = /** @type {import('./types.ts').TileType[][]} */ (
    rows.map((row) => row.split("").map(Number))
  );
  const width = tiles[0]?.length ?? 0;
  assert.ok(
    tiles.every((row) => row.length === width),
    "test map must be rectangular",
  );
  return {
    width,
    height: tiles.length,
    tiles,
    doorMap: buildDoorMap(width, doors),
  };
}

describe("grid navigation and visibility", () => {
  it("raycasts to the maximum range in unobstructed cells", () => {
    const map = grid(["00000", "00000", "00000"]);
    const end = castRay(map, 1.5, 1.5, 0, 2);
    assert.ok(Math.abs(end.x - 3.5) < 1e-8);
    assert.ok(Math.abs(end.y - 1.5) < 1e-8);
  });

  it("stops at opaque walls and reports line of sight accordingly", () => {
    const map = grid(["00000", "00100", "00000"]);
    const hit = castRay(map, 0.5, 1.5, 0, 4);
    assert.ok(Math.abs(hit.x - 2) < 1e-8);
    assert.equal(hasLineOfSight(map, 0.5, 1.5, 3.5, 1.5), false);
    assert.equal(hasLineOfSight(map, 0.5, 0.5, 3.5, 0.5), true);
  });

  it("treats closed doors as solid and opaque, then opens them consistently", () => {
    const door = /** @type {import('./types.ts').DoorEntity} */ ({
      x: 2,
      y: 1,
      group: "a",
      orientation: "v",
      open: false,
      openProgress: 0,
    });
    const map = grid(["00000", "00400", "00000"], [door]);
    assert.equal(isCellSolid(map, 2, 1), true);
    assert.equal(isCellOpaque(map, 2, 1), true);
    assert.equal(hasLineOfSight(map, 0.5, 1.5, 3.5, 1.5), false);
    door.open = true;
    door.openProgress = 0.7;
    assert.equal(isCellSolid(map, 2, 1), false);
    assert.equal(isCellOpaque(map, 2, 1), false);
    assert.equal(hasLineOfSight(map, 0.5, 1.5, 3.5, 1.5), true);
  });

  it("relocates a wall tap to a nearby walkable cell and returns null if enclosed", () => {
    const map = grid(["11111", "10001", "10101", "10001", "11111"]);
    const nearest = findNearestWalkable(map, 2.5, 2.5);
    assert.ok(nearest);
    assert.equal(isCellSolid(map, Math.floor(nearest.x), Math.floor(nearest.y)), false);
    assert.equal(findNearestWalkable(grid(["11111", "11111", "11111"]), 2.5, 1.5), null);
  });

  it("finds a route around an obstacle without string-pulling through walls", () => {
    const map = grid(["00000", "00100", "00100", "00000", "00000"]);
    const route = findPath(map, 0.5, 1.5, 4.5, 1.5);
    assert.ok(route.length >= 2, "obstacle should require at least one bend");
    let previous = { x: 0.5, y: 1.5 };
    for (const point of route) {
      const dx = point.x - previous.x;
      const dy = point.y - previous.y;
      const steps = Math.ceil(Math.hypot(dx, dy) * 20);
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        const x = previous.x + dx * t;
        const y = previous.y + dy * t;
        assert.equal(isCellSolid(map, Math.floor(x), Math.floor(y)), false);
      }
      previous = point;
    }
    assert.ok(Math.abs(previous.x - 4.5) < 0.3);
    assert.ok(Math.abs(previous.y - 1.5) < 0.3);
  });

  it("does not squeeze diagonally between two blocked corner cells", () => {
    const map = grid(["0000", "0010", "0100", "0000"]);
    const route = findPath(map, 1.5, 1.5, 2.5, 2.5);
    assert.ok(route.length > 0);
    assert.ok(
      route.length > 1 || Math.hypot(route[0].x - 1.5, route[0].y - 1.5) > 1,
      "route must not cut diagonally between the two blocked corner cells",
    );
  });
});
