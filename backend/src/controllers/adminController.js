const db = require('../config/db');
const awsService = require('../services/awsService');

async function validateQrLocation(locationType, locationId, nodeId) {
  const node = await db.getNodeById(nodeId);
  if (!node) return 'Route node must be an existing campus location.';
  if (!['block', 'floor', 'node'].includes(locationType)) return 'location_type must be block, floor, or node.';
  if (locationType === 'node') {
    return locationId === nodeId ? null : 'For a node QR label, location_id must match node_id.';
  }
  if (locationType === 'block') {
    const block = await db.getBlockById(locationId);
    return block && node.block_id === locationId ? null : 'The route node must belong to the selected block.';
  }
  const floor = await db.getFloorById(locationId);
  return floor && node.floor_id === locationId ? null : 'The route node must belong to the selected floor.';
}

exports.listQrLocations = async (req, res) => {
  try {
    return res.json(await db.getQrLocations());
  } catch (error) {
    console.error('List QR locations error:', error);
    return res.status(500).json({ error: 'Failed to load QR location records. Confirm migration 004 has been applied.' });
  }
};

exports.createQrLocation = async (req, res) => {
  try {
    const { location_type, location_id, node_id, label } = req.body || {};
    if (typeof location_id !== 'string' || typeof node_id !== 'string' ||
        typeof label !== 'string' || !label.trim()) {
      return res.status(400).json({ error: 'location_type, location_id, node_id, and a non-empty label are required.' });
    }
    const validationError = await validateQrLocation(location_type, location_id, node_id);
    if (validationError) return res.status(400).json({ error: validationError });
    const records = await db.getQrLocations();
    if (records.some(record => record.location_type === location_type && record.location_id === location_id)) {
      return res.status(409).json({ error: 'A QR record already exists for this location.' });
    }
    const record = {
      id: `qr-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      location_type,
      location_id,
      node_id,
      label: label.trim()
    };
    return res.status(201).json(await db.createQrLocation(record));
  } catch (error) {
    console.error('Create QR location error:', error);
    return res.status(500).json({ error: 'Failed to create QR location record.' });
  }
};

exports.updateQrLocation = async (req, res) => {
  try {
    const existing = await db.getQrLocationById(req.params.id);
    if (!existing) return res.status(404).json({ error: 'QR location record not found.' });
    const updates = {};
    for (const field of ['location_type', 'location_id', 'node_id']) {
      if (req.body?.[field] !== undefined) updates[field] = req.body[field];
    }
    if (req.body?.label !== undefined) {
      if (typeof req.body.label !== 'string' || !req.body.label.trim()) return res.status(400).json({ error: 'QR label cannot be empty.' });
      updates.label = req.body.label.trim();
    }
    if (Object.keys(updates).length === 0) return res.status(400).json({ error: 'Provide at least one QR location field.' });
    const next = { ...existing, ...updates };
    const validationError = await validateQrLocation(next.location_type, next.location_id, next.node_id);
    if (validationError) return res.status(400).json({ error: validationError });
    const records = await db.getQrLocations();
    if (records.some(record => record.id !== existing.id &&
        record.location_type === next.location_type && record.location_id === next.location_id)) {
      return res.status(409).json({ error: 'A QR record already exists for this location.' });
    }
    const updated = await db.updateQrLocation(req.params.id, updates);
    return res.json(updated);
  } catch (error) {
    console.error('Update QR location error:', error);
    return res.status(500).json({ error: 'Failed to update QR location record.' });
  }
};

exports.deleteQrLocation = async (req, res) => {
  try {
    const deleted = await db.deleteQrLocation(req.params.id);
    if (!deleted) return res.status(404).json({ error: 'QR location record not found.' });
    return res.json({ success: true });
  } catch (error) {
    console.error('Delete QR location error:', error);
    return res.status(500).json({ error: 'Failed to delete QR location record.' });
  }
};

function validateHotlineInput(input, partial = false) {
  const updates = {};
  const fields = ['name', 'phone', 'description', 'is_active'];
  for (const field of fields) {
    if (input[field] !== undefined) updates[field] = input[field];
  }
  if (!partial || updates.name !== undefined) {
    if (typeof updates.name !== 'string' || !updates.name.trim() || updates.name.trim().length > 120) {
      return { error: 'Hotline name is required and must be 120 characters or fewer.' };
    }
    updates.name = updates.name.trim();
  }
  if (!partial || updates.phone !== undefined) {
    if (typeof updates.phone !== 'string' || !updates.phone.trim() || updates.phone.trim().length > 40) {
      return { error: 'A valid hotline phone number is required (40 characters or fewer).' };
    }
    updates.phone = updates.phone.trim();
  }
  if (!partial || updates.description !== undefined) {
    if (updates.description === undefined) updates.description = '';
    if (typeof updates.description !== 'string' || updates.description.length > 255) {
      return { error: 'Hotline description must be 255 characters or fewer.' };
    }
    updates.description = updates.description.trim();
  }
  if (updates.is_active !== undefined && typeof updates.is_active !== 'boolean') {
    return { error: 'is_active must be a boolean.' };
  }
  return { updates };
}

exports.listEmergencyHotlines = async (req, res) => {
  try {
    return res.json(await db.getEmergencyHotlines());
  } catch (error) {
    console.error('List emergency hotlines error:', error);
    return res.status(500).json({ error: 'Failed to load emergency hotlines. Confirm migration 005 has been applied.' });
  }
};

exports.createEmergencyHotline = async (req, res) => {
  try {
    const { error, updates } = validateHotlineInput(req.body || {});
    if (error) return res.status(400).json({ error });
    const record = {
      id: `hotline-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      ...updates,
      is_active: updates.is_active !== false
    };
    return res.status(201).json(await db.createEmergencyHotline(record));
  } catch (error) {
    console.error('Create emergency hotline error:', error);
    return res.status(500).json({ error: 'Failed to create emergency hotline.' });
  }
};

exports.updateEmergencyHotline = async (req, res) => {
  try {
    const existing = await db.getEmergencyHotlineById(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Emergency hotline not found.' });
    const { error, updates } = validateHotlineInput(req.body || {}, true);
    if (error) return res.status(400).json({ error });
    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: 'Provide at least one hotline field to update.' });
    }
    const updated = await db.updateEmergencyHotline(req.params.id, updates);
    return res.json(updated);
  } catch (error) {
    console.error('Update emergency hotline error:', error);
    return res.status(500).json({ error: 'Failed to update emergency hotline.' });
  }
};

exports.deleteEmergencyHotline = async (req, res) => {
  try {
    const deleted = await db.deleteEmergencyHotline(req.params.id);
    if (!deleted) return res.status(404).json({ error: 'Emergency hotline not found.' });
    return res.json({ success: true });
  } catch (error) {
    console.error('Delete emergency hotline error:', error);
    return res.status(500).json({ error: 'Failed to delete emergency hotline.' });
  }
};

exports.createBlock = async (req, res) => {
  try {
    const { name, code, description = '' } = req.body || {};
    if (typeof name !== 'string' || !name.trim() || typeof code !== 'string' || !code.trim() ||
        typeof description !== 'string') {
      return res.status(400).json({ error: 'Block name, code, and a valid description are required.' });
    }
    const block = {
      id: `block-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: name.trim(),
      code: code.trim(),
      description: description.trim()
    };
    return res.status(201).json(await db.createBlock(block));
  } catch (error) {
    console.error('Create block error:', error);
    return res.status(500).json({ error: 'Failed to create campus block.' });
  }
};

exports.updateBlock = async (req, res) => {
  try {
    const { name, code, description } = req.body || {};
    const updates = {};
    if (name !== undefined) {
      if (typeof name !== 'string' || !name.trim()) return res.status(400).json({ error: 'Block name cannot be empty.' });
      updates.name = name.trim();
    }
    if (code !== undefined) {
      if (typeof code !== 'string' || !code.trim()) return res.status(400).json({ error: 'Block code cannot be empty.' });
      updates.code = code.trim();
    }
    if (description !== undefined) {
      if (typeof description !== 'string') return res.status(400).json({ error: 'Block description must be text.' });
      updates.description = description.trim();
    }
    if (Object.keys(updates).length === 0) return res.status(400).json({ error: 'Provide at least one valid block field.' });
    const updated = await db.updateBlock(req.params.id, updates);
    if (!updated) return res.status(404).json({ error: 'Campus block not found.' });
    return res.json(updated);
  } catch (error) {
    console.error('Update block error:', error);
    return res.status(500).json({ error: 'Failed to update campus block.' });
  }
};

exports.deleteBlock = async (req, res) => {
  try {
    const deleted = await db.deleteBlock(req.params.id);
    if (!deleted) return res.status(404).json({ error: 'Campus block not found.' });
    return res.json({ success: true, message: 'Campus block and its dependent floors, nodes, and paths were deleted.' });
  } catch (error) {
    console.error('Delete block error:', error);
    return res.status(500).json({ error: 'Failed to delete campus block.' });
  }
};

exports.createFloor = async (req, res) => {
  try {
    const { block_id, floor_number, name, width = 1000, height = 650 } = req.body || {};
    const number = Number(floor_number);
    const floorWidth = Number(width);
    const floorHeight = Number(height);
    if (typeof block_id !== 'string' || !block_id || typeof name !== 'string' || !name.trim() ||
        !Number.isInteger(number) || !Number.isInteger(floorWidth) || !Number.isInteger(floorHeight) ||
        floorWidth <= 0 || floorHeight <= 0) {
      return res.status(400).json({ error: 'A block, floor name, integer floor number, and positive integer dimensions are required.' });
    }
    if (!(await db.getBlockById(block_id))) return res.status(400).json({ error: 'The selected campus block does not exist.' });
    const floor = {
      id: `floor-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      block_id,
      floor_number: number,
      name: name.trim(),
      map_image_url: '',
      map_image_key: null,
      width: floorWidth,
      height: floorHeight
    };
    return res.status(201).json(await db.createFloor(floor));
  } catch (error) {
    console.error('Create floor error:', error);
    return res.status(500).json({ error: 'Failed to create floor.' });
  }
};

exports.updateFloor = async (req, res) => {
  try {
    const updates = {};
    if (req.body?.name !== undefined) {
      if (typeof req.body.name !== 'string' || !req.body.name.trim()) return res.status(400).json({ error: 'Floor name cannot be empty.' });
      updates.name = req.body.name.trim();
    }
    for (const field of ['floor_number', 'width', 'height']) {
      if (req.body?.[field] !== undefined) {
        const value = Number(req.body[field]);
        if (!Number.isInteger(value) || (field !== 'floor_number' && value <= 0)) {
          return res.status(400).json({ error: `${field} must be ${field === 'floor_number' ? 'an integer' : 'a positive integer'}.` });
        }
        updates[field] = value;
      }
    }
    if (Object.keys(updates).length === 0) return res.status(400).json({ error: 'Provide a floor name, number, width, or height.' });
    const updated = await db.updateFloor(req.params.id, updates);
    if (!updated) return res.status(404).json({ error: 'Floor not found.' });
    return res.json(updated);
  } catch (error) {
    console.error('Update floor error:', error);
    return res.status(500).json({ error: 'Failed to update floor.' });
  }
};

exports.deleteFloor = async (req, res) => {
  try {
    const deleted = await db.deleteFloor(req.params.id);
    if (!deleted) return res.status(404).json({ error: 'Floor not found.' });
    return res.json({ success: true, message: 'Floor and its dependent nodes and paths were deleted.' });
  } catch (error) {
    console.error('Delete floor error:', error);
    return res.status(500).json({ error: 'Failed to delete floor.' });
  }
};

exports.createNode = async (req, res) => {
  try {
    const { name, code, block_id, floor_id, x, y, type, facility_type, description, is_accessible } = req.body;
    const numericX = Number(x);
    const numericY = Number(y);
    const validTypes = new Set(['room', 'corridor_junction', 'entrance', 'staircase', 'lift', 'ramp', 'facility']);
    const validFacilities = new Set(['canteen', 'library', 'washroom', 'emergency_exit', 'drinking_water', 'medical_room']);
    if (typeof name !== 'string' || !name.trim() || !block_id || !floor_id ||
        !Number.isFinite(numericX) || !Number.isFinite(numericY)) {
      return res.status(400).json({ error: 'Missing required node properties (name, block_id, floor_id, x, y).' });
    }
    if (type && !validTypes.has(type)) {
      return res.status(400).json({ error: 'Invalid node type.' });
    }
    if (facility_type && !validFacilities.has(facility_type)) {
      return res.status(400).json({ error: 'Invalid facility type.' });
    }
    const [block, floor] = await Promise.all([
      db.getBlockById(block_id),
      db.getFloorById(floor_id)
    ]);
    if (!block || !floor || floor.block_id !== block_id) {
      return res.status(400).json({ error: 'The selected floor must exist and belong to the selected block.' });
    }

    const newNode = {
      id: `node-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      name: name.trim(),
      code: code || '',
      block_id,
      floor_id,
      x: numericX,
      y: numericY,
      type: type || 'room',
      facility_type: facility_type || null,
      description: description || '',
      is_accessible: is_accessible === true || is_accessible === 1 || is_accessible === 'true',
      is_available: true,
      availability_status: 'unknown'
    };

    const saved = await db.createNode(newNode);
    awsService.logMetric('AdminNodeCreated', 1, 'Count');
    res.status(201).json(saved);
  } catch (error) {
    console.error('Create node error:', error);
    res.status(500).json({ error: 'Failed to create node.' });
  }
};

exports.updateNode = async (req, res) => {
  try {
    const { id } = req.params;
    const allowedFields = new Set([
      'name', 'code', 'block_id', 'floor_id', 'x', 'y', 'type',
      'facility_type', 'description', 'assembly_zone', 'is_accessible', 'is_available', 'availability_status'
    ]);
    const updates = Object.fromEntries(
      Object.entries(req.body || {}).filter(([field]) => allowedFields.has(field))
    );
    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: 'At least one valid node field must be provided.' });
    }
    if (typeof updates.name === 'string') updates.name = updates.name.trim();
    if (Object.prototype.hasOwnProperty.call(updates, 'name') && !updates.name) {
      return res.status(400).json({ error: 'Location name cannot be empty.' });
    }
    if (Object.prototype.hasOwnProperty.call(updates, 'assembly_zone')) {
      if (updates.assembly_zone !== null && typeof updates.assembly_zone !== 'string') {
        return res.status(400).json({ error: 'assembly_zone must be text or null.' });
      }
      if (typeof updates.assembly_zone === 'string') {
        updates.assembly_zone = updates.assembly_zone.trim() || null;
        if (updates.assembly_zone && updates.assembly_zone.length > 150) {
          return res.status(400).json({ error: 'assembly_zone must be 150 characters or fewer.' });
        }
      }
    }
    for (const coordinate of ['x', 'y']) {
      if (Object.prototype.hasOwnProperty.call(updates, coordinate)) {
        const value = Number(updates[coordinate]);
        if (!Number.isFinite(value)) return res.status(400).json({ error: `${coordinate} must be a finite number.` });
        updates[coordinate] = value;
      }
    }
    if (updates.facility_type === '') updates.facility_type = null;
    if (updates.type && !new Set(['room', 'corridor_junction', 'entrance', 'staircase', 'lift', 'ramp', 'facility']).has(updates.type)) {
      return res.status(400).json({ error: 'Invalid node type.' });
    }
    if (updates.block_id || updates.floor_id) {
      const current = await db.getNodeById(id);
      if (!current) return res.status(404).json({ error: 'Node not found.' });
      const nextBlockId = updates.block_id || current.block_id;
      const nextFloorId = updates.floor_id || current.floor_id;
      const [block, floor] = await Promise.all([
        db.getBlockById(nextBlockId),
        db.getFloorById(nextFloorId)
      ]);
      if (!block || !floor || floor.block_id !== nextBlockId) {
        return res.status(400).json({ error: 'The selected floor must exist and belong to the selected block.' });
      }
      updates.block_id = nextBlockId;
      updates.floor_id = nextFloorId;
    }
    if (updates.facility_type !== undefined && updates.facility_type !== null &&
        !new Set(['canteen', 'library', 'washroom', 'emergency_exit', 'drinking_water', 'medical_room']).has(updates.facility_type)) {
      return res.status(400).json({ error: 'Invalid facility type.' });
    }
    if (Object.prototype.hasOwnProperty.call(updates, 'availability_status')) {
      const validStatuses = new Set(['available', 'occupied', 'reserved', 'unavailable', 'unknown']);
      if (!validStatuses.has(updates.availability_status)) {
        return res.status(400).json({ error: 'availability_status must be available, occupied, reserved, unavailable, or unknown.' });
      }
      updates.is_available = updates.availability_status === 'unavailable' ? 0 : 1;
    } else if (Object.prototype.hasOwnProperty.call(updates, 'is_available')) {
      if (typeof updates.is_available !== 'boolean') {
        return res.status(400).json({ error: 'is_available must be a boolean.' });
      }
      updates.is_available = updates.is_available ? 1 : 0;
      updates.availability_status = updates.is_available ? 'unknown' : 'unavailable';
    }
    const updated = await db.updateNode(id, updates);
    if (!updated) {
      return res.status(404).json({ error: 'Node not found.' });
    }
    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: 'Failed to update node.' });
  }
};

exports.deleteNode = async (req, res) => {
  try {
    const { id } = req.params;
    const deleted = await db.deleteNode(id);
    if (!deleted) return res.status(404).json({ error: 'Node not found.' });
    res.json({ success: true, message: `Node ${id} and connected edges deleted.` });
  } catch (error) {
    res.status(500).json({ error: 'Failed to delete node.' });
  }
};

exports.createEdge = async (req, res) => {
  try {
    const { source_node_id, target_node_id, weight, type, bidirectional = true } = req.body;
    if (!source_node_id || !target_node_id || weight === undefined) {
      return res.status(400).json({ error: 'Missing source_node_id, target_node_id, or weight.' });
    }
    const numericWeight = Number(weight);
    const validTypes = new Set(['corridor', 'staircase', 'lift', 'ramp']);
    if (source_node_id === target_node_id || !Number.isFinite(numericWeight) || numericWeight <= 0) {
      return res.status(400).json({ error: 'Path endpoints must differ and weight must be a positive number.' });
    }
    if (type && !validTypes.has(type)) {
      return res.status(400).json({ error: 'Invalid path edge type.' });
    }
    if (typeof bidirectional !== 'boolean') {
      return res.status(400).json({ error: 'bidirectional must be a boolean.' });
    }
    const [sourceNode, targetNode] = await Promise.all([
      db.getNodeById(source_node_id),
      db.getNodeById(target_node_id)
    ]);
    if (!sourceNode || !targetNode) {
      return res.status(400).json({ error: 'Both path endpoints must be existing campus locations.' });
    }

    const newEdge = {
      id: `edge-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      source_node_id,
      target_node_id,
      weight: numericWeight,
      type: type || 'corridor',
      bidirectional: bidirectional ? 1 : 0
    };

    const saved = await db.createEdge(newEdge);
    awsService.logMetric('AdminEdgeCreated', 1, 'Count');
    res.status(201).json(saved);
  } catch (error) {
    res.status(500).json({ error: 'Failed to create edge.' });
  }
};

exports.updateEdge = async (req, res) => {
  try {
    const { id } = req.params;
    const body = req.body || {};
    const updates = {};
    if (body.is_blocked !== undefined) {
      if (typeof body.is_blocked !== 'boolean') return res.status(400).json({ error: 'is_blocked must be a boolean.' });
      updates.is_blocked = body.is_blocked ? 1 : 0;
    }
    if (body.weight !== undefined) {
      const weight = Number(body.weight);
      if (!Number.isFinite(weight) || weight <= 0) return res.status(400).json({ error: 'Edge weight must be a positive number.' });
      updates.weight = weight;
    }
    if (body.type !== undefined) {
      if (!new Set(['corridor', 'staircase', 'lift', 'ramp']).has(body.type)) return res.status(400).json({ error: 'Invalid path edge type.' });
      updates.type = body.type;
    }
    if (body.bidirectional !== undefined) {
      if (typeof body.bidirectional !== 'boolean') return res.status(400).json({ error: 'bidirectional must be a boolean.' });
      updates.bidirectional = body.bidirectional ? 1 : 0;
    }
    const sourceId = body.source_node_id;
    const targetId = body.target_node_id;
    if (sourceId !== undefined || targetId !== undefined) {
      const [edge] = (await db.getEdges()).filter(candidate => candidate.id === id);
      if (!edge) return res.status(404).json({ error: 'Path edge not found.' });
      const nextSource = sourceId ?? edge.source_node_id;
      const nextTarget = targetId ?? edge.target_node_id;
      if (typeof nextSource !== 'string' || typeof nextTarget !== 'string' || nextSource === nextTarget) {
        return res.status(400).json({ error: 'Path endpoints must be different existing campus locations.' });
      }
      const [sourceNode, targetNode] = await Promise.all([db.getNodeById(nextSource), db.getNodeById(nextTarget)]);
      if (!sourceNode || !targetNode) return res.status(400).json({ error: 'Both path endpoints must be existing campus locations.' });
      updates.source_node_id = nextSource;
      updates.target_node_id = nextTarget;
    }
    if (Object.keys(updates).length === 0) return res.status(400).json({ error: 'Provide at least one valid edge field.' });

    const updated = await db.updateEdge(id, updates);
    if (!updated) return res.status(404).json({ error: 'Path edge not found.' });

    if (updates.is_blocked !== undefined) {
      awsService.logMetric(updates.is_blocked ? 'AdminPathBlocked' : 'AdminPathUnblocked', 1, 'Count');
    }
    return res.json(updated);
  } catch (error) {
    console.error('Update edge status error:', error);
    return res.status(500).json({ error: 'Failed to update path status.' });
  }
};

exports.updateBlockAvailability = async (req, res) => {
  try {
    const { id } = req.params;
    const { is_available } = req.body || {};
    if (typeof is_available !== 'boolean') {
      return res.status(400).json({ error: 'is_available must be a boolean.' });
    }

    const updatedNodes = await db.updateBlockAvailability(id, is_available);
    if (updatedNodes === 0) return res.status(404).json({ error: 'No campus locations found for this building.' });
    awsService.logMetric(is_available ? 'AdminBuildingReopened' : 'AdminBuildingUnavailable', 1, 'Count');
    return res.json({ success: true, block_id: id, is_available, updatedNodes });
  } catch (error) {
    console.error('Update building availability error:', error);
    return res.status(500).json({ error: 'Failed to update building availability.' });
  }
};

exports.deleteEdge = async (req, res) => {
  try {
    const { id } = req.params;
    const deleted = await db.deleteEdge(id);
    if (!deleted) return res.status(404).json({ error: 'Path edge not found.' });
    res.json({ success: true, message: `Edge ${id} deleted.` });
  } catch (error) {
    res.status(500).json({ error: 'Failed to delete edge.' });
  }
};

exports.uploadFloorPlan = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No floor plan file uploaded.' });
    }

    const { floorId } = req.body;
    if (!floorId) {
      return res.status(400).json({ error: 'A floor ID is required.' });
    }
    const floor = await db.getFloorById(floorId);
    if (!floor) {
      return res.status(400).json({ error: 'The selected floor does not exist.' });
    }
    const uploadResult = await awsService.uploadFloorPlan(req.file.buffer, req.file.originalname, req.file.mimetype);
    const floorUpdates = uploadResult.storage === 's3'
      ? { map_image_url: '', map_image_key: uploadResult.key }
      : { map_image_url: uploadResult.url, map_image_key: null };
    const updatedFloor = await db.updateFloor(floorId, floorUpdates);
    if (!updatedFloor) {
      throw new Error('The floor plan was stored, but the selected floor could not be updated.');
    }

    res.json({
      success: true,
      file: uploadResult,
      floor: { ...updatedFloor, map_image_url: uploadResult.url },
      message: uploadResult.storage === 's3'
        ? 'Floor plan successfully uploaded to AWS S3.'
        : 'Floor plan stored locally because S3 is unavailable or not configured.'
    });
  } catch (error) {
    console.error('Floor plan upload error:', error);
    res.status(500).json({ error: error.message || 'Failed to upload floor plan.' });
  }
};

exports.getStats = async (req, res) => {
  try {
    const stats = await db.getAnalyticsSummary();
    res.json(stats);
  } catch (error) {
    res.status(500).json({ error: 'Failed to retrieve stats.' });
  }
};
