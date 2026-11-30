import React, { useState, useRef, useEffect } from 'react';
import { 
  ZoomIn, 
  ZoomOut, 
  RotateCcw, 
  Layers, 
  MapPin, 
  Flag, 
  Building, 
  Footprints, 
  Accessibility, 
  Play, 
  Pause, 
  Compass, 
  ChevronRight,
  Maximize2,
  Building2,
  TreePine,
  Coffee,
  BookOpen,
  Download
} from 'lucide-react';
import { saveCampusOffline } from '../services/api';

export default function CampusMap({
  blocks = [],
  floors = [],
  currentFloorId,
  setCurrentFloorId,
  nodes = [],
  edges = [],
  activeRoute = null,
  emergencyMode = false,
   onReturnToEmergency,
  currentInstructionIndex = 0,
  onLocationUpdate,
  startNodeId,
  setStartNodeId,
  destNodeId,
  setDestNodeId,
  onNodeClick
}) {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [showGraphOverlay, setShowGraphOverlay] = useState(false);
  const [selectedNode, setSelectedNode] = useState(null);
  const [isSavingOffline, setIsSavingOffline] = useState(false);
  const [offlineMessage, setOfflineMessage] = useState('');
  const [mapImageStates, setMapImageStates] = useState({});
  const [selectionMessage, setSelectionMessage] = useState('');

  // Current active block for indoor view
  const currentFloorObj = floors.find(f => f.id === currentFloorId);
  const campusOverviewFloor = floors.find(floor =>
    /campus.*master.*overview/i.test(floor.name || '')
  );
  const isViewingCampusMaster = !currentFloorObj || currentFloorObj.id === campusOverviewFloor?.id;
  const activeBlockId = isViewingCampusMaster ? null : currentFloorObj?.block_id;
  const floorPlanUrl = isViewingCampusMaster
    ? campusOverviewFloor?.map_image_url || '/assets/maps/rvu_campus_map.jpg'
    : currentFloorObj?.map_image_url;
  const mapImageStatus = floorPlanUrl
    ? mapImageStates[floorPlanUrl] || 'loading'
    : 'idle';
  const setCurrentMapImageStatus = (status) => {
    if (!floorPlanUrl) return;
    setMapImageStates(current => ({ ...current, [floorPlanUrl]: status }));
  };

  useEffect(() => {
    setSelectedNode(null);
    setSelectionMessage('');
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, [currentFloorId]);

  useEffect(() => {
  if (emergencyMode && activeRoute?.pathNodes?.length) {
    setEmergencyStepIndex(0);

    const firstNode = activeRoute.pathNodes[0];

    if (firstNode.floor_id && firstNode.floor_id !== currentFloorId) {
      setCurrentFloorId(firstNode.floor_id);
    }

    onLocationUpdate?.(firstNode.id);
  } else {
    setEmergencyStepIndex(0);
  }
}, [emergencyMode, activeRoute]);

  // Simulation states
  const [isSimulating, setIsSimulating] = useState(false);
  const [simStep, setSimStep] = useState(0);
  const [emergencyStepIndex, setEmergencyStepIndex] = useState(0);

  const containerRef = useRef(null);
  const masterScaleX = 1024 / 1000;
  const masterScaleY = 682 / 950;
  const mapWidth = isViewingCampusMaster ? 1024 : Number(currentFloorObj?.width) || 1000;
  const mapHeight = isViewingCampusMaster ? 682 : Number(currentFloorObj?.height) || 650;

  // Simulation loop

  // Simulation loop and current-location tracking
  useEffect(() => {
    let timer = null;

    if (emergencyMode) {
      setIsSimulating(false);
    }

    if (isSimulating && activeRoute?.pathNodes?.length > 1) {
      timer = setInterval(() => {
        setSimStep(prev => {
          const next = prev + 1;
          const routeNodes = activeRoute.pathNodes;

          if (next >= routeNodes.length) {
            const finalNode = routeNodes[routeNodes.length - 1];

            if (finalNode) {
              onLocationUpdate?.(finalNode.id);

              if (finalNode.floor_id !== currentFloorId) {
                setCurrentFloorId(finalNode.floor_id);
              }
            }

            setIsSimulating(false);
            return 0;
          }

          const nextNode = routeNodes[next];

          if (nextNode) {
            onLocationUpdate?.(nextNode.id);

            if (nextNode.floor_id !== currentFloorId) {
              setCurrentFloorId(nextNode.floor_id);
            }
          }

          return next;
        });
      }, 1500);
    }

    return () => {
      if (timer) clearInterval(timer);
    };
  }, [
    isSimulating,
    activeRoute,
    currentFloorId,
    setCurrentFloorId,
    emergencyMode,
    onLocationUpdate
  ]);


  const handleStartSimulation = () => {
    if (!activeRoute?.pathNodes || activeRoute.pathNodes.length < 2) return;

    setSimStep(0);

    const firstNode = activeRoute.pathNodes[0];

    onLocationUpdate?.(firstNode.id);

    if (firstNode.floor_id !== currentFloorId) {
      setCurrentFloorId(firstNode.floor_id);
    }

    setIsSimulating(true);
  };
  

  const handleStopSimulation = () => {
    setIsSimulating(false);
    setSimStep(0);
  };

  const handleEmergencyStepChange = (nextIndex) => {
  const routeNodes = activeRoute?.pathNodes || [];

  if (!emergencyMode || routeNodes.length === 0) return;

  const safeIndex = Math.max(
    0,
    Math.min(nextIndex, routeNodes.length - 1)
  );

  const nextNode = routeNodes[safeIndex];

  setEmergencyStepIndex(safeIndex);

  if (nextNode.floor_id && nextNode.floor_id !== currentFloorId) {
    setCurrentFloorId(nextNode.floor_id);
  }

  onLocationUpdate?.(nextNode.id);
};

  // Keep markers and graph overlays scoped to the active floor and block.
  const currentFloorNodes = isViewingCampusMaster
    ? nodes.filter(n => campusOverviewFloor && n.floor_id === campusOverviewFloor.id)
    : nodes.filter(n =>
      n.floor_id === currentFloorId &&
      n.block_id === activeBlockId
    );
  const currentFloorNodeIds = new Set(currentFloorNodes.map(n => n.id));

  const currentFloorEdges = edges.filter(e => 
    currentFloorNodeIds.has(e.source_node_id) && currentFloorNodeIds.has(e.target_node_id)
  );

  // Path segments visible on this floor
  const pathNodeIds = activeRoute?.pathNodeIds || [];
  const pathNodes = activeRoute?.pathNodes || [];
  const currentFloorPathSegments = [];

  if (pathNodes.length > 1) {
    for (let i = 0; i < pathNodes.length - 1; i++) {
      const u = pathNodes[i];
      const v = pathNodes[i + 1];
      const sameSelectedMap = isViewingCampusMaster
        ? u.floor_id === campusOverviewFloor?.id && v.floor_id === campusOverviewFloor?.id
        : u.floor_id === currentFloorId &&
          v.floor_id === currentFloorId &&
          u.block_id === activeBlockId &&
          v.block_id === activeBlockId;
      if (sameSelectedMap) {
        currentFloorPathSegments.push({ from: u, to: v, index: i });
      }
    }
  }

  // Floors traversed by active route
  const routeFloors = Array.from(new Set(pathNodes.map(n => n.floor_id)));
  const hasRouteOnOtherFloors = routeFloors.length > 1;

  // Zoom handlers
  const handleZoomIn = () => setZoom(prev => Math.min(prev + 0.25, 2.5));
  const handleZoomOut = () => setZoom(prev => Math.max(prev - 0.25, 0.5));
  const handleResetZoom = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const handleSaveOffline = async () => {
    setIsSavingOffline(true);
    setOfflineMessage('');
    try {
      const saved = await saveCampusOffline();
      const floorPlanStatus = saved.unavailableFloorPlanCount > 0
        ? ` ${saved.cachedFloorPlanCount} floor plans cached; ${saved.unavailableFloorPlanCount} could not be cached.`
        : ` ${saved.cachedFloorPlanCount} floor plans cached.`;
      setOfflineMessage(`Saved campus map and ${saved.cachedLocationCount} locations for offline use.${floorPlanStatus}`);
    } catch (error) {
      setOfflineMessage(error.message || 'Could not save offline campus data.');
    } finally {
      setIsSavingOffline(false);
    }
  };

  const handleMouseDown = (e) => {
    if (e.button !== 0) return;
    setIsDragging(true);
    setDragStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
  };

  const handleMouseMove = (e) => {
    if (!isDragging) return;
    setPan({ x: e.clientX - dragStart.x, y: e.clientY - dragStart.y });
  };

  const handleMouseUp = () => setIsDragging(false);

  // Switch to an academic block's indoor floor
  const handleSelectBlock = (blockId, preferredFloorNumber = currentFloorObj?.floor_number) => {
    const blockFloors = floors
      .filter(floor => floor.block_id === blockId)
      .sort((a, b) => Number(a.floor_number) - Number(b.floor_number));
    if (blockFloors.length === 0) {
      const block = blocks.find(item => item.id === blockId);
      setSelectionMessage(`${block?.name || 'This block'} has no floors configured.`);
      return;
    }

    const targetFloor = blockFloors.find(floor =>
      Number(floor.floor_number) === Number(preferredFloorNumber)
    ) || blockFloors.find(floor => Number(floor.floor_number) === 0) || blockFloors[0];
    setCurrentFloorId(targetFloor.id);
  };

  const availableBlocks = blocks.filter(block =>
    floors.some(floor => floor.block_id === block.id)
  );
  const currentBlockFloors = floors
    .filter(floor => floor.block_id === activeBlockId)
    .sort((a, b) => Number(a.floor_number) - Number(b.floor_number));

  return (
    <div className="relative w-full h-full min-h-[580px] bg-slate-900 rounded-2xl overflow-hidden shadow-xl border border-slate-800 flex flex-col select-none">
      
      {/* Top Map Control Bar */}
      <div className="absolute top-4 left-4 right-4 z-20 flex flex-wrap items-center justify-between gap-3 pointer-events-none">
        
        {/* Left Switcher: Campus Master vs Indoor Blocks */}
        <div className="pointer-events-auto flex max-w-full items-center space-x-1.5 overflow-x-auto bg-slate-900/90 backdrop-blur-md p-1.5 rounded-xl border border-slate-700/80 shadow-lg">
          {/* Master Campus Overview Tab */}
          <button
            onClick={() => setCurrentFloorId(campusOverviewFloor?.id || null)}
            aria-pressed={isViewingCampusMaster}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center space-x-1.5 ${
              isViewingCampusMaster
                ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/30 ring-1 ring-emerald-400'
                : 'text-slate-300 hover:text-white hover:bg-slate-800'
            }`}
          >
            <Compass className="w-3.5 h-3.5 text-emerald-400" />
            <span>RV University Master Map</span>
          </button>

          <span className="text-slate-600">|</span>

          {/* Academic Block Dropdown / Buttons */}
          <div className="flex items-center space-x-1">
            {availableBlocks.map(block => {
              const isActiveBlock = !isViewingCampusMaster && activeBlockId === block.id;
              return (
                <button
                  key={block.id}
                  title={block.name}
                  aria-pressed={isActiveBlock}
                  onClick={() => handleSelectBlock(block.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                    isActiveBlock
                      ? 'bg-sky-600 text-white shadow-md'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  {block.code || block.name}
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Tools: Simulation, Graph Toggle, Zoom */}
        <div className="pointer-events-auto flex items-center space-x-2">
          {/* Simulation Button */}
          {activeRoute?.pathNodes?.length > 1 && (
            <button
              onClick={isSimulating ? handleStopSimulation : handleStartSimulation}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold backdrop-blur-md border transition-all flex items-center space-x-1.5 shadow-lg ${
                isSimulating
                  ? 'bg-amber-500 text-slate-950 border-amber-400 ring-2 ring-amber-300 animate-pulse'
                  : 'bg-emerald-600 hover:bg-emerald-500 text-white border-emerald-500 shadow-emerald-600/30'
              }`}
            >
              {isSimulating ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{isSimulating ? 'Pause Walk' : 'Simulate Walk'}</span>
            </button>
          )}

          {/* Graph Toggle */}
          <button
            onClick={() => setShowGraphOverlay(!showGraphOverlay)}
            className={`px-3 py-1.5 rounded-xl text-xs font-medium backdrop-blur-md border transition-all flex items-center space-x-1.5 shadow-lg ${
              showGraphOverlay 
                ? 'bg-indigo-600 text-white border-indigo-500 shadow-indigo-600/30' 
                : 'bg-slate-900/90 text-slate-300 hover:text-white border-slate-700/80'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Graph Weights</span>
          </button>

          <button
            onClick={handleSaveOffline}
            disabled={isSavingOffline}
            className="px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-900/90 text-slate-300 hover:text-white border border-slate-700/80 disabled:opacity-60"
          >
            <span className="inline-flex items-center gap-1.5">
              <Download className="h-3.5 w-3.5" />
              {isSavingOffline ? 'Saving…' : 'Save offline'}
            </span>
          </button>

          {/* Zoom Controls */}
          <div className="bg-slate-900/90 backdrop-blur-md p-1 rounded-xl border border-slate-700/80 shadow-lg flex items-center space-x-1">
            <button onClick={handleZoomIn} className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800">
              <ZoomIn className="w-4 h-4" />
            </button>
            <button onClick={handleZoomOut} className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800">
              <ZoomOut className="w-4 h-4" />
            </button>
            <button onClick={handleResetZoom} className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800">
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </div>

      </div>

      {/* Sub-bar: 4 Floors Switcher (When inside an academic block) */}
      {!isViewingCampusMaster && (
        <div className="absolute top-16 left-4 z-20 pointer-events-auto max-w-[calc(100%-2rem)] overflow-x-auto bg-slate-900/90 backdrop-blur-md p-1 rounded-xl border border-slate-700/80 shadow-lg flex items-center space-x-1">
          <Building2 className="w-3.5 h-3.5 text-sky-400 ml-2 mr-1" />
          <span className="text-[11px] font-bold text-slate-400 mr-1.5">
            {blocks.find(block => block.id === activeBlockId)?.name || 'Block'}:
          </span>
          {currentBlockFloors.map(floor => {
            const isActiveFloor = floor.id === currentFloorId;
            const hasRoute = routeFloors.includes(floor.id);
            const floorNumber = Number(floor.floor_number);
            const label = floorNumber === 0 ? 'Ground Floor' :
                          floorNumber === 1 ? '1st Floor' :
                          floorNumber === 2 ? '2nd Floor' :
                          floorNumber === 3 ? '3rd Floor' : floor.name;

            return (
              <button
                key={floor.id}
                onClick={() => setCurrentFloorId(floor.id)}
                aria-pressed={isActiveFloor}
                className={`relative px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
                  isActiveFloor
                    ? 'bg-sky-600 text-white shadow-md shadow-sky-600/30'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800'
                }`}
              >
                <span>{label}</span>
                {hasRoute && !isActiveFloor && (
                  <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-amber-400 rounded-full animate-ping" />
                )}
                {hasRoute && !isActiveFloor && (
                  <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-amber-400 rounded-full" />
                )}
              </button>
            );
          })}
        </div>
      )}

      {emergencyMode && activeRoute?.success && (
        <div className="flex flex-wrap items-center gap-2">
  <button
    type="button"
    onClick={() =>
      handleEmergencyStepChange(emergencyStepIndex - 1)
    }
    disabled={emergencyStepIndex === 0}
    className="min-h-10 rounded-lg bg-slate-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-40"
  >
    Previous
  </button>

  <div className="min-w-[110px] text-center">
    <p className="text-xs font-bold text-white">
      Step {emergencyStepIndex + 1} of {activeRoute.pathNodes.length}
    </p>
    <p className="max-w-[180px] truncate text-[10px] text-rose-200">
      {activeRoute.pathNodes[emergencyStepIndex]?.name}
    </p>
  </div>

  <button
    type="button"
    onClick={() =>
      handleEmergencyStepChange(emergencyStepIndex + 1)
    }
    disabled={emergencyStepIndex >= activeRoute.pathNodes.length - 1}
    className="min-h-10 rounded-lg bg-rose-600 px-3 py-2 text-xs font-bold text-white disabled:opacity-40"
  >
    Next Step
  </button>

  <button
    type="button"
    onClick={onReturnToEmergency}
    className="min-h-10 rounded-lg bg-white px-3 py-2 text-xs font-bold text-rose-900 hover:bg-rose-100"
  >
    Return to dashboard
  </button>
</div>
      )}

      {/* Simulation Active Banner */}
      {isSimulating && activeRoute?.pathNodes?.[simStep] && (
        <div className="absolute top-28 left-4 right-4 z-20 pointer-events-auto max-w-md mx-auto bg-slate-900/95 backdrop-blur-md p-3 rounded-xl border border-sky-500 shadow-2xl text-white flex items-center justify-between animate-in fade-in">
          <div className="flex items-center space-x-3">
            <span className="w-8 h-8 rounded-lg bg-sky-600 text-white flex items-center justify-center font-bold text-xs shadow-md">
              {simStep + 1}/{activeRoute.pathNodes.length}
            </span>
            <div>
              <p className="text-[10px] text-sky-400 uppercase font-bold tracking-wider">Simulating Student Walk</p>
              <p className="text-xs font-bold text-white leading-tight">{activeRoute.pathNodes[simStep].name}</p>
            </div>
          </div>
          <button
            onClick={handleStopSimulation}
            className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-xs font-semibold transition-colors"
          >
            End
          </button>
        </div>
      )}

      {offlineMessage && (
        <div role="status" className="absolute bottom-4 left-4 z-20 max-w-sm rounded-lg border border-slate-600 bg-slate-900/95 px-3 py-2 text-xs text-white shadow-lg">
          {offlineMessage}
        </div>
      )}
      {selectionMessage && (
        <div role="status" className="absolute bottom-16 left-4 z-20 max-w-sm rounded-lg border border-amber-500/60 bg-slate-900/95 px-3 py-2 text-xs text-amber-100 shadow-lg">
          {selectionMessage}
        </div>
      )}

      {/* SVG Canvas Map */}
      <div 
        ref={containerRef}
        className="w-full flex-1 cursor-grab active:cursor-grabbing overflow-hidden flex items-center justify-center relative"
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
      >
        <svg
          viewBox={`0 0 ${mapWidth} ${mapHeight}`}
          className="w-full h-full max-h-[750px] transition-transform duration-75 ease-out"
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: 'center center'
          }}
        >
          <defs>
            <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
              <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#1e293b" strokeWidth="0.8" />
            </pattern>
            <linearGradient id="routeGradient" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#38bdf8" />
              <stop offset="50%" stopColor="#818cf8" />
              <stop offset="100%" stopColor="#34d399" />
            </linearGradient>
            <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="3.5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <marker id="emergency-route-arrow" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto" markerUnits="strokeWidth">
              <path d="M0,0 L8,4 L0,8 z" fill="#dc2626" />
            </marker>
          </defs>

          {/* Background */}
          <rect width={mapWidth} height={mapHeight} fill="#0f172a" />
          <rect width={mapWidth} height={mapHeight} fill="url(#grid)" />

          {/* VIEW 1: RV UNIVERSITY CAMPUS MASTER OVERVIEW MAP */}
          {isViewingCampusMaster && (
            <g id="campus-master-view">
              {/* Official Campus Map Background Image */}
              <image
                key={`${currentFloorId || 'campus'}-${floorPlanUrl}`}
                href={floorPlanUrl}
                x="0" 
                y="0" 
                width={mapWidth}
                height={mapHeight}
                preserveAspectRatio="none"
                opacity="0.88"
                onLoad={() => setCurrentMapImageStatus('loaded')}
                onError={() => setCurrentMapImageStatus('error')}
              />

              {/* Campus Master Title Banner */}
              <g transform="translate(40, 40)">
                <rect width="320" height="60" rx="12" fill="#333e57" fillOpacity="0.85" stroke="#334155" strokeWidth="1.5" />
                <text x="20" y="28" fill="#38bdf8" fontSize="14" fontWeight="800">RV UNIVERSITY BENGALURU</text>
                <text x="20" y="46" fill="#94a3b8" fontSize="11" fontWeight="500">Interactive Outdoor Walkway & Campus Map</text>
              </g>

              {/* Building Quick Click Overlays */}
              <g transform={`scale(${masterScaleX} ${masterScaleY})`}>
              {availableBlocks.map(block => {
                const node = currentFloorNodes.find(n =>
                  n.block_id === block.id &&
                  (n.type === 'entrance' || n.type === 'corridor_junction')
                );
                if (!node) return null;
                return (
                  <g key={`click-${node.id}`} transform={`translate(${node.x - 45}, ${node.y - 45})`}>
                    <rect 
                      width="90" 
                      height="30" 
                      rx="6" 
                      fill="#0284c7" 
                      fillOpacity="0.85" 
                      stroke="#ffffff" 
                      strokeWidth="1.5" 
                      className="cursor-pointer hover:scale-105 transition-transform"
                      onClick={() => handleSelectBlock(block.id, 0)}
                    />
                    <text 
                      x="45" 
                      y="18" 
                      fill="#ffffff" 
                      fontSize="10" 
                      fontWeight="bold" 
                      textAnchor="middle" 
                      className="pointer-events-none"
                    >
                      {block.code || block.name} ➜
                    </text>
                  </g>
                );
              })}
              </g>
            </g>
          )}

          {!isViewingCampusMaster && floorPlanUrl && (
            <image
              key={`${currentFloorId}-${floorPlanUrl}`}
              href={floorPlanUrl}
              x="0"
              y="0"
              width={mapWidth}
              height={mapHeight}
              preserveAspectRatio="none"
              opacity="0.9"
              onLoad={() => setCurrentMapImageStatus('loaded')}
              onError={() => setCurrentMapImageStatus('error')}
            />
          )}

          {/* GRAPH EDGES OVERLAY */}
          {showGraphOverlay && (
            <g id="graph-edges" opacity="0.6" transform={isViewingCampusMaster ? `scale(${masterScaleX} ${masterScaleY})` : undefined}>
              {currentFloorEdges.map(edge => {
                const u = nodes.find(n => n.id === edge.source_node_id);
                const v = nodes.find(n => n.id === edge.target_node_id);
                if (!u || !v) return null;
                const midX = (u.x + v.x) / 2;
                const midY = (u.y + v.y) / 2;
                return (
                  <g key={edge.id}>
                    <line
                      x1={u.x}
                      y1={u.y}
                      x2={v.x}
                      y2={v.y}
                      stroke={edge.type === 'staircase' ? '#f43f5e' : edge.type === 'lift' ? '#f59e0b' : '#38bdf8'}
                      strokeWidth="2.5"
                      strokeDasharray={edge.type === 'staircase' ? '4 3' : 'none'}
                    />
                    <circle cx={midX} cy={midY} r="9" fill="#1e293b" stroke="#475569" strokeWidth="1" />
                    <text x={midX} y={midY + 3.5} fill="#e2e8f0" fontSize="9" fontWeight="600" textAnchor="middle">
                      {edge.weight}
                    </text>
                  </g>
                );
              })}
            </g>
          )}

          {/* ACTIVE DIJKSTRA ROUTE PATH (GLOWING ANIMATED LINE) */}
          {currentFloorPathSegments.length > 0 && (
            <g id="active-route" filter="url(#glow)" transform={isViewingCampusMaster ? `scale(${masterScaleX} ${masterScaleY})` : undefined}>
              {currentFloorPathSegments.map((seg, idx) => (
                <g key={`path-${idx}`}>
                  {seg.index === currentInstructionIndex - 1 && (
                    <line
                      x1={seg.from.x}
                      y1={seg.from.y}
                      x2={seg.to.x}
                      y2={seg.to.y}
                      stroke="#fbbf24"
                      strokeWidth="13"
                      strokeLinecap="round"
                      opacity="0.55"
                    />
                  )}
                  <line
                    x1={seg.from.x}
                    y1={seg.from.y}
                    x2={seg.to.x}
                    y2={seg.to.y}
                    stroke={emergencyMode ? '#991b1b' : '#0284c7'}
                    strokeWidth={emergencyMode ? '11' : '9'}
                    strokeLinecap="round"
                    opacity={emergencyMode ? '0.72' : '0.4'}
                  />
                  <line
                    x1={seg.from.x}
                    y1={seg.from.y}
                    x2={seg.to.x}
                    y2={seg.to.y}
                    stroke={emergencyMode ? '#ef4444' : 'url(#routeGradient)'}
                    strokeWidth={emergencyMode ? '6' : '4.5'}
                    strokeLinecap="round"
                    markerEnd={emergencyMode ? 'url(#emergency-route-arrow)' : undefined}
                  />
                  <line
                    x1={seg.from.x}
                    y1={seg.from.y}
                    x2={seg.to.x}
                    y2={seg.to.y}
                    stroke="#ffffff"
                    strokeWidth="2.5"
                    strokeDasharray="6 8"
                    className="animate-route-dash"
                  />
                </g>
              ))}
            </g>
          )}

          {/* SIMULATED WALKING AVATAR */}
          {isSimulating && activeRoute?.pathNodes?.[simStep] && activeRoute.pathNodes[simStep].floor_id === currentFloorId && (
            <g transform={isViewingCampusMaster
              ? `translate(${activeRoute.pathNodes[simStep].x * masterScaleX}, ${activeRoute.pathNodes[simStep].y * masterScaleY})`
              : `translate(${activeRoute.pathNodes[simStep].x}, ${activeRoute.pathNodes[simStep].y})`}>
              <circle r="26" fill="#38bdf8" opacity="0.3" className="animate-ping" />
              <circle r="16" fill="#0284c7" stroke="#ffffff" strokeWidth="3" />
              <circle r="7" fill="#ffffff" />
            </g>
          )}

          {/* VERTICES / NODES ON THIS FLOOR */}
          <g id="map-nodes" transform={isViewingCampusMaster ? `scale(${masterScaleX} ${masterScaleY})` : undefined}>
            {currentFloorNodes.map(node => {
              const isStart = node.id === startNodeId;
              const isDest = node.id === destNodeId;
              const isInPath = pathNodeIds.includes(node.id);
              const isStairs = node.type === 'staircase';
              const isLift = node.type === 'lift';

              let fillColor = '#0284c7';
              if (isStart) fillColor = '#10b981';
              else if (isDest) fillColor = '#ef4444';
              else if (isLift) fillColor = '#f59e0b';
              else if (isStairs) fillColor = '#f43f5e';
              else if (node.facility_type === 'canteen') fillColor = '#ea580c';
              else if (node.facility_type === 'library') fillColor = '#059669';
              else if (node.facility_type === 'washroom') fillColor = '#0d9488';

              return (
                <g
                  key={node.id}
                  className="cursor-pointer transition-transform hover:scale-125"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedNode(node);
                    if (onNodeClick) onNodeClick(node);
                  }}
                >
                  {(isStart || isDest) && (
                    <circle cx={node.x} cy={node.y} r="18" fill={isStart ? '#10b981' : '#ef4444'} opacity="0.3" className="animate-ping" />
                  )}

                  <circle
                    cx={node.x}
                    cy={node.y}
                    r={isInPath ? "11" : "8"}
                    fill={fillColor}
                    stroke="#ffffff"
                    strokeWidth={isInPath ? "3" : "1.5"}
                  />

                  {isStart && (
                    <g transform={`translate(${node.x - 14}, ${node.y - 28})`}>
                      <rect width="28" height="15" rx="4" fill="#10b981" />
                      <text x="14" y="11" fill="#ffffff" fontSize="9" fontWeight="800" textAnchor="middle">START</text>
                    </g>
                  )}

                  {isDest && (
                    <g transform={`translate(${node.x - 14}, ${node.y - 28})`}>
                      <rect width="28" height="15" rx="4" fill="#ef4444" />
                      <text x="14" y="11" fill="#ffffff" fontSize="9" fontWeight="800" textAnchor="middle">
                        {emergencyMode ? 'EXIT' : 'DEST'}
                      </text>
                    </g>
                  )}

                 {(() => {
  const labelPositions = {
    'out-node-gate': { dx: 0, dy: 44, anchor: 'middle' },
    'out-node-walkway-south': { dx: 0, dy: 38, anchor: 'middle' },
    'out-node-grand-stairs': { dx: 0, dy: -24, anchor: 'middle' },
    'out-node-grand-ramp': { dx: 0, dy: 32, anchor: 'middle' },
    'out-node-small-mingoose': { dx: -18, dy: 32, anchor: 'end' },
    'out-node-admin': { dx: 18, dy: 28, anchor: 'start' },
    'out-node-mm-food-south': { dx: 18, dy: 32, anchor: 'start' },
    'out-node-ganesha': { dx: 0, dy: -20, anchor: 'middle' },
    'out-node-block-a': { dx: 0, dy: -20, anchor: 'middle' },
    'out-node-block-b': { dx: 0, dy: -20, anchor: 'middle' },
    'out-node-block-c': { dx: 0, dy: -20, anchor: 'middle' },
    'out-node-block-d': { dx: 0, dy: -20, anchor: 'middle' },
    'out-node-block-e': { dx: 0, dy: -20, anchor: 'middle' },
    'out-node-block-f': { dx: 0, dy: -20, anchor: 'middle' },
    'out-node-incub': { dx: 0, dy: -20, anchor: 'middle' },
    'out-node-mm-food-east': { dx: 20, dy: 28, anchor: 'start' },
    'out-node-big-mingoose': { dx: -18, dy: 30, anchor: 'end' },
    'out-node-library': { dx: 0, dy: -24, anchor: 'middle' }
  };

  const position = labelPositions[node.id] || {
    dx: 0,
    dy: 19,
    anchor: 'middle'
  };

  const label = node.name.length > 22
    ? node.name.slice(0, 20) + '…'
    : node.name;

  return (
    <text
      x={node.x + position.dx}
      y={node.y + position.dy}
      fill="#ffffff"
      fontSize="9.5"
      fontWeight="700"
      textAnchor={position.anchor}
      stroke="#0f172a"
      strokeWidth="3"
      paintOrder="stroke"
      className="select-none"
    >
      {label}
    </text>
  );
})()}

                </g>
              );
            })}
          </g>

        </svg>

        {floorPlanUrl && mapImageStatus === 'loading' && (
          <div role="status" className="absolute bottom-4 right-4 z-20 rounded-lg border border-slate-600 bg-slate-900/95 px-3 py-2 text-xs text-white shadow-lg">
            Loading floor plan...
          </div>
        )}
        {!isViewingCampusMaster && !floorPlanUrl && (
          <div
            role={currentFloorObj?.map_image_error ? 'alert' : 'status'}
            className={`absolute bottom-4 right-4 z-20 max-w-xs rounded-lg border bg-slate-900/95 px-3 py-2 text-xs shadow-lg ${
              currentFloorObj?.map_image_error
                ? 'border-amber-500/60 text-amber-100'
                : 'border-slate-600 text-slate-200'
            }`}
          >
            {currentFloorObj?.map_image_error ||
              `No floor plan uploaded for ${currentFloorObj?.name || 'this floor'}. Markers and routes remain available.`}
          </div>
        )}
        {floorPlanUrl && mapImageStatus === 'error' && (
          <div role="alert" className="absolute bottom-4 right-4 z-20 max-w-xs rounded-lg border border-rose-500/60 bg-slate-900/95 px-3 py-2 text-xs text-rose-200 shadow-lg">
            {`The configured map image could not be loaded${currentFloorObj?.name ? ` for ${currentFloorObj.name}` : ''}. Markers and routes remain available.`}
          </div>
        )}

        {/* Selected Node Card Overlay */}
        {selectedNode && (
          <div className="absolute bottom-4 left-4 right-4 max-w-md mx-auto bg-slate-900/95 backdrop-blur-md p-4 rounded-xl border border-slate-700 shadow-2xl text-white z-30 animate-in fade-in">
            <div className="flex items-start justify-between">
              <div>
                <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-sky-500/20 text-sky-400 border border-sky-500/30">
                  {selectedNode.type} {selectedNode.facility_type ? `• ${selectedNode.facility_type}` : ''}
                </span>
                <h3 className="font-bold text-base text-white mt-1">{selectedNode.name}</h3>
                <p className="text-xs text-slate-300 mt-0.5">{selectedNode.description}</p>
                <div className="flex items-center space-x-2 mt-2 text-[11px] text-slate-400">
                  <span>Code: <strong className="text-slate-200">{selectedNode.code}</strong></span>
                  <span>•</span>
                  <span>Accessible: <strong className={selectedNode.is_accessible ? "text-emerald-400" : "text-rose-400"}>
                    {selectedNode.is_accessible ? "Yes (Step-Free)" : "Stairs Only"}
                  </strong></span>
                </div>
              </div>
              <button onClick={() => setSelectedNode(null)} className="text-slate-400 hover:text-white p-1 rounded-lg">✕</button>
            </div>

            <div className="flex items-center space-x-2 mt-3 pt-3 border-t border-slate-800">
              <button
                onClick={() => {
                  setStartNodeId(selectedNode.id);
                  setSelectedNode(null);
                }}
                className="flex-1 py-1.5 px-3 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white flex items-center justify-center space-x-1.5 transition-colors"
              >
                <MapPin className="w-3.5 h-3.5" />
                <span>Set Start Point</span>
              </button>
              <button
                onClick={() => {
                  setDestNodeId(selectedNode.id);
                  setSelectedNode(null);
                }}
                className="flex-1 py-1.5 px-3 rounded-lg text-xs font-semibold bg-sky-600 hover:bg-sky-500 text-white flex items-center justify-center space-x-1.5 transition-colors"
              >
                <Flag className="w-3.5 h-3.5" />
                <span>Set Destination</span>
              </button>
            </div>
          </div>
        )}

      </div>

      {/* Map Legend Footer */}
      <div className="bg-slate-950/80 backdrop-blur-md px-4 py-2 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
        <div className="flex items-center space-x-4">
          <div className="flex items-center space-x-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block"></span>
            <span>Start</span>
          </div>
          <div className="flex items-center space-x-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500 inline-block"></span>
            <span>Destination</span>
          </div>
          <div className="flex items-center space-x-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block"></span>
            <span>♿ Accessible Elevator</span>
          </div>
          <div className="flex items-center space-x-1.5 hidden sm:flex">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-400 inline-block"></span>
            <span>Staircase</span>
          </div>
        </div>

        <div className="text-[11px] text-slate-500">
          Click any room or building to set route
        </div>
      </div>

    </div>
  );
}
