
const { findShortestPath } = require('../algorithms/dijkstra');

function isUnavailable(node) {
  return (
    node.is_available === false ||
    node.is_available === 0 ||
    node.is_available === '0' ||
    node.availability_status === 'unavailable'
  );
}

function isEmergencyExit(node) {
  return (
    node.facility_type === 'emergency_exit' ||
    node.type === 'emergency_exit' ||
    node.id === 'out-node-gate'
  );
}

function calculateEmergencyRoutes(nodes, edges, sourceId, algorithm = 'dijkstra') {
  const source = nodes.find(node => node.id === sourceId);

  if (!source) {
    return {
      errorCode: 404,
      error: 'Current location was not found in the campus graph.'
    };
  }

  if (isUnavailable(source)) {
    return {
      errorCode: 409,
      error: 'The current location is unavailable for evacuation routing.'
    };
  }

  const exits = nodes.filter(node =>
    isEmergencyExit(node) &&
    node.id !== sourceId &&
    !isUnavailable(node)
  );

  const routes = [];

  for (const exit of exits) {
    const route = findShortestPath(nodes, edges, sourceId, exit.id, {
      algorithm,
      avoidEdgeTypes: ['lift']
    });

    if (route.success) {
      routes.push({ exit, route });
    }
  }

  routes.sort((a, b) => a.route.totalCost - b.route.totalCost);

  return {
    source,
    routes,
    nearest: routes[0] || null
  };
}

module.exports = { calculateEmergencyRoutes };

