const db = require('../config/db');
const { findShortestPath } = require('../algorithms/dijkstra');
const awsService = require('../services/awsService');
const { calculateEmergencyRoutes } = require('../services/emergencyRouting');

exports.calculateEmergencyRoutes = async (req, res) => {
  try {
    const { sourceId, algorithm = 'dijkstra' } = req.body || {};
    if (typeof sourceId !== 'string' || !sourceId) {
      return res.status(400).json({ error: 'A current location node ID is required.' });
    }
    if (!['dijkstra', 'astar'].includes(algorithm)) {
      return res.status(400).json({ error: 'algorithm must be either "dijkstra" or "astar".' });
    }

    const [nodes, edges] = await Promise.all([db.getNodes(), db.getEdges()]);
    const result = calculateEmergencyRoutes(nodes, edges, sourceId, algorithm);
    if (result.error) return res.status(result.errorCode).json({ error: result.error });

    return res.json({
      success: true,
      sourceId,
      algorithm,
      routes: result.routes,
      nearest: result.nearest
    });
  } catch (error) {
    console.error('Emergency route calculation error:', error);
    return res.status(500).json({ error: 'Failed to calculate emergency evacuation routes.' });
  }
};

exports.calculateRoute = async (req, res) => {
  const startTime = Date.now();
  try {
    const { sourceId, destinationId, accessible = false, algorithm = 'dijkstra', avoidLift = false } = req.body;

    if (!sourceId || !destinationId) {
      return res.status(400).json({ error: 'Source and destination IDs are required.' });
    }
    if (!['dijkstra', 'astar'].includes(algorithm)) {
      return res.status(400).json({ error: 'algorithm must be either "dijkstra" or "astar".' });
    }
    if (typeof avoidLift !== 'boolean') {
      return res.status(400).json({ error: 'avoidLift must be a boolean.' });
    }

    const routeOptions = {
      accessible: Boolean(accessible),
      algorithm,
      avoidEdgeTypes: avoidLift ? ['lift'] : []
    };

    const nodes = await db.getNodes();
    const edges = await db.getEdges();

    // Compute primary requested route
    const route = findShortestPath(nodes, edges, sourceId, destinationId, routeOptions);

    if (!route.success) {
      return res.status(404).json({ error: route.error || 'No path could be found between specified locations.' });
    }

    // If normal mode was requested and it uses stairs, also precalculate the accessible route
    // so the frontend can offer an instant toggle or side-by-side comparison (as in Fig. 2)
    let accessibleAlternative = null;
    if (!accessible && route.usesStairs) {
      accessibleAlternative = findShortestPath(nodes, edges, sourceId, destinationId, {
        ...routeOptions,
        accessible: true
      });
    }

    // Log analytics & CloudWatch metrics
    const durationMs = Date.now() - startTime;
    awsService.logMetric('RouteCalculationLatency', durationMs, 'Milliseconds', {
      Accessible: accessible ? 'True' : 'False'
    });
    awsService.logMetric('RouteCalculationsCount', 1, 'Count');

    await db.logAnalytics({
      eventType: 'route_calculation',
      sourceId,
      targetId: destinationId,
      accessibleMode: accessible
    });

    return res.json({
      success: true,
      route,
      accessibleAlternative,
      calculationTimeMs: durationMs
    });
  } catch (error) {
    console.error('Route calculation error:', error);
    return res.status(500).json({ error: 'Internal server error calculating route.' });
  }
};
