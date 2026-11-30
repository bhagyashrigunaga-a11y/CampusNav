import React, { useState, useEffect, useRef } from 'react';
import { 
  MapPin, 
  GitFork, 
  Upload, 
  BarChart3, 
  Building2,
  ShieldCheck,
  Plus, 
  Trash2, 
  QrCode,
  Pencil,
  Users,
  PhoneCall
} from 'lucide-react';
import { 
  adminCreateNode, 
  adminUpdateNode,
  adminUploadFloorPlan,
  adminDeleteNode, 
  adminCreateEdge, 
  adminUpdateEdge,
  adminUpdateEdgeStatus,
  adminUpdateBlockAvailability,
  adminDeleteEdge, 
  adminGetStats,
  adminCreateBlock,
  adminUpdateBlock,
  adminDeleteBlock,
  adminCreateFloor,
  adminUpdateFloor,
  adminDeleteFloor,
  adminListQrLocations,
  adminCreateQrLocation,
  adminUpdateQrLocation,
  adminDeleteQrLocation,
  adminCreateFaculty,
  adminUpdateFaculty,
  adminDeleteFaculty,
  adminListEmergencyHotlines,
  adminCreateEmergencyHotline,
  adminUpdateEmergencyHotline,
  adminDeleteEmergencyHotline,
  validateFloorPlanFile,
  fetchFaculty
} from '../services/api';

export default function AdminDashboard({
  blocks = [],
  floors = [],
  nodes = [],
  edges = [],
  currentFloorId,
  onRefreshData
}) {
  const [activeTab, setActiveTab] = useState('nodes');
  const [stats, setStats] = useState(null);
  const [message, setMessage] = useState(null);
  const [selectedFloorPlan, setSelectedFloorPlan] = useState(null);
  const [uploadingFloorPlan, setUploadingFloorPlan] = useState(false);
  const [uploadFloorId, setUploadFloorId] = useState('');
  const floorPlanInputRef = useRef(null);
  const [editingNodeId, setEditingNodeId] = useState(null);
  const [editingEdgeId, setEditingEdgeId] = useState(null);
  const [editingBlockId, setEditingBlockId] = useState(null);
  const [editingFloorId, setEditingFloorId] = useState(null);
  const [qrLocations, setQrLocations] = useState([]);
  const [editingQrId, setEditingQrId] = useState(null);
  const [qrForm, setQrForm] = useState({
    location_type: 'node',
    location_id: '',
    node_id: '',
    label: ''
  });
  const [blockForm, setBlockForm] = useState({ name: '', code: '', description: '' });
  const [floorForm, setFloorForm] = useState({
    block_id: '',
    floor_number: 0,
    name: '',
    width: 1000,
    height: 650
  });
  const [facultyRecords, setFacultyRecords] = useState([]);
  const [editingFacultyId, setEditingFacultyId] = useState(null);
  const [facultyForm, setFacultyForm] = useState({
    name: '',
    department: '',
    designation: '',
    cabin: '',
    room_no: '',
    floor: '',
    office_node_id: ''
  });
  const [exitBlockId, setExitBlockId] = useState('');
  const [exitFloorId, setExitFloorId] = useState('');
  const [exitNodeId, setExitNodeId] = useState('');
  const [exitName, setExitName] = useState('');
  const [exitDescription, setExitDescription] = useState('');
  const [exitAssemblyZone, setExitAssemblyZone] = useState('');
  const [emergencyHotlines, setEmergencyHotlines] = useState([]);
  const [hotlineLoadError, setHotlineLoadError] = useState('');
  const [editingHotlineId, setEditingHotlineId] = useState(null);
  const [hotlineForm, setHotlineForm] = useState({ name: '', phone: '', description: '', is_active: true });

  // Form states for adding node
  const [nodeForm, setNodeForm] = useState({
    name: '',
    code: '',
    floor_id: currentFloorId || 'floor-g',
    block_id: 'block-c',
    x: 500,
    y: 325,
    type: 'room',
    facility_type: '',
    description: '',
    is_accessible: true
  });

  // Form states for adding edge
  const [edgeForm, setEdgeForm] = useState({
    source_node_id: '',
    target_node_id: '',
    weight: 15,
    type: 'corridor',
    bidirectional: true
  });

  useEffect(() => {
    loadStats();
    loadFaculty();
    loadQrLocations();
    loadEmergencyHotlines();
  }, []);

  useEffect(() => {
    const selectedBlockHasFloors = floors.some(floor => floor.block_id === exitBlockId);
    if (!selectedBlockHasFloors) {
      const nextBlock = blocks.find(block => floors.some(floor => floor.block_id === block.id));
      const nextFloor = floors.find(floor => floor.block_id === nextBlock?.id);
      setExitBlockId(nextBlock?.id || '');
      setExitFloorId(nextFloor?.id || '');
      setExitNodeId('');
      setExitName('');
      setExitDescription('');
      setExitAssemblyZone('');
      return;
    }

    if (!floors.some(floor => floor.id === exitFloorId && floor.block_id === exitBlockId)) {
      setExitFloorId(floors.find(floor => floor.block_id === exitBlockId)?.id || '');
      setExitNodeId('');
      setExitName('');
      setExitDescription('');
      setExitAssemblyZone('');
    }
  }, [blocks, floors, exitBlockId, exitFloorId]);

  const loadStats = async () => {
    try {
      const data = await adminGetStats();
      setStats(data);
    } catch (err) {
      console.error('Failed to load stats', err);
    }
  };

  const loadEmergencyHotlines = async () => {
    try {
      setEmergencyHotlines(await adminListEmergencyHotlines());
      setHotlineLoadError('');
    } catch (error) {
      setHotlineLoadError(error.message || 'Failed to load emergency hotlines.');
    }
  };

  const resetBlockForm = () => {
    setEditingBlockId(null);
    setBlockForm({ name: '', code: '', description: '' });
  };

  const handleSaveBlock = async (event) => {
    event.preventDefault();
    try {
      if (editingBlockId) {
        await adminUpdateBlock(editingBlockId, blockForm);
        setMessage({ type: 'success', text: 'Campus block updated.' });
      } else {
        await adminCreateBlock(blockForm);
        setMessage({ type: 'success', text: 'Campus block created.' });
      }
      resetBlockForm();
      await onRefreshData?.();
    } catch (error) {
      setMessage({ type: 'error', text: error.message || 'Failed to save campus block.' });
    }
  };

  const handleDeleteBlock = async (block) => {
    if (!confirm(`Delete "${block.name}" and all of its floors, locations, and connected paths? This cannot be undone.`)) return;
    try {
      await adminDeleteBlock(block.id);
      setMessage({ type: 'success', text: `Deleted ${block.name} and its dependent campus records.` });
      await onRefreshData?.();
      await loadQrLocations();
    } catch (error) {
      setMessage({ type: 'error', text: error.message || 'Failed to delete campus block.' });
    }
  };

  const resetFloorForm = () => {
    setEditingFloorId(null);
    setFloorForm({ block_id: blocks[0]?.id || '', floor_number: 0, name: '', width: 1000, height: 650 });
  };

  const handleSaveFloor = async (event) => {
    event.preventDefault();
    try {
      const data = {
        ...floorForm,
        floor_number: Number(floorForm.floor_number),
        width: Number(floorForm.width),
        height: Number(floorForm.height)
      };
      if (editingFloorId) {
        await adminUpdateFloor(editingFloorId, data);
        setMessage({ type: 'success', text: 'Floor updated.' });
      } else {
        await adminCreateFloor(data);
        setMessage({ type: 'success', text: 'Floor created.' });
      }
      resetFloorForm();
      await onRefreshData?.();
    } catch (error) {
      setMessage({ type: 'error', text: error.message || 'Failed to save floor.' });
    }
  };

  const handleDeleteFloor = async (floor) => {
    if (!confirm(`Delete "${floor.name}" and all locations and paths on it? This cannot be undone.`)) return;
    try {
      await adminDeleteFloor(floor.id);
      setMessage({ type: 'success', text: `Deleted ${floor.name} and its dependent locations.` });
      await onRefreshData?.();
      await loadQrLocations();
    } catch (error) {
      setMessage({ type: 'error', text: error.message || 'Failed to delete floor.' });
    }
  };

  const loadFaculty = async () => {
    try {
      setFacultyRecords(await fetchFaculty());
    } catch (err) {
      setMessage({ type: 'error', text: err.message || 'Failed to load faculty records.' });
    }
  };

  const loadQrLocations = async () => {
    try {
      setQrLocations(await adminListQrLocations());
    } catch (error) {
      setMessage({ type: 'error', text: error.message || 'Failed to load QR location records. Check that migration 004 is applied.' });
    }
  };

  const resetQrForm = () => {
    setEditingQrId(null);
    setQrForm({ location_type: 'node', location_id: '', node_id: '', label: '' });
  };

  const handleSaveQrLocation = async (event) => {
    event.preventDefault();
    try {
      if (editingQrId) {
        await adminUpdateQrLocation(editingQrId, qrForm);
        setMessage({ type: 'success', text: 'QR location record updated.' });
      } else {
        await adminCreateQrLocation(qrForm);
        setMessage({ type: 'success', text: 'QR location record created.' });
      }
      resetQrForm();
      await loadQrLocations();
    } catch (error) {
      setMessage({ type: 'error', text: error.message || 'Failed to save QR location record.' });
    }
  };

  const handleDeleteQrLocation = async (record) => {
    if (!confirm(`Delete the QR location record "${record.label}"? Existing printed codes will stop working.`)) return;
    try {
      await adminDeleteQrLocation(record.id);
      setMessage({ type: 'success', text: 'QR location record deleted. Any printed code for it is no longer valid.' });
      await loadQrLocations();
    } catch (error) {
      setMessage({ type: 'error', text: error.message || 'Failed to delete QR location record.' });
    }
  };

  const handleSaveFaculty = async (event) => {
    event.preventDefault();
    try {
      const data = { ...facultyForm, office_node_id: facultyForm.office_node_id || null };
      if (editingFacultyId) {
        await adminUpdateFaculty(editingFacultyId, data);
        setMessage({ type: 'success', text: 'Faculty record updated.' });
      } else {
        await adminCreateFaculty(data);
        setMessage({ type: 'success', text: 'Faculty record added.' });
      }
      setEditingFacultyId(null);
      setFacultyForm({ name: '', department: '', designation: '', cabin: '', room_no: '', floor: '', office_node_id: '' });
      await loadFaculty();
    } catch (err) {
      setMessage({ type: 'error', text: err.message || 'Failed to save faculty record.' });
    }
  };

  const handleEditFaculty = (person) => {
    setEditingFacultyId(person.id);
    setFacultyForm({
      name: person.name,
      department: person.department,
      designation: person.designation,
      cabin: person.cabin || '',
      room_no: person.room_no || '',
      floor: person.floor || '',
      office_node_id: person.office_node_id || ''
    });
  };

  const handleDeleteFaculty = async (person) => {
    if (!confirm(`Delete faculty record for "${person.name}"?`)) return;
    try {
      await adminDeleteFaculty(person.id);
      setMessage({ type: 'success', text: 'Faculty record deleted.' });
      await loadFaculty();
    } catch (err) {
      setMessage({ type: 'error', text: err.message || 'Failed to delete faculty record.' });
    }
  };

  const handleAddNode = async (e) => {
    e.preventDefault();
    try {
      const nodeData = {
        ...nodeForm,
        x: Number(nodeForm.x),
        y: Number(nodeForm.y)
      };
      if (editingNodeId) {
        await adminUpdateNode(editingNodeId, nodeData);
        setMessage({ type: 'success', text: `Location "${nodeForm.name}" updated successfully.` });
        setEditingNodeId(null);
      } else {
        await adminCreateNode(nodeData);
        setMessage({ type: 'success', text: `Node "${nodeForm.name}" created successfully!` });
      }
      setNodeForm({ ...nodeForm, name: '', code: '', description: '' });
      if (onRefreshData) await onRefreshData();
      loadStats();
    } catch (err) {
      setMessage({ type: 'error', text: err.message || 'Failed to create node.' });
    }
  };

  const handleEditNode = (node) => {
    setEditingNodeId(node.id);
    setNodeForm({
      name: node.name || '',
      code: node.code || '',
      floor_id: node.floor_id,
      block_id: node.block_id,
      x: node.x,
      y: node.y,
      type: node.type || 'room',
      facility_type: node.facility_type || '',
      description: node.description || '',
      is_accessible: Boolean(node.is_accessible)
    });
  };

  const handleCancelEdit = () => {
    setEditingNodeId(null);
    setNodeForm({ ...nodeForm, name: '', code: '', description: '' });
  };

  const handleSaveEmergencyExit = async (event) => {
    event.preventDefault();
    const selectedNode = nodes.find(node =>
      node.id === exitNodeId &&
      node.block_id === exitBlockId &&
      node.floor_id === exitFloorId
    );
    if (!selectedNode) {
      setMessage({ type: 'error', text: 'Select an existing node on the chosen block and floor.' });
      return;
    }
    if (!exitName.trim()) {
      setMessage({ type: 'error', text: 'Enter the campus-verified emergency-exit name.' });
      return;
    }
    if (!confirm(`Mark the existing node "${selectedNode.name}" as a campus-verified emergency exit?`)) return;

    try {
      await adminUpdateNode(selectedNode.id, {
        name: exitName.trim(),
        description: exitDescription.trim(),
        assembly_zone: exitAssemblyZone.trim() || null,
        facility_type: 'emergency_exit'
      });
      setMessage({ type: 'success', text: `"${exitName.trim()}" is now a verified emergency exit.` });
      await onRefreshData?.();
    } catch (error) {
      setMessage({ type: 'error', text: error.message || 'Failed to save the verified emergency exit.' });
    }
  };

  const handleRemoveEmergencyExit = async (node) => {
    if (!confirm(`Remove emergency-exit status from "${node.name}"? The campus node and its paths will remain.`)) return;
    try {
      await adminUpdateNode(node.id, { facility_type: null });
      setMessage({ type: 'success', text: `Emergency-exit status removed from "${node.name}".` });
      await onRefreshData?.();
    } catch (error) {
      setMessage({ type: 'error', text: error.message || 'Failed to remove emergency-exit status.' });
    }
  };

  const resetHotlineForm = () => {
    setEditingHotlineId(null);
    setHotlineForm({ name: '', phone: '', description: '', is_active: true });
  };

  const handleSaveHotline = async (event) => {
    event.preventDefault();
    try {
      if (editingHotlineId) {
        await adminUpdateEmergencyHotline(editingHotlineId, hotlineForm);
        setMessage({ type: 'success', text: 'Emergency hotline updated.' });
      } else {
        await adminCreateEmergencyHotline(hotlineForm);
        setMessage({ type: 'success', text: 'Emergency hotline added.' });
      }
      resetHotlineForm();
      await loadEmergencyHotlines();
    } catch (error) {
      setMessage({ type: 'error', text: error.message || 'Failed to save emergency hotline.' });
    }
  };

  const handleEditHotline = (hotline) => {
    setEditingHotlineId(hotline.id);
    setHotlineForm({
      name: hotline.name || '',
      phone: hotline.phone || '',
      description: hotline.description || '',
      is_active: Boolean(hotline.is_active)
    });
  };

  const handleToggleHotline = async (hotline) => {
    try {
      await adminUpdateEmergencyHotline(hotline.id, { is_active: !Boolean(hotline.is_active) });
      await loadEmergencyHotlines();
      setMessage({ type: 'success', text: `${hotline.name} ${hotline.is_active ? 'deactivated' : 'activated'}.` });
    } catch (error) {
      setMessage({ type: 'error', text: error.message || 'Failed to update hotline status.' });
    }
  };

  const handleDeleteHotline = async (hotline) => {
    if (!confirm(`Delete the hotline entry "${hotline.name}"?`)) return;
    try {
      await adminDeleteEmergencyHotline(hotline.id);
      setMessage({ type: 'success', text: `Deleted hotline "${hotline.name}".` });
      if (editingHotlineId === hotline.id) resetHotlineForm();
      await loadEmergencyHotlines();
    } catch (error) {
      setMessage({ type: 'error', text: error.message || 'Failed to delete emergency hotline.' });
    }
  };

  const handleDeleteNode = async (id, name) => {
    if (!confirm(`Are you sure you want to delete "${name}" and its edges?`)) return;
    try {
      await adminDeleteNode(id);
      setMessage({ type: 'success', text: `Deleted "${name}".` });
      if (onRefreshData) onRefreshData();
      await loadQrLocations();
      loadStats();
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    }
  };

  const handleAddEdge = async (e) => {
    e.preventDefault();
    if (!edgeForm.source_node_id || !edgeForm.target_node_id) {
      alert('Please select both source and target nodes.');
      return;
    }
    try {
      if (editingEdgeId) {
        await adminUpdateEdge(editingEdgeId, edgeForm);
        setMessage({ type: 'success', text: 'Path edge updated.' });
        setEditingEdgeId(null);
      } else {
        await adminCreateEdge(edgeForm);
        setMessage({ type: 'success', text: 'Edge pathway successfully created!' });
      }
      setEdgeForm({ source_node_id: '', target_node_id: '', weight: 15, type: 'corridor', bidirectional: true });
      if (onRefreshData) onRefreshData();
      loadStats();
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    }
  };

  const handleEditEdge = (edge) => {
    setEditingEdgeId(edge.id);
    setEdgeForm({
      source_node_id: edge.source_node_id,
      target_node_id: edge.target_node_id,
      weight: Number(edge.weight),
      type: edge.type || 'corridor',
      bidirectional: edge.bidirectional !== false && edge.bidirectional !== 0 && edge.bidirectional !== '0'
    });
  };

  const handleDeleteEdge = async (id) => {
    if (!confirm('Delete this path edge?')) return;
    try {
      await adminDeleteEdge(id);
      setMessage({ type: 'success', text: 'Edge removed.' });
      if (onRefreshData) onRefreshData();
      loadStats();
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    }
  };

  const handleToggleEdgeBlocked = async (edge) => {
    const isBlocked = !(edge.is_blocked === true || edge.is_blocked === 1 || edge.is_blocked === '1');
    try {
      await adminUpdateEdgeStatus(edge.id, isBlocked);
      setMessage({ type: 'success', text: isBlocked ? 'Path blocked; future routes will avoid it.' : 'Path reopened.' });
      if (onRefreshData) await onRefreshData();
    } catch (err) {
      setMessage({ type: 'error', text: err.message || 'Failed to update path status.' });
    }
  };

  const handleNodeStatusChange = async (node, status) => {
    try {
      await adminUpdateNode(node.id, { availability_status: status });
      setMessage({ type: 'success', text: `${node.name} status updated to ${status}.` });
      if (onRefreshData) await onRefreshData();
    } catch (err) {
      setMessage({ type: 'error', text: err.message || 'Failed to update classroom status.' });
    }
  };

  const handleToggleBlockAvailability = async (blockId, currentlyUnavailable) => {
    const isAvailable = currentlyUnavailable;
    try {
      const result = await adminUpdateBlockAvailability(blockId, isAvailable);
      setMessage({
        type: 'success',
        text: `${blockId} ${isAvailable ? 'reopened' : 'marked unavailable'} (${result.updatedNodes} locations updated).`
      });
      if (onRefreshData) await onRefreshData();
    } catch (err) {
      setMessage({ type: 'error', text: err.message || 'Failed to update building availability.' });
    }
  };

  const handleFloorPlanSelection = (event) => {
    const file = event.target.files?.[0] || null;
    setSelectedFloorPlan(null);
    if (!file) return;

    try {
      validateFloorPlanFile(file);
      setSelectedFloorPlan(file);
      setMessage(null);
    } catch (error) {
      event.target.value = '';
      setMessage({ type: 'error', text: error.message });
    }
  };

  const handleFloorPlanUpload = async () => {
    const floorId = uploadFloorId || currentFloorId || floors[0]?.id;

    if (!selectedFloorPlan) {
      setMessage({ type: 'error', text: 'Please select a floor plan file.' });
      return;
    }

    if (!floorId) {
      setMessage({ type: 'error', text: 'Please select a floor.' });
      return;
    }

    setUploadingFloorPlan(true);

    try {
      const result = await adminUploadFloorPlan(selectedFloorPlan, floorId);
      setMessage({
        type: 'success',
        text: result.message || 'Floor plan uploaded successfully!'
      });
      setSelectedFloorPlan(null);
      setUploadFloorId('');
      if (floorPlanInputRef.current) floorPlanInputRef.current.value = '';

      if (onRefreshData) await onRefreshData();
    } catch (error) {
      setMessage({
        type: 'error',
        text: error.message || 'Floor plan upload failed.'
      });
    } finally {
      setUploadingFloorPlan(false);
    }
  };

  const exitFloors = floors.filter(floor => floor.block_id === exitBlockId);
  const exitNodes = nodes.filter(node =>
    node.block_id === exitBlockId && node.floor_id === exitFloorId
  );
  const verifiedEmergencyExits = nodes.filter(node => node.facility_type === 'emergency_exit');

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-lg p-6 space-y-6">
      
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100">
        <div>
          <div className="flex items-center space-x-2">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-purple-100 text-purple-800 border border-purple-200">
              Admin Portal
            </span>
            <h2 className="text-lg font-bold text-slate-900">Campus Graph & Facility Manager</h2>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage rooms, corridors, staircases, lifts, and AWS S3 floor-plan assets without code changes.
          </p>
        </div>

      </div>

      {/* Status Alert */}
      {message && (
        <div className={`p-3 rounded-xl text-xs flex items-center justify-between ${
          message.type === 'success' 
            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' 
            : 'bg-rose-50 text-rose-800 border border-rose-200'
        }`}>
          <span>{message.text}</span>
          <button onClick={() => setMessage(null)} className="font-bold ml-2">✕</button>
        </div>
      )}

      {/* Tabs */}
      <div className="flex space-x-2 overflow-x-auto border-b border-slate-200 text-xs font-semibold">
        <button
          onClick={() => setActiveTab('buildings')}
          className={`flex shrink-0 items-center space-x-1.5 border-b-2 px-3 pb-2.5 transition-all ${
            activeTab === 'buildings'
              ? 'border-indigo-600 text-indigo-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Building2 className="h-4 w-4" />
          <span>Blocks & Floors</span>
        </button>
        <button
          onClick={() => setActiveTab('qr')}
          className={`flex shrink-0 items-center space-x-1.5 border-b-2 px-3 pb-2.5 transition-all ${
            activeTab === 'qr'
              ? 'border-emerald-600 text-emerald-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <QrCode className="h-4 w-4" />
          <span>QR locations ({qrLocations.length})</span>
        </button>
        <button
          onClick={() => setActiveTab('nodes')}
          className={`pb-2.5 px-3 flex items-center space-x-1.5 border-b-2 transition-all ${
            activeTab === 'nodes'
              ? 'border-sky-600 text-sky-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <MapPin className="w-4 h-4" />
          <span>Rooms & Nodes ({nodes.length})</span>
        </button>
        <button
          onClick={() => setActiveTab('emergency-exits')}
          className={`flex shrink-0 items-center space-x-1.5 border-b-2 px-3 pb-2.5 transition-all ${
            activeTab === 'emergency-exits'
              ? 'border-rose-600 text-rose-700'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <ShieldCheck className="h-4 w-4" />
          <span>Emergency exits ({verifiedEmergencyExits.length})</span>
        </button>
        <button
          onClick={() => setActiveTab('emergency-hotlines')}
          className={`flex shrink-0 items-center space-x-1.5 border-b-2 px-3 pb-2.5 transition-all ${
            activeTab === 'emergency-hotlines'
              ? 'border-rose-600 text-rose-700'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <PhoneCall className="h-4 w-4" />
          <span>Emergency hotlines ({emergencyHotlines.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('edges')}
          className={`pb-2.5 px-3 flex items-center space-x-1.5 border-b-2 transition-all ${
            activeTab === 'edges'
              ? 'border-sky-600 text-sky-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <GitFork className="w-4 h-4" />
          <span>Paths & Edges ({edges.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('faculty')}
          className={`pb-2.5 px-3 flex items-center space-x-1.5 border-b-2 transition-all ${
            activeTab === 'faculty'
              ? 'border-indigo-600 text-indigo-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>Faculty ({facultyRecords.length})</span>
        </button>
        <button
          onClick={() => setActiveTab('upload')}
          className={`pb-2.5 px-3 flex items-center space-x-1.5 border-b-2 transition-all ${
            activeTab === 'upload'
              ? 'border-emerald-600 text-emerald-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Upload className="w-4 h-4" />
          <span>Upload Floor Plan</span>
        </button>
        <button
          onClick={() => setActiveTab('analytics')}
          className={`pb-2.5 px-3 flex items-center space-x-1.5 border-b-2 transition-all ${
            activeTab === 'analytics'
              ? 'border-sky-600 text-sky-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <BarChart3 className="w-4 h-4" />
          <span>CloudWatch & Analytics</span>
        </button>
      </div>

      {activeTab === 'qr' && (
        <div className="space-y-5">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900">
            Create a distinct QR label for a verified building, floor, or graph node. For building/floor labels, link the code to a real routable node on that building or floor; install the printed label at that matching physical location.
          </div>
          <form onSubmit={handleSaveQrLocation} className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className="text-xs font-semibold text-slate-600">
              QR represents
              <select
                value={qrForm.location_type}
                onChange={event => setQrForm({ location_type: event.target.value, location_id: '', node_id: '', label: qrForm.label })}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
              >
                <option value="block">Building / block</option>
                <option value="floor">Floor</option>
                <option value="node">Room / facility / node</option>
              </select>
            </label>
            <label className="text-xs font-semibold text-slate-600">
              Location
              <select
                required
                value={qrForm.location_id}
                onChange={event => setQrForm({
                  ...qrForm,
                  location_id: event.target.value,
                  node_id: qrForm.location_type === 'node' ? event.target.value : ''
                })}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
              >
                <option value="">Select a {qrForm.location_type}</option>
                {(qrForm.location_type === 'block' ? blocks : qrForm.location_type === 'floor' ? floors : nodes).map(location => (
                  <option key={location.id} value={location.id}>{location.name} ({location.id})</option>
                ))}
              </select>
            </label>
            <label className="text-xs font-semibold text-slate-600">
              Route node
              <select
                required
                value={qrForm.node_id}
                onChange={event => setQrForm({ ...qrForm, node_id: event.target.value })}
                disabled={qrForm.location_type === 'node'}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 disabled:bg-slate-100"
              >
                <option value="">Select the precise graph location</option>
                {nodes.filter(node =>
                  qrForm.location_type === 'block'
                    ? node.block_id === qrForm.location_id
                    : qrForm.location_type === 'floor'
                      ? node.floor_id === qrForm.location_id
                      : node.id === qrForm.location_id
                ).map(node => <option key={node.id} value={node.id}>{node.name} ({node.id})</option>)}
              </select>
            </label>
            <label className="text-xs font-semibold text-slate-600">
              Printed label
              <input required value={qrForm.label} onChange={event => setQrForm({ ...qrForm, label: event.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" placeholder="e.g. C Block main entrance" />
            </label>
            <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-4">
              <button type="submit" className="min-h-10 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500">
                {editingQrId ? 'Save QR record' : 'Create QR record'}
              </button>
              {editingQrId && <button type="button" onClick={resetQrForm} className="min-h-10 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold">Cancel</button>}
            </div>
          </form>

          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full min-w-[700px] text-left text-xs text-slate-700">
              <thead className="bg-slate-100 text-[10px] font-bold uppercase"><tr><th className="p-3">Label</th><th className="p-3">Location</th><th className="p-3">Route node</th><th className="p-3">Actions</th></tr></thead>
              <tbody className="divide-y divide-slate-200">
                {qrLocations.map(record => (
                  <tr key={record.id}>
                    <td className="p-3 font-semibold">{record.label}</td>
                    <td className="p-3 capitalize">{record.location_type}: {record.location_id}</td>
                    <td className="p-3">{record.node_name || record.node_id}</td>
                    <td className="p-3">
                      <button type="button" onClick={() => window.open(`/api/qr-locations/${encodeURIComponent(record.id)}/qr`, '_blank', 'noopener,noreferrer')} className="min-h-9 rounded-lg border border-sky-200 px-2 py-1 text-[10px] font-semibold text-sky-800 hover:bg-sky-50">Open PNG</button>
                      <button type="button" onClick={() => { setEditingQrId(record.id); setQrForm({ location_type: record.location_type, location_id: record.location_id, node_id: record.node_id, label: record.label }); }} aria-label={`Edit ${record.label}`} className="rounded p-2 text-indigo-700 hover:bg-indigo-50"><Pencil className="h-4 w-4" /></button>
                      <button type="button" onClick={() => handleDeleteQrLocation(record)} aria-label={`Delete ${record.label}`} className="rounded p-2 text-rose-700 hover:bg-rose-50"><Trash2 className="h-4 w-4" /></button>
                    </td>
                  </tr>
                ))}
                {qrLocations.length === 0 && <tr><td colSpan="4" className="p-4 text-center text-slate-500">No managed QR records have been created.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'emergency-exits' && (
        <div className="space-y-5">
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-900">
            Select an existing campus graph node that Campus Safety has confirmed is an emergency exit. This only updates that node's name, description, and facility type; it does not create coordinates or graph paths.
          </div>

          <form onSubmit={handleSaveEmergencyExit} className="space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-800">
              <ShieldCheck className="h-4 w-4 text-rose-700" />
              Configure verified emergency exit
            </h3>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <label className="text-xs font-semibold text-slate-600">
                Campus block
                <select
                  required
                  value={exitBlockId}
                  onChange={event => {
                    const blockId = event.target.value;
                    const firstFloor = floors.find(floor => floor.block_id === blockId);
                    setExitBlockId(blockId);
                    setExitFloorId(firstFloor?.id || '');
                    setExitNodeId('');
                    setExitName('');
                    setExitDescription('');
                    setExitAssemblyZone('');
                  }}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                >
                  <option value="">Select a block</option>
                  {blocks.filter(block => floors.some(floor => floor.block_id === block.id)).map(block => (
                    <option key={block.id} value={block.id}>{block.name}</option>
                  ))}
                </select>
              </label>
              <label className="text-xs font-semibold text-slate-600">
                Floor
                <select
                  required
                  value={exitFloorId}
                  onChange={event => {
                    setExitFloorId(event.target.value);
                    setExitNodeId('');
                    setExitName('');
                    setExitDescription('');
                    setExitAssemblyZone('');
                  }}
                  disabled={!exitFloors.length}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 disabled:bg-slate-100"
                >
                  <option value="">Select a floor</option>
                  {exitFloors.map(floor => (
                    <option key={floor.id} value={floor.id}>{floor.name}</option>
                  ))}
                </select>
              </label>
              <label className="text-xs font-semibold text-slate-600">
                Existing navigation node
                <select
                  required
                  value={exitNodeId}
                  onChange={event => {
                    const node = exitNodes.find(item => item.id === event.target.value);
                    setExitNodeId(node?.id || '');
                    setExitName(node?.name || '');
                    setExitDescription(node?.description || '');
                    setExitAssemblyZone(node?.assembly_zone || '');
                  }}
                  disabled={!exitNodes.length}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 disabled:bg-slate-100"
                >
                  <option value="">Select an existing node</option>
                  {exitNodes.map(node => (
                    <option key={node.id} value={node.id}>
                      {node.name}{node.facility_type === 'emergency_exit' ? ' · verified exit' : ''}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs font-semibold text-slate-600">
                Verified exit name
                <input
                  required
                  value={exitName}
                  onChange={event => setExitName(event.target.value)}
                  maxLength={100}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                  placeholder="Name shown to people evacuating"
                />
              </label>
              <label className="text-xs font-semibold text-slate-600 sm:col-span-2">
                Description / safety instructions
                <textarea
                  value={exitDescription}
                  onChange={event => setExitDescription(event.target.value)}
                  maxLength={2000}
                  rows={2}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                  placeholder="Optional campus-verified instructions for reaching this exit"
                />
              </label>
              <label className="text-xs font-semibold text-slate-600">
                Verified assembly zone
                <input
                  value={exitAssemblyZone}
                  onChange={event => setExitAssemblyZone(event.target.value)}
                  maxLength={150}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                  placeholder="Only enter a Campus Safety-confirmed zone"
                />
              </label>
            </div>
            <button
              type="submit"
              disabled={!exitBlockId || !exitFloorId || !exitNodeId || !exitName.trim()}
              className="min-h-10 rounded-lg bg-rose-700 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-600 disabled:cursor-not-allowed disabled:bg-slate-400"
            >
              {nodes.find(node => node.id === exitNodeId)?.facility_type === 'emergency_exit'
                ? 'Save verified exit details'
                : 'Mark existing node as verified exit'}
            </button>
          </form>

          <section className="space-y-3 rounded-xl border border-slate-200 p-4">
            <div>
              <h3 className="text-sm font-bold text-slate-800">
                Administrator-verified exits ({verifiedEmergencyExits.length})
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Only these explicitly marked nodes are considered by evacuation routing.
              </p>
            </div>
            {verifiedEmergencyExits.length === 0 ? (
              <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                No verified exits are configured yet. Select an existing, campus-verified exit node above to enable evacuation routes.
              </p>
            ) : (
              <div className="space-y-2">
                {verifiedEmergencyExits.map(node => (
                  <div key={node.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 p-3">
                    <div>
                      <p className="text-xs font-semibold text-slate-800">{node.name}</p>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {blocks.find(block => block.id === node.block_id)?.name || node.block_id}
                        {' · '}
                        {floors.find(floor => floor.id === node.floor_id)?.name || node.floor_id}
                        {' · '}
                        <code>{node.id}</code>
                      </p>
                      {node.description && <p className="mt-1 text-xs text-slate-600">{node.description}</p>}
                      {node.assembly_zone && (
                        <p className="mt-1 text-xs font-semibold text-emerald-800">
                          Verified assembly zone: {node.assembly_zone}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveEmergencyExit(node)}
                      className="min-h-9 rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-800 hover:bg-rose-50"
                    >
                      Remove exit status
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {activeTab === 'emergency-hotlines' && (
        <div className="space-y-5">
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
            Enter only contact details verified by RV University Campus Safety. No hotline numbers are pre-filled or assumed. Public users see active entries only.
          </div>
          {hotlineLoadError && (
            <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
              {hotlineLoadError} Confirm additive migration 005 has been applied before managing hotline records.
            </p>
          )}
          <form onSubmit={handleSaveHotline} className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
            <label className="text-xs font-semibold text-slate-600">
              Contact name
              <input
                required
                maxLength={120}
                value={hotlineForm.name}
                onChange={event => setHotlineForm({ ...hotlineForm, name: event.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                placeholder="Campus Safety-verified contact"
              />
            </label>
            <label className="text-xs font-semibold text-slate-600">
              Phone number
              <input
                required
                maxLength={40}
                value={hotlineForm.phone}
                onChange={event => setHotlineForm({ ...hotlineForm, phone: event.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                placeholder="Verified phone number"
              />
            </label>
            <label className="text-xs font-semibold text-slate-600 sm:col-span-2">
              Description
              <input
                maxLength={255}
                value={hotlineForm.description}
                onChange={event => setHotlineForm({ ...hotlineForm, description: event.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                placeholder="Optional verified service description"
              />
            </label>
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 sm:col-span-2">
              <input
                type="checkbox"
                checked={hotlineForm.is_active}
                onChange={event => setHotlineForm({ ...hotlineForm, is_active: event.target.checked })}
                className="h-4 w-4 rounded border-slate-300"
              />
              Publish to the student emergency directory
            </label>
            <div className="flex flex-wrap gap-2 sm:col-span-2">
              <button type="submit" className="min-h-10 rounded-lg bg-rose-700 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-600">
                {editingHotlineId ? 'Save hotline changes' : 'Add verified hotline'}
              </button>
              {editingHotlineId && (
                <button type="button" onClick={resetHotlineForm} className="min-h-10 rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700">
                  Cancel edit
                </button>
              )}
            </div>
          </form>
          <section className="space-y-2">
            <h3 className="text-sm font-bold text-slate-800">Configured hotline directory</h3>
            {emergencyHotlines.length === 0 ? (
              <p className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
                No verified hotline entries are configured.
              </p>
            ) : emergencyHotlines.map(hotline => (
              <article key={hotline.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 p-3">
                <div>
                  <p className="text-xs font-semibold text-slate-800">
                    {hotline.name} <span className={hotline.is_active ? 'text-emerald-700' : 'text-slate-500'}>
                      · {hotline.is_active ? 'Published' : 'Inactive'}
                    </span>
                  </p>
                  <p className="mt-1 text-xs text-slate-600">{hotline.phone}</p>
                  {hotline.description && <p className="mt-1 text-xs text-slate-500">{hotline.description}</p>}
                </div>
                <div className="flex gap-2">
                  <button type="button" onClick={() => handleEditHotline(hotline)} className="min-h-9 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700">
                    Edit
                  </button>
                  <button type="button" onClick={() => handleToggleHotline(hotline)} className="min-h-9 rounded-lg border border-amber-200 px-3 py-1.5 text-xs font-semibold text-amber-800">
                    {hotline.is_active ? 'Deactivate' : 'Activate'}
                  </button>
                  <button type="button" onClick={() => handleDeleteHotline(hotline)} className="min-h-9 rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-800">
                    Delete
                  </button>
                </div>
              </article>
            ))}
          </section>
        </div>
      )}

      {activeTab === 'buildings' && (
        <div className="space-y-6">
          <form onSubmit={handleSaveBlock} className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className="text-xs font-semibold text-slate-600">
              Block name
              <input required value={blockForm.name} onChange={event => setBlockForm({ ...blockForm, name: event.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
            </label>
            <label className="text-xs font-semibold text-slate-600">
              Block code
              <input required value={blockForm.code} onChange={event => setBlockForm({ ...blockForm, code: event.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
            </label>
            <label className="text-xs font-semibold text-slate-600 sm:col-span-2">
              Description
              <input value={blockForm.description} onChange={event => setBlockForm({ ...blockForm, description: event.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
            </label>
            <div className="flex items-end gap-2">
              <button type="submit" className="min-h-10 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500">
                {editingBlockId ? 'Save block' : 'Add block'}
              </button>
              {editingBlockId && <button type="button" onClick={resetBlockForm} className="min-h-10 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold">Cancel</button>}
            </div>
          </form>

          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full min-w-[560px] text-left text-xs text-slate-700">
              <thead className="bg-slate-100 text-[10px] font-bold uppercase"><tr><th className="p-3">Block</th><th className="p-3">Code</th><th className="p-3">Description</th><th className="p-3">Actions</th></tr></thead>
              <tbody className="divide-y divide-slate-200">
                {blocks.map(block => (
                  <tr key={block.id}>
                    <td className="p-3 font-semibold">{block.name}</td>
                    <td className="p-3">{block.code}</td>
                    <td className="p-3">{block.description || '—'}</td>
                    <td className="p-3">
                      <button type="button" onClick={() => { setEditingBlockId(block.id); setBlockForm({ name: block.name, code: block.code, description: block.description || '' }); }} aria-label={`Edit ${block.name}`} className="rounded p-2 text-indigo-700 hover:bg-indigo-50"><Pencil className="h-4 w-4" /></button>
                      <button type="button" onClick={() => handleDeleteBlock(block)} aria-label={`Delete ${block.name}`} className="rounded p-2 text-rose-700 hover:bg-rose-50"><Trash2 className="h-4 w-4" /></button>
                    </td>
                  </tr>
                ))}
                {blocks.length === 0 && <tr><td colSpan="4" className="p-4 text-center text-slate-500">No campus blocks are configured.</td></tr>}
              </tbody>
            </table>
          </div>

          <form onSubmit={handleSaveFloor} className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2 lg:grid-cols-5">
            <label className="text-xs font-semibold text-slate-600">
              Campus block
              <select required disabled={Boolean(editingFloorId)} value={floorForm.block_id} onChange={event => setFloorForm({ ...floorForm, block_id: event.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2">
                <option value="">Select a block</option>
                {blocks.map(block => <option key={block.id} value={block.id}>{block.name}</option>)}
              </select>
            </label>
            <label className="text-xs font-semibold text-slate-600">
              Floor name
              <input required value={floorForm.name} onChange={event => setFloorForm({ ...floorForm, name: event.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
            </label>
            <label className="text-xs font-semibold text-slate-600">
              Floor number
              <input required type="number" step="1" value={floorForm.floor_number} onChange={event => setFloorForm({ ...floorForm, floor_number: event.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
            </label>
            <label className="text-xs font-semibold text-slate-600">
              Map width / height
              <div className="mt-1 flex gap-2">
                <input aria-label="Floor plan width" required type="number" min="1" value={floorForm.width} onChange={event => setFloorForm({ ...floorForm, width: event.target.value })} className="w-1/2 rounded-lg border border-slate-300 px-2 py-2" />
                <input aria-label="Floor plan height" required type="number" min="1" value={floorForm.height} onChange={event => setFloorForm({ ...floorForm, height: event.target.value })} className="w-1/2 rounded-lg border border-slate-300 px-2 py-2" />
              </div>
            </label>
            <div className="flex items-end gap-2">
              <button type="submit" className="min-h-10 rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-500">
                {editingFloorId ? 'Save floor' : 'Add floor'}
              </button>
              {editingFloorId && <button type="button" onClick={resetFloorForm} className="min-h-10 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold">Cancel</button>}
            </div>
          </form>

          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full min-w-[640px] text-left text-xs text-slate-700">
              <thead className="bg-slate-100 text-[10px] font-bold uppercase"><tr><th className="p-3">Floor</th><th className="p-3">Block</th><th className="p-3">Level</th><th className="p-3">Plan</th><th className="p-3">Actions</th></tr></thead>
              <tbody className="divide-y divide-slate-200">
                {floors.map(floor => (
                  <tr key={floor.id}>
                    <td className="p-3 font-semibold">{floor.name}</td>
                    <td className="p-3">{blocks.find(block => block.id === floor.block_id)?.name || floor.block_id}</td>
                    <td className="p-3">{floor.floor_number}</td>
                    <td className="p-3">{floor.map_image_key || floor.map_image_url ? 'Uploaded / configured' : 'No plan uploaded'}</td>
                    <td className="p-3">
                      <button type="button" onClick={() => { setEditingFloorId(floor.id); setFloorForm({ block_id: floor.block_id, floor_number: floor.floor_number, name: floor.name, width: floor.width || 1000, height: floor.height || 650 }); }} aria-label={`Edit ${floor.name}`} className="rounded p-2 text-indigo-700 hover:bg-indigo-50"><Pencil className="h-4 w-4" /></button>
                      <button type="button" onClick={() => handleDeleteFloor(floor)} aria-label={`Delete ${floor.name}`} className="rounded p-2 text-rose-700 hover:bg-rose-50"><Trash2 className="h-4 w-4" /></button>
                    </td>
                  </tr>
                ))}
                {floors.length === 0 && <tr><td colSpan="5" className="p-4 text-center text-slate-500">No floors are configured.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB: NODES MANAGEMENT */}
      {activeTab === 'nodes' && (
        <div className="space-y-6">
          
          {/* Add New Node Form */}
          <form onSubmit={handleAddNode} className="p-4 bg-slate-50 rounded-xl border border-slate-200/80 space-y-4">
            <h3 className="font-bold text-xs text-slate-800 flex items-center space-x-1">
              <Plus className="w-3.5 h-3.5 text-sky-600" />
              <span>{editingNodeId ? 'Edit Campus Location' : 'Add New Room or Vertex Node'}</span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="block text-slate-600 font-medium mb-1">Room / Node Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. IoT Laboratory"
                  value={nodeForm.name}
                  onChange={(e) => setNodeForm({ ...nodeForm, name: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div>
                <label className="block text-slate-600 font-medium mb-1">Room Code</label>
                <input
                  type="text"
                  placeholder="e.g. LAB-IOT-01"
                  value={nodeForm.code}
                  onChange={(e) => setNodeForm({ ...nodeForm, code: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div>
                <label className="block text-slate-600 font-medium mb-1">Campus Block</label>
                <select
                  value={nodeForm.block_id}
                  onChange={(e) => {
                    const block_id = e.target.value;
                    const firstFloor = floors.find(floor => floor.block_id === block_id);
                    setNodeForm({ ...nodeForm, block_id, floor_id: firstFloor?.id || '' });
                  }}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 focus:ring-2 focus:ring-sky-500"
                  required
                >
                  <option value="">Select a block</option>
                  {blocks.map(block => <option key={block.id} value={block.id}>{block.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-slate-600 font-medium mb-1">Floor Level</label>
                <select
                  value={nodeForm.floor_id}
                  onChange={(e) => setNodeForm({ ...nodeForm, floor_id: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 focus:ring-2 focus:ring-sky-500"
                  required
                >
                  {floors.filter(f => f.block_id === nodeForm.block_id).map(f => (
                    <option key={f.id} value={f.id}>{f.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-600 font-medium mb-1">Type</label>
                <select
                  value={nodeForm.type}
                  onChange={(e) => setNodeForm({ ...nodeForm, type: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 focus:ring-2 focus:ring-sky-500"
                >
                  <option value="room">Room / Classroom / Lab</option>
                  <option value="corridor_junction">Corridor Junction</option>
                  <option value="entrance">Main Entrance</option>
                  <option value="staircase">Staircase (Non-Accessible)</option>
                  <option value="lift">Elevator / Lift (Accessible)</option>
                  <option value="ramp">Ramp</option>
                  <option value="facility">Facility</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-600 font-medium mb-1">Facility Subtype</label>
                <select
                  value={nodeForm.facility_type}
                  onChange={(e) => setNodeForm({ ...nodeForm, facility_type: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 focus:ring-2 focus:ring-sky-500"
                >
                  <option value="">None (Standard Room)</option>
                  <option value="canteen">Canteen & Food</option>
                  <option value="washroom">Washroom / Restroom</option>
                  <option value="library">Library</option>
                  {editingNodeId && nodes.some(node =>
                    node.id === editingNodeId && node.facility_type === 'emergency_exit'
                  ) && <option value="emergency_exit">Emergency Exit</option>}
                  <option value="drinking_water">Drinking Water</option>
                  <option value="medical_room">Medical Room / First Aid</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-600 font-medium mb-1">Map Coordinates (X, Y)</label>
                <div className="flex space-x-2">
                  <input
                    type="number"
                    value={nodeForm.x}
                    onChange={(e) => setNodeForm({ ...nodeForm, x: e.target.value })}
                    className="w-1/2 px-2 py-1.5 rounded-lg border border-slate-300"
                    placeholder="X"
                  />
                  <input
                    type="number"
                    value={nodeForm.y}
                    onChange={(e) => setNodeForm({ ...nodeForm, y: e.target.value })}
                    className="w-1/2 px-2 py-1.5 rounded-lg border border-slate-300"
                    placeholder="Y"
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              className="px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-lg text-xs font-semibold shadow-sm"
            >
              {editingNodeId ? 'Save Location Changes' : 'Add Node to Campus Graph'}
            </button>
            {editingNodeId && (
              <button type="button" onClick={handleCancelEdit} className="ml-2 px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700">
                Cancel
              </button>
            )}
          </form>

          <section className="space-y-3 rounded-xl border border-slate-200 p-4">
            <div>
              <h3 className="text-xs font-bold text-slate-800">Building availability</h3>
              <p className="mt-1 text-[11px] text-slate-500">Unavailable buildings are removed from route calculations until reopened.</p>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {[...new Set(nodes.map(node => node.block_id))].map(blockId => {
                const blockNodes = nodes.filter(node => node.block_id === blockId);
                const unavailable = blockNodes.length > 0 && blockNodes.every(node =>
                  node.is_available === false || node.is_available === 0 || node.is_available === '0' ||
                  node.availability_status === 'unavailable'
                );
                const blockName = blocks.find(block => block.id === blockId)?.name || blockId;
                return (
                  <div key={blockId} className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 p-2">
                    <span className="truncate text-xs font-medium text-slate-700">{blockName}</span>
                    <button
                      type="button"
                      onClick={() => handleToggleBlockAvailability(blockId, unavailable)}
                      className={`shrink-0 rounded-lg px-2 py-1 text-[10px] font-semibold ${
                        unavailable ? 'bg-rose-100 text-rose-800' : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      {unavailable ? 'Unavailable · reopen' : 'Available · close'}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Existing Nodes Table */}
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-100 text-slate-800 font-bold uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="p-3">Name</th>
                  <th className="p-3">Code</th>
                  <th className="p-3">Floor</th>
                  <th className="p-3">Type</th>
                  <th className="p-3">Accessible</th>
                  <th className="p-3">Availability</th>
                  <th className="p-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {nodes.map(n => (
                  <tr key={n.id} className="hover:bg-slate-50">
                    <td className="p-3 font-semibold text-slate-900">{n.name}</td>
                    <td className="p-3 font-mono text-[11px] text-slate-500">{n.code || '-'}</td>
                    <td className="p-3">{n.floor_id.replace('floor-', 'FL-').toUpperCase()}</td>
                    <td className="p-3 capitalize">{n.facility_type || n.type}</td>
                    <td className="p-3">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                        n.is_accessible ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                      }`}>
                        {n.is_accessible ? 'Yes' : 'No'}
                      </span>
                    </td>
                    <td className="p-3">
                      <select
                        aria-label={`Availability status for ${n.name}`}
                        value={n.availability_status || 'unknown'}
                        onChange={(event) => handleNodeStatusChange(n, event.target.value)}
                        className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-[10px] font-semibold"
                      >
                        <option value="unknown">Not reported</option>
                        <option value="available">Available</option>
                        <option value="occupied">Occupied</option>
                        <option value="reserved">Reserved</option>
                        <option value="unavailable">Unavailable</option>
                      </select>
                    </td>
                    <td className="p-3">
                      <button
                        onClick={() => handleEditNode(n)}
                        className="rounded p-1 text-indigo-700 hover:bg-indigo-50"
                        title={`Edit ${n.name}`}
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => window.open(`/api/locations/${encodeURIComponent(n.id)}/qr`, '_blank', 'noopener,noreferrer')}
                        className="rounded p-1 text-sky-700 hover:bg-sky-50"
                        title={`Open printable QR code for ${n.name}`}
                      >
                        <QrCode className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => handleDeleteNode(n.id, n.name)}
                        className="text-rose-600 hover:text-rose-800 p-1 rounded hover:bg-rose-50"
                        title="Delete node"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

        </div>
      )}

      {/* TAB 2: EDGES MANAGEMENT */}
      {activeTab === 'edges' && (
        <div className="space-y-6">
          <form onSubmit={handleAddEdge} className="p-4 bg-slate-50 rounded-xl border border-slate-200/80 space-y-4">
            <h3 className="font-bold text-xs text-slate-800 flex items-center space-x-1">
              <Plus className="w-3.5 h-3.5 text-sky-600" />
              <span>{editingEdgeId ? 'Edit Path Edge' : 'Connect Two Nodes (Add Path Edge)'}</span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
              <div>
                <label className="block text-slate-600 font-medium mb-1">Source Node (u)</label>
                <select
                  value={edgeForm.source_node_id}
                  onChange={(e) => setEdgeForm({ ...edgeForm, source_node_id: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300"
                  required
                >
                  <option value="">Select source...</option>
                  {nodes.map(n => (
                    <option key={n.id} value={n.id}>{n.name} ({n.floor_id})</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-600 font-medium mb-1">Target Node (v)</label>
                <select
                  value={edgeForm.target_node_id}
                  onChange={(e) => setEdgeForm({ ...edgeForm, target_node_id: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300"
                  required
                >
                  <option value="">Select target...</option>
                  {nodes.map(n => (
                    <option key={n.id} value={n.id}>{n.name} ({n.floor_id})</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-600 font-medium mb-1">Walking Cost / Weight w(e)</label>
                <input
                  type="number"
                  required
                  value={edgeForm.weight}
                  onChange={(e) => setEdgeForm({ ...edgeForm, weight: Number(e.target.value) })}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300"
                  placeholder="Distance (meters)"
                />
              </div>

              <div>
                <label className="block text-slate-600 font-medium mb-1">Edge Type</label>
                <select
                  value={edgeForm.type}
                  onChange={(e) => setEdgeForm({ ...edgeForm, type: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300"
                >
                  <option value="corridor">Corridor Walkway</option>
                  <option value="staircase">Staircase (Penalized in Accessible Mode)</option>
                  <option value="lift">Elevator / Lift (Accessible)</option>
                  <option value="ramp">Ramp (Accessible)</option>
                </select>
              </div>
              <label className="flex items-center gap-2 self-end rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700">
                <input type="checkbox" checked={edgeForm.bidirectional} onChange={event => setEdgeForm({ ...edgeForm, bidirectional: event.target.checked })} />
                Bidirectional
              </label>
            </div>

            <button
              type="submit"
              className="px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-lg text-xs font-semibold shadow-sm"
            >
              {editingEdgeId ? 'Save Edge Changes' : 'Add Edge Connection'}
            </button>
            {editingEdgeId && (
              <button type="button" onClick={() => { setEditingEdgeId(null); setEdgeForm({ source_node_id: '', target_node_id: '', weight: 15, type: 'corridor', bidirectional: true }); }} className="ml-2 min-h-10 rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700">
                Cancel
              </button>
            )}
          </form>

          {/* Edges List */}
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-100 text-slate-800 font-bold uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="p-3">From</th>
                  <th className="p-3">To</th>
                  <th className="p-3">Weight (m)</th>
                  <th className="p-3">Type</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {edges.map(e => {
                  const u = nodes.find(n => n.id === e.source_node_id);
                  const v = nodes.find(n => n.id === e.target_node_id);
                  return (
                    <tr key={e.id} className="hover:bg-slate-50">
                      <td className="p-3 font-medium">{u ? u.name : e.source_node_id}</td>
                      <td className="p-3 font-medium">{v ? v.name : e.target_node_id}</td>
                      <td className="p-3 font-mono font-bold text-sky-700">{e.weight}</td>
                      <td className="p-3 capitalize">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          e.type === 'lift' ? 'bg-amber-100 text-amber-800' :
                          e.type === 'staircase' ? 'bg-rose-100 text-rose-800' :
                          'bg-sky-100 text-sky-800'
                        }`}>
                          {e.type}
                        </span>
                      </td>
                      <td className="p-3">
                        <button
                          type="button"
                          onClick={() => handleEditEdge(e)}
                          aria-label={`Edit path from ${u?.name || e.source_node_id} to ${v?.name || e.target_node_id}`}
                          className="rounded p-2 text-indigo-700 hover:bg-indigo-50"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => handleToggleEdgeBlocked(e)}
                          className={`rounded-full px-2 py-1 text-[10px] font-semibold ${
                            e.is_blocked === true || e.is_blocked === 1 || e.is_blocked === '1'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {e.is_blocked === true || e.is_blocked === 1 || e.is_blocked === '1' ? 'Blocked · reopen' : 'Open · block'}
                        </button>
                      </td>
                      <td className="p-3">
                        <button
                          onClick={() => handleDeleteEdge(e.id)}
                          className="text-rose-600 hover:text-rose-800 p-1"
                          title="Delete edge"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'faculty' && (
        <div className="space-y-5">
          <form onSubmit={handleSaveFaculty} className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className="text-[11px] font-semibold text-slate-600">
              Faculty / staff name
              <input required value={facultyForm.name} onChange={event => setFacultyForm({ ...facultyForm, name: event.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-2 text-xs" />
            </label>
            <label className="text-[11px] font-semibold text-slate-600">
              Department
              <input required value={facultyForm.department} onChange={event => setFacultyForm({ ...facultyForm, department: event.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-2 text-xs" />
            </label>
            <label className="text-[11px] font-semibold text-slate-600">
              Designation
              <input required value={facultyForm.designation} onChange={event => setFacultyForm({ ...facultyForm, designation: event.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-2 text-xs" />
            </label>
            <label className="text-[11px] font-semibold text-slate-600">
              Cabin number
              <input placeholder="e.g. C-204" value={facultyForm.cabin} onChange={event => setFacultyForm({ ...facultyForm, cabin: event.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-2 text-xs" />
            </label>
            <label className="text-[11px] font-semibold text-slate-600">
              Room number
              <input value={facultyForm.room_no} onChange={event => setFacultyForm({ ...facultyForm, room_no: event.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-2 text-xs" />
            </label>
            <label className="text-[11px] font-semibold text-slate-600">
              Floor
              <input value={facultyForm.floor} onChange={event => setFacultyForm({ ...facultyForm, floor: event.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-2 text-xs" />
            </label>
            <label className="text-[11px] font-semibold text-slate-600">
              Office location
              <select value={facultyForm.office_node_id} onChange={event => setFacultyForm({ ...facultyForm, office_node_id: event.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs">
                <option value="">Not linked</option>
                {nodes.filter(node => node.type === 'room').map(node => (
                  <option key={node.id} value={node.id}>{node.name}</option>
                ))}
              </select>
            </label>
            <div className="flex items-end gap-2">
              <button type="submit" className="rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-500">
                {editingFacultyId ? 'Save changes' : 'Add verified record'}
              </button>
              {editingFacultyId && (
                <button type="button" onClick={() => { setEditingFacultyId(null); setFacultyForm({ name: '', department: '', designation: '', cabin: '', room_no: '', floor: '', office_node_id: '' }); }} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700">
                  Cancel
                </button>
              )}
            </div>
          </form>

          <p className="text-[11px] text-slate-500">Enter only approved staff information. The directory begins empty and does not invent faculty records.</p>
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-100 text-[10px] font-bold uppercase text-slate-700">
                <tr><th className="p-3">Name</th><th className="p-3">Department</th><th className="p-3">Designation</th><th className="p-3">Cabin no.</th><th className="p-3">Room no.</th><th className="p-3">Floor</th><th className="p-3">Office</th><th className="p-3">Actions</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {facultyRecords.map(person => (
                  <tr key={person.id}>
                    <td className="p-3 font-semibold">{person.name}</td>
                    <td className="p-3">{person.department}</td>
                    <td className="p-3">{person.designation}</td>
                    <td className="p-3">{person.cabin || '—'}</td>
                    <td className="p-3">{person.room_no || '—'}</td>
                    <td className="p-3">{person.floor || '—'}</td>
                    <td className="p-3">{person.office_name || 'Not linked'}</td>
                    <td className="p-3">
                      <button onClick={() => handleEditFaculty(person)} className="rounded p-1 text-indigo-700 hover:bg-indigo-50" title="Edit record"><Pencil className="h-4 w-4" /></button>
                      <button onClick={() => handleDeleteFaculty(person)} className="rounded p-1 text-rose-700 hover:bg-rose-50" title="Delete record"><Trash2 className="h-4 w-4" /></button>
                    </td>
                  </tr>
                ))}
                {facultyRecords.length === 0 && (
                  <tr><td colSpan="8" className="p-4 text-center text-slate-500">No staff records have been entered.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {/* TAB: FLOOR PLAN UPLOAD */}
      {activeTab === 'upload' && (
        <div className="space-y-5">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-5 space-y-4">
            <h3 className="text-sm font-bold text-slate-800">
              Upload Campus Floor Plan
            </h3>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-2">
                Select Floor
              </label>
              <select
                value={uploadFloorId || currentFloorId || floors[0]?.id || ''}
                onChange={(event) => setUploadFloorId(event.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                required
              >
                <option value="">Choose a floor</option>
                {floors.map((floor) => (
                  <option key={floor.id} value={floor.id}>
                    {floor.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-2">
                Select Floor Plan Image
              </label>
              <input
                ref={floorPlanInputRef}
                type="file"
                accept="image/png,image/jpeg,image/svg+xml,image/webp,.png,.jpg,.jpeg,.svg,.webp"
                onChange={handleFloorPlanSelection}
                className="w-full rounded-lg border border-slate-300 bg-white p-2 text-xs"
              />
              <p className="mt-1 text-[10px] text-slate-500">
                Maximum file size: 10 MB.
              </p>
            </div>

            {selectedFloorPlan && (
              <p className="text-xs text-slate-600">
                Selected: {selectedFloorPlan.name}
              </p>
            )}

            <button
              type="button"
              onClick={handleFloorPlanUpload}
              disabled={uploadingFloorPlan || !selectedFloorPlan}
              className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
            >
              {uploadingFloorPlan ? 'Uploading...' : 'Upload Floor Plan'}
            </button>
          </div>
        </div>
      )}
      {/* TAB 3: CLOUDWATCH & ANALYTICS */}
      {activeTab === 'analytics' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-4 bg-sky-50 rounded-xl border border-sky-100">
              <span className="text-[10px] font-bold uppercase tracking-wider text-sky-600">Total Graph Vertices</span>
              <p className="text-2xl font-black text-sky-950 mt-1">{nodes.length}</p>
            </div>
            <div className="p-4 bg-indigo-50 rounded-xl border border-indigo-100">
              <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-600">Traversable Edges</span>
              <p className="text-2xl font-black text-indigo-950 mt-1">{edges.length}</p>
            </div>
            <div className="p-4 bg-emerald-50 rounded-xl border border-emerald-100">
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600">Total Route Searches</span>
              <p className="text-2xl font-black text-emerald-950 mt-1">{stats?.totalSearches || 0}</p>
            </div>
            <div className="p-4 bg-amber-50 rounded-xl border border-amber-100">
              <span className="text-[10px] font-bold uppercase tracking-wider text-amber-600">Accessible Mode Uses</span>
              <p className="text-2xl font-black text-amber-950 mt-1">{stats?.accessibleSearches || 0}</p>
            </div>
          </div>

          <div className="p-4 bg-slate-900 rounded-xl text-slate-200 font-mono text-xs space-y-2">
            <p className="text-sky-400 font-bold">// CampusNav application telemetry</p>
            <p className="text-slate-400">[Metrics] Route searches are recorded by the configured local or MySQL data store.</p>
            <p className="text-slate-400">[AWS] CloudWatch/S3 connectivity is not verified by this dashboard.</p>
            <p className="text-amber-300">[Status] Configure and test AWS credentials and IAM permissions before treating cloud services as live.</p>
          </div>
        </div>
      )}

    </div>
  );
}
