const assert = require('assert');
const { calculateEmergencyRoutes } = require('./src/services/emergencyRouting');

const nodes = [
  { id: 'source', name: 'Source', floor_id: 'ground', x: 0, y: 0, facility_type: 'emergency_exit' },
  { id: 'stairs-ground', name: 'Ground stairs', floor_id: 'ground', x: 2, y: 0, type: 'staircase' },
  { id: 'stairs-first', name: 'First floor stairs', floor_id: 'first', x: 2, y: 0, type: 'staircase' },
  { id: 'exit-near', name: 'Verified nearest exit', floor_id: 'first', facility_type: 'emergency_exit', x: 4, y: 0 },
  { id: 'exit-far', name: 'Verified farther exit', floor_id: 'ground', facility_type: 'emergency_exit', x: 10, y: 0 },
  { id: 'lift-entry', name: 'Lift entry', floor_id: 'ground', x: 0, y: 2 },
  { id: 'exit-lift-only', name: 'Lift-only exit', floor_id: 'first', facility_type: 'emergency_exit', x: 1, y: 2 },
  { id: 'exit-blocked', name: 'Blocked exit', floor_id: 'ground', facility_type: 'emergency_exit', x: 0, y: 4 },
  { id: 'exit-unavailable', name: 'Unavailable exit', floor_id: 'ground', facility_type: 'emergency_exit', is_available: 0 }
];

const edges = [
  { id: 'source-stairs', source_node_id: 'source', target_node_id: 'stairs-ground', weight: 3, type: 'corridor' },
  { id: 'floor-change', source_node_id: 'stairs-ground', target_node_id: 'stairs-first', weight: 5, type: 'staircase' },
  { id: 'stairs-exit', source_node_id: 'stairs-first', target_node_id: 'exit-near', weight: 2, type: 'corridor' },
  { id: 'far-exit', source_node_id: 'source', target_node_id: 'exit-far', weight: 15, type: 'corridor' },
  { id: 'lift-shortcut', source_node_id: 'source', target_node_id: 'lift-entry', weight: 1, type: 'corridor' },
  { id: 'lift-only', source_node_id: 'lift-entry', target_node_id: 'exit-lift-only', weight: 1, type: 'lift' },
  { id: 'blocked-exit', source_node_id: 'source', target_node_id: 'exit-blocked', weight: 1, type: 'corridor', is_blocked: true },
  { id: 'unavailable-exit', source_node_id: 'source', target_node_id: 'exit-unavailable', weight: 1, type: 'corridor' }
];

const result = calculateEmergencyRoutes(nodes, edges, 'source');
assert.strictEqual(result.error, undefined);
assert.strictEqual(result.nearest.exit.id, 'exit-near');
assert.strictEqual(result.nearest.route.totalCost, 10);
assert.deepStrictEqual(result.nearest.route.pathNodeIds, [
  'source',
  'stairs-ground',
  'stairs-first',
  'exit-near'
]);
assert.ok(result.routes.every(item => item.exit.id !== 'source'));
assert.ok(result.routes.every(item => item.route.pathEdges.every(edge => edge.type !== 'lift')));
assert.ok(result.routes.every(item =>
  !['exit-lift-only', 'exit-blocked', 'exit-unavailable'].includes(item.exit.id)
));

assert.deepStrictEqual(
  calculateEmergencyRoutes(nodes, edges, 'source', 'astar').nearest.route.pathNodeIds,
  result.nearest.route.pathNodeIds
);
assert.strictEqual(calculateEmergencyRoutes(nodes, edges, 'missing').errorCode, 404);
assert.strictEqual(
  calculateEmergencyRoutes([...nodes, { id: 'unavailable-source', is_available: false }], edges, 'unavailable-source').errorCode,
  409
);
assert.strictEqual(
  calculateEmergencyRoutes(nodes, edges.filter(edge => edge.id !== 'far-exit'), 'source').routes
    .some(item => item.exit.id === 'exit-far'),
  false
);

console.log('Emergency routing passed: nearest reachable exit, stairs across floors, self-exit exclusion, blocked/unavailable paths, and lift avoidance.');
