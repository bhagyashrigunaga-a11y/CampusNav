
/**
 * CampusNav API Service Client
 * Handles communication with CampusNav backend and AWS services.
 * Falls back to embedded RV University dataset when backend is offline.
 */

import {
  defaultBlocks,
  defaultFloors,
  defaultNodes,
  defaultEdges,
  clientDijkstra
} from './defaultData';

const API_BASE = '/api';
const OFFLINE_DB_NAME = 'campusnav-offline';
const OFFLINE_DB_VERSION = 1;
const OFFLINE_STORE = 'campus-data';
const OFFLINE_STALE_AFTER_MS = 7 * 24 * 60 * 60 * 1000;
const FLOOR_PLAN_CACHE = 'campusnav-floorplans-v1';
const bundledMapChecks = new Map();

function openOfflineDatabase() {
  if (!('indexedDB' in window)) {
    return Promise.reject(new Error('IndexedDB is not supported in this browser.'));
  }
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(OFFLINE_DB_NAME, OFFLINE_DB_VERSION);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(OFFLINE_STORE)) {
        request.result.createObjectStore(OFFLINE_STORE);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Could not open offline data storage.'));
  });
}

async function saveOfflineSnapshot(snapshot) {
  const database = await openOfflineDatabase();
  await new Promise((resolve, reject) => {
    const transaction = database.transaction(OFFLINE_STORE, 'readwrite');
    transaction.objectStore(OFFLINE_STORE).put(snapshot, 'campus');
    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error || new Error('Could not save offline campus data.'));
    transaction.onabort = () => reject(transaction.error || new Error('Offline campus data save was cancelled.'));
  });
  database.close();
}

async function readOfflineSnapshot() {
  if (!('indexedDB' in window)) return null;
  const database = await openOfflineDatabase();
  const snapshot = await new Promise((resolve, reject) => {
    const request = database.transaction(OFFLINE_STORE, 'readonly')
      .objectStore(OFFLINE_STORE).get('campus');
    request.onsuccess = () => resolve(request.result || null);
    request.onerror = () => reject(request.error || new Error('Could not read offline campus data.'));
  });
  database.close();
  return snapshot;
}

export async function getOfflineDataStatus() {
  try {
    const snapshot = await readOfflineSnapshot();
    if (!snapshot?.savedAt) return null;
    const ageMs = Date.now() - snapshot.savedAt;
    return {
      savedAt: snapshot.savedAt,
      stale: ageMs > OFFLINE_STALE_AFTER_MS,
      cachedLocationCount: snapshot.nodes?.length || 0
    };
  } catch (error) {
    console.warn('[Offline] Could not inspect cached campus data.', error);
    return null;
  }
}

async function safeFetchJson(url, options = {}) {
  try {
    const res = await fetch(url, options);

    if (!res.ok) return null;

    const text = await res.text();
    if (!text || text.trim() === '') return null;

    return JSON.parse(text);
  } catch (err) {
    return null;
  }
}

async function validateBundledFloorPlans(floors) {
  return Promise.all(floors.map(async floor => {
    const imageUrl = typeof floor.map_image_url === 'string' ? floor.map_image_url : '';
    if (imageUrl && !imageUrl.startsWith('/') && !/^https?:\/\//i.test(imageUrl)) {
      return {
        ...floor,
        map_image_url: '',
        map_image_error: 'This floor plan is stored in S3, but the server did not provide a usable URL.'
      };
    }
    if (!imageUrl.startsWith('/assets/maps/')) return floor;

    let check = bundledMapChecks.get(imageUrl);
    if (!check) {
      check = fetch(imageUrl, { method: 'HEAD', cache: 'no-store' })
        .then(response => ({
          available: response.ok && (response.headers.get('content-type') || '').startsWith('image/'),
          failed: false
        }))
        .catch(() => ({ available: false, failed: true }));
      bundledMapChecks.set(imageUrl, check);
    }

    const result = await check;
    if (result.available) return floor;
    return {
      ...floor,
      map_image_url: '',
      map_image_error: result.failed
        ? 'The application could not verify this local floor-plan file.'
        : 'The configured floor-plan file is missing from the application assets.'
    };
  }));
}

// Campus data APIs

export async function fetchBlocks() {
  const data = await safeFetchJson(`${API_BASE}/blocks`);
  if (data && Array.isArray(data)) return data;
  const snapshot = await readOfflineSnapshot().catch(() => null);
  return snapshot?.blocks || defaultBlocks;
}

export async function fetchFloors(blockId) {
  const url = blockId
    ? `${API_BASE}/floors?blockId=${encodeURIComponent(blockId)}`
    : `${API_BASE}/floors`;

  const data = await safeFetchJson(url);
  if (data && Array.isArray(data)) return validateBundledFloorPlans(data);

  const snapshot = await readOfflineSnapshot().catch(() => null);
  const floors = (snapshot?.floors || defaultFloors).map(floor => {
    const imageUrl = typeof floor.map_image_url === 'string' ? floor.map_image_url : '';
    const canUseOfflineImage = imageUrl.startsWith('/offline-maps/');
    if (!imageUrl || canUseOfflineImage) return floor;
    return {
      ...floor,
      map_image_url: '',
      map_image_error: floor.map_image_error ||
        'The cached floor plan link is not usable offline. Refresh the campus snapshot while online.'
    };
  });
  const validatedFloors = await validateBundledFloorPlans(floors);
  return blockId
    ? validatedFloors.filter(floor => floor.block_id === blockId)
    : validatedFloors;
}

export async function fetchNodes(floorId, blockId) {
  let url = `${API_BASE}/nodes`;
  const params = new URLSearchParams();

  if (floorId) params.set('floorId', floorId);
  if (blockId) params.set('blockId', blockId);

  if (params.toString()) url += `?${params}`;

  const data = await safeFetchJson(url);

  if (data && Array.isArray(data)) return data;

  const snapshot = await readOfflineSnapshot().catch(() => null);
  let nodes = snapshot?.nodes || defaultNodes;

  if (floorId) nodes = nodes.filter(n => n.floor_id === floorId);
  if (blockId) nodes = nodes.filter(n => n.block_id === blockId);

  return nodes;
}

export async function fetchEdges(floorId) {
  const url = floorId
    ? `${API_BASE}/edges?floorId=${encodeURIComponent(floorId)}`
    : `${API_BASE}/edges`;

  const data = await safeFetchJson(url);

  if (data && Array.isArray(data)) return data;

  const snapshot = await readOfflineSnapshot().catch(() => null);
  return snapshot?.edges || defaultEdges;
}

export async function fetchFaculty(query = '') {
  const search = query
    ? `?q=${encodeURIComponent(query)}`
    : '';
  try {
    const response = await fetch(`${API_BASE}/faculty${search}`);
    const data = await response.json();
    if (!response.ok) throw new Error(data?.error || 'Faculty directory request failed.');
    if (!Array.isArray(data)) throw new Error('Faculty directory returned an invalid response.');
    return data;
  } catch (error) {
    if ('caches' in window) {
      const cached = await caches.match(`${API_BASE}/faculty${search}`);
      if (cached) {
        const data = await cached.json();
        if (Array.isArray(data)) return data;
      }
    }
    const snapshot = await readOfflineSnapshot().catch(() => null);
    if (Array.isArray(snapshot?.faculty)) return snapshot.faculty;
    throw error;
  }
}


export async function calculateEmergencyRoutes(sourceId, algorithm = 'dijkstra') {
  let response = null;

  try {
    response = await fetch(`${API_BASE}/emergency/routes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sourceId, algorithm })
    });
  } catch (error) {
    console.warn(
      '[API] Backend unavailable; using the saved campus graph for emergency routing.',
      error
    );
  }

  if (response) {
    const data = await response.json();

    if (!response.ok || !data?.success) {
      throw new Error(data?.error || 'The server could not calculate an emergency route.');
    }

    return data;
  }

  const [nodes, edges] = await Promise.all([fetchNodes(), fetchEdges()]);

  const source = nodes.find(node => node.id === sourceId);

  if (!source) {
    throw new Error('Current location was not found in the saved campus graph.');
  }

  if (
    source.is_available === false ||
    source.is_available === 0 ||
    source.is_available === '0' ||
    source.availability_status === 'unavailable'
  ) {
    throw new Error('The current location is unavailable for evacuation routing.');
  }

  const destination = nodes.find(node => node.id === 'out-node-gate');

  if (!destination) {
    throw new Error('The Main Campus Gate destination is missing from the saved campus graph.');
  }

  if (destination.is_available === false || destination.is_available === 0 ||
      destination.is_available === '0' || destination.availability_status === 'unavailable') {
    throw new Error('The Main Campus Gate destination is unavailable.');
  }

  if (sourceId === destination.id) {
    return {
      success: true,
      sourceId,
      algorithm,
      routes: [],
      nearest: null,
      offline: true
    };
  }

  const route = clientDijkstra(
    nodes,
    edges,
    sourceId,
    destination.id,
    false,
    algorithm,
    { avoidEdgeTypes: ['lift'] }
  );

  const routes = route.success
    ? [{ exit: destination, route }]
    : [];

  return {
    success: true,
    sourceId,
    algorithm,
    routes,
    nearest: routes[0] || null,
    offline: true
  };
}


export async function fetchEmergencyHotlines() {
  const response = await fetch(`${API_BASE}/emergency/hotlines`);
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data?.error || 'Emergency hotline directory request failed.');
  }
  if (!Array.isArray(data)) {
    throw new Error('Emergency hotline directory returned an invalid response.');
  }
  return data;
}

// Offline storage

export async function saveCampusOffline() {
  if (!('caches' in window) || !('serviceWorker' in navigator)) {
    throw new Error('Offline storage is not supported in this browser.');
  }
  if (!navigator.onLine) {
    throw new Error('Connect to the internet before refreshing the offline campus snapshot.');
  }
  const healthCheck = await fetch(`${API_BASE}/health`, { cache: 'no-store' });
  if (!healthCheck.ok) {
    throw new Error('CampusNav could not verify the live server. The existing offline snapshot was not replaced.');
  }

  const fetchLiveDataset = async (path) => {
    const response = await fetch(`${API_BASE}${path}`, { cache: 'no-store' });
    if (!response.ok || response.headers.get('X-CampusNav-Stale-Cache') === 'true') {
      throw new Error(`Could not refresh ${path} from the live server.`);
    }
    const data = await response.json();
    if (!Array.isArray(data)) throw new Error(`The live server returned invalid ${path} data.`);
    return data;
  };
  const [blocks, floors, nodes, edges, faculty] = await Promise.all([
    fetchLiveDataset('/blocks'),
    fetchLiveDataset('/floors'),
    fetchLiveDataset('/nodes'),
    fetchLiveDataset('/edges'),
    fetchLiveDataset('/faculty')
  ]);

  const cache = await caches.open('campusnav-offline-v1');
  const floorPlanCache = await caches.open(FLOOR_PLAN_CACHE);

  const mapUrl = '/assets/maps/rvu_campus_map.jpg';
  const mapResponse = await fetch(mapUrl);

  if (!mapResponse.ok) {
    throw new Error('The RVU campus map could not be cached.');
  }

  await cache.put(mapUrl, mapResponse);

  let cachedFloorPlanCount = 0;
  let unavailableFloorPlanCount = 0;
  const offlineFloors = await Promise.all(floors.map(async floor => {
    if (!floor.map_image_url) return { ...floor, map_image_url: '' };
    const offlineUrl = `/offline-maps/${encodeURIComponent(floor.id)}`;
    try {
      const response = await fetch(floor.map_image_url, { cache: 'no-store' });
      if (!response.ok) {
        unavailableFloorPlanCount += 1;
        return { ...floor, map_image_url: '' };
      }
      await floorPlanCache.put(offlineUrl, response);
      cachedFloorPlanCount += 1;
      return { ...floor, map_image_url: offlineUrl };
    } catch (error) {
      unavailableFloorPlanCount += 1;
      console.warn(`[Offline] Could not cache the floor plan for ${floor.name}.`, error);
      return { ...floor, map_image_url: '' };
    }
  }));

  const datasets = [
    ['/api/blocks', blocks],
    ['/api/nodes', nodes],
    ['/api/edges', edges],
    ['/api/faculty', faculty]
  ];

  await Promise.all(
    datasets.map(([url, data]) =>
      cache.put(
        url,
        new Response(JSON.stringify(data), {
          headers: { 'Content-Type': 'application/json' }
        })
      )
    )
  );
  await saveOfflineSnapshot({
    blocks,
    floors: offlineFloors,
    nodes,
    edges,
    faculty,
    savedAt: Date.now()
  });

  return {
    cachedFloorCount: floors.length,
    cachedLocationCount: nodes.length,
    cachedFloorPlanCount,
    unavailableFloorPlanCount,
    savedAt: Date.now()
  };
}

// Search API

export async function searchLocations(q, type) {
  let url = `${API_BASE}/search?q=${encodeURIComponent(q || '')}`;

  if (type) {
    url += `&type=${encodeURIComponent(type)}`;
  }

  const data = await safeFetchJson(url);

  if (data && Array.isArray(data)) return data;

  const query = (q || '').toLowerCase();
  const cachedNodes = await fetchNodes();

  return cachedNodes.filter(n =>
    n.name.toLowerCase().includes(query) ||
    (n.code || '').toLowerCase().includes(query) ||
    (n.facility_type || '').toLowerCase().includes(query)
  );
}

// Route calculation

export async function calculateRoute(
  sourceId,
  destinationId,
  accessible = false,
  algorithm = 'dijkstra',
  avoidLift = false
) {
  let response = null;

  try {
    response = await fetch(`${API_BASE}/route`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sourceId,
        destinationId,
        accessible,
        algorithm,
        avoidLift
      })
    });
  } catch (error) {
    console.warn(
      '[API] Backend unavailable; using offline route graph.',
      error
    );
  }

  if (response) {
    const data = await response.json();

    if (!response.ok || !data?.success) {
      throw new Error(
        data?.error || 'The server could not calculate this route.'
      );
    }

    return data;
  }

  const [offlineNodes, offlineEdges] = await Promise.all([
    fetchNodes(),
    fetchEdges()
  ]);

  const route = clientDijkstra(
    offlineNodes,
    offlineEdges,
    sourceId,
    destinationId,
    accessible,
    algorithm,
    avoidLift ? { avoidEdgeTypes: ['lift'] } : {}
  );

  if (!route.success) {
    throw new Error(route.error || 'No offline route is available.');
  }

  let accessibleAlternative = null;

  if (!accessible && route.usesStairs) {
    accessibleAlternative = clientDijkstra(
      offlineNodes,
      offlineEdges,
      sourceId,
      destinationId,
      true,
      algorithm,
      avoidLift ? { avoidEdgeTypes: ['lift'] } : {}
    );
  }

  return {
    success: true,
    route,
    accessibleAlternative,
    calculationTimeMs: 1,
    source: 'offline'
  };
}

// Nearby facilities

export async function findNearbyFacilities(
  sourceId,
  facilityType = null,
  accessible = false
) {
  const data = await safeFetchJson(`${API_BASE}/facilities/nearby`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      sourceId,
      facilityType,
      accessible
    })
  });

  if (data && data.success) return data;

  const [offlineNodes, offlineEdges] = await Promise.all([
    fetchNodes(),
    fetchEdges()
  ]);

  const sourceNode =
    offlineNodes.find(n => n.id === sourceId) || offlineNodes[0];

  const targetType = (facilityType || '').toLowerCase();

  const matches = offlineNodes.filter(n => {
    if (n.id === sourceId) return false;

    if (!targetType || targetType === 'all') {
      return Boolean(n.facility_type);
    }

    return (n.facility_type || '').toLowerCase().includes(targetType);
  });

  const facilities = matches.map(fac => {
    const route = clientDijkstra(
      offlineNodes,
      offlineEdges,
      sourceId,
      fac.id,
      accessible
    );

    return {
      facility: fac,
      walkingDistanceMeters: route.totalCost,
      walkingTimeMinutes: Math.ceil(route.totalCost / 1.2 / 60),
      walkingTimeSeconds: route.walkingTimeSeconds,
      pathNodeIds: route.pathNodeIds,
      floorId: fac.floor_id,
      isSameFloor: fac.floor_id === sourceNode.floor_id
    };
  }).sort(
    (a, b) => a.walkingDistanceMeters - b.walkingDistanceMeters
  );

  return {
    success: true,
    source: sourceNode,
    facilityType,
    accessibleMode: accessible,
    count: facilities.length,
    facilities
  };
}

// Administrator authenticated requests

async function requestAdminJson(path, options = {}) {
  const token = localStorage.getItem('campusnav-admin-token');

  const headers = {
    ...(options.body
      ? { 'Content-Type': 'application/json' }
      : {}),
    ...(token
      ? { Authorization: `Bearer ${token}` }
      : {}),
    ...options.headers
  };

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers
  });

  const text = await response.text();
  let data = null;

  if (text) {
    try {
      data = JSON.parse(text);
    } catch (error) {
      throw new Error('The server returned an invalid response.');
    }
  }

  if (!response.ok) {
    if (response.status === 401) {
      localStorage.removeItem('campusnav-admin-token');
    }

    throw new Error(
      data?.error || `Request failed (${response.status}).`
    );
  }

  return data;
}

// Administrator authentication

export async function adminLogin(username, password) {
  const data = await requestAdminJson('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password })
  });

  if (!data?.token) {
    throw new Error('The server did not return an administrator session.');
  }

  localStorage.setItem('campusnav-admin-token', data.token);

  return data;
}

export function adminLogout() {
  localStorage.removeItem('campusnav-admin-token');
}

export async function adminCheckSession() {
  return requestAdminJson('/auth/me');
}

// Administrator node management

export async function adminCreateBlock(blockData) {
  return requestAdminJson('/admin/blocks', {
    method: 'POST',
    body: JSON.stringify(blockData)
  });
}

export async function adminUpdateBlock(id, blockData) {
  return requestAdminJson(`/admin/blocks/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(blockData)
  });
}

export async function adminDeleteBlock(id) {
  return requestAdminJson(`/admin/blocks/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function adminCreateFloor(floorData) {
  return requestAdminJson('/admin/floors', {
    method: 'POST',
    body: JSON.stringify(floorData)
  });
}

export async function adminUpdateFloor(id, floorData) {
  return requestAdminJson(`/admin/floors/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(floorData)
  });
}

export async function adminDeleteFloor(id) {
  return requestAdminJson(`/admin/floors/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function adminListQrLocations() {
  return requestAdminJson('/admin/qr-locations');
}

export async function adminCreateQrLocation(record) {
  return requestAdminJson('/admin/qr-locations', {
    method: 'POST',
    body: JSON.stringify(record)
  });
}

export async function adminUpdateQrLocation(id, record) {
  return requestAdminJson(`/admin/qr-locations/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(record)
  });
}

export async function adminDeleteQrLocation(id) {
  return requestAdminJson(`/admin/qr-locations/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function adminListEmergencyHotlines() {
  return requestAdminJson('/admin/emergency/hotlines');
}

export async function adminCreateEmergencyHotline(record) {
  return requestAdminJson('/admin/emergency/hotlines', {
    method: 'POST',
    body: JSON.stringify(record)
  });
}

export async function adminUpdateEmergencyHotline(id, record) {
  return requestAdminJson(`/admin/emergency/hotlines/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(record)
  });
}

export async function adminDeleteEmergencyHotline(id) {
  return requestAdminJson(`/admin/emergency/hotlines/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function adminCreateNode(nodeData) {
  return requestAdminJson('/admin/nodes', {
    method: 'POST',
    body: JSON.stringify(nodeData)
  });
}

export async function adminUpdateNode(id, nodeData) {
  return requestAdminJson(
    `/admin/nodes/${encodeURIComponent(id)}`,
    {
      method: 'PUT',
      body: JSON.stringify(nodeData)
    }
  );
}

export async function adminDeleteNode(id) {
  return requestAdminJson(
    `/admin/nodes/${encodeURIComponent(id)}`,
    { method: 'DELETE' }
  );
}

// Administrator edge management

export async function adminCreateEdge(edgeData) {
  return requestAdminJson('/admin/edges', {
    method: 'POST',
    body: JSON.stringify(edgeData)
  });
}

export async function adminUpdateEdgeStatus(id, isBlocked) {
  return adminUpdateEdge(id, { is_blocked: isBlocked });
}

export async function adminUpdateEdge(id, edgeData) {
  return requestAdminJson(
    `/admin/edges/${encodeURIComponent(id)}`,
    {
      method: 'PUT',
      body: JSON.stringify(edgeData)
    }
  );
}

export async function adminUpdateBlockAvailability(id, isAvailable) {
  return requestAdminJson(
    `/admin/blocks/${encodeURIComponent(id)}/availability`,
    {
      method: 'PUT',
      body: JSON.stringify({ is_available: isAvailable })
    }
  );
}

export async function adminDeleteEdge(id) {
  return requestAdminJson(
    `/admin/edges/${encodeURIComponent(id)}`,
    { method: 'DELETE' }
  );
}

// Administrator faculty management

export async function adminCreateFaculty(facultyData) {
  return requestAdminJson('/admin/faculty', {
    method: 'POST',
    body: JSON.stringify(facultyData)
  });
}

export async function adminUpdateFaculty(id, facultyData) {
  return requestAdminJson(
    `/admin/faculty/${encodeURIComponent(id)}`,
    {
      method: 'PUT',
      body: JSON.stringify(facultyData)
    }
  );
}

export async function adminDeleteFaculty(id) {
  return requestAdminJson(
    `/admin/faculty/${encodeURIComponent(id)}`,
    { method: 'DELETE' }
  );
}

// Administrator analytics and reset

export async function adminGetStats() {
  return requestAdminJson('/admin/stats');
}

// AWS S3 floor-plan upload

const FLOOR_PLAN_MIME_TYPES = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  svg: 'image/svg+xml',
  webp: 'image/webp'
};
const MAX_FLOOR_PLAN_SIZE = 10 * 1024 * 1024;

export function validateFloorPlanFile(file) {
  if (!file) {
    throw new Error('Please select a floor plan file.');
  }

  const extension = file.name.split('.').pop()?.toLowerCase();
  const expectedMimeType = FLOOR_PLAN_MIME_TYPES[extension];

  if (!expectedMimeType || (file.type && file.type !== expectedMimeType)) {
    throw new Error('Only PNG, JPG, JPEG, SVG, and WebP floor plan images are allowed.');
  }

  if (file.size === 0) {
    throw new Error('The selected floor plan file is empty.');
  }

  if (file.size > MAX_FLOOR_PLAN_SIZE) {
    throw new Error('File size must be 10 MB or less.');
  }
}

export async function adminUploadFloorPlan(file, floorId) {
  validateFloorPlanFile(file);
  if (!floorId) {
    throw new Error('Please select a floor.');
  }

  const token = localStorage.getItem('campusnav-admin-token');

  const formData = new FormData();
  formData.append('mapFile', file);
  formData.append('floorId', floorId);

  const response = await fetch(`${API_BASE}/admin/upload-map`, {
    method: 'POST',
    headers: token
      ? { Authorization: `Bearer ${token}` }
      : {},
    body: formData
  });

  const text = await response.text();
  let data = null;

  if (text) {
    try {
      data = JSON.parse(text);
    } catch (error) {
      throw new Error('The server returned an invalid upload response.');
    }
  }

  if (!response.ok) {
    if (response.status === 401) {
      localStorage.removeItem('campusnav-admin-token');
    }

    throw new Error(
      data?.error || `Floor plan upload failed (${response.status}).`
    );
  }

  if (!data?.success || !data?.file?.url || !data?.floor?.map_image_url) {
    throw new Error(data?.error || 'The server did not confirm the floor plan upload.');
  }

  return data;
}
