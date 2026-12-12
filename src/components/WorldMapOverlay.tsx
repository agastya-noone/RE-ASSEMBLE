import { useMemo, useRef, useState } from 'react';
import { Check, Crosshair, LocateFixed, Map as MapIcon, Minus, Plus, X } from 'lucide-react';
import type { MapMarker, MapSnapshot } from '../game/MapSystem';
import { formatDistance } from '../game/MapSystem';

interface WorldMapOverlayProps {
  map: MapSnapshot;
  onClose: () => void;
}

const kindSymbols: Record<MapMarker['kind'], string> = {
  story: '◆',
  landmark: '●',
  collectible: '✦',
  puzzle: '⬡',
  checkpoint: '✚',
  exit: '▲',
};

function mapPoint(map: MapSnapshot, x: number, z: number) {
  const scale = Math.min(1000 / (map.maxX - map.minX), 600 / (map.maxZ - map.minZ));
  const offsetX = (1000 - (map.maxX - map.minX) * scale) / 2;
  const offsetY = (600 - (map.maxZ - map.minZ) * scale) / 2;
  return {
    x: offsetX + (x - map.minX) * scale,
    y: offsetY + (z - map.minZ) * scale,
  };
}

export function WorldMapOverlay({ map, onClose }: WorldMapOverlayProps) {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [selected, setSelected] = useState<MapMarker | null>(null);
  const drag = useRef<{ id: number; x: number; y: number; startX: number; startY: number } | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinchDistance = useRef<number | null>(null);

  const visibleMarkers = useMemo(() => map.markers.filter((marker) => marker.status !== 'undiscovered'), [map.markers]);
  const playerPoint = mapPoint(map, map.player.x, map.player.z);

  const changeZoom = (next: number) => setZoom(Math.max(0.75, Math.min(2.8, next)));
  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.current.size === 1) {
      drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, startX: pan.x, startY: pan.y };
    } else if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinchDistance.current = Math.hypot(a.x - b.x, a.y - b.y);
      drag.current = null;
    }
  };
  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(event.pointerId)) return;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      const nextDistance = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinchDistance.current) changeZoom(zoom * (nextDistance / pinchDistance.current));
      pinchDistance.current = nextDistance;
      return;
    }
    if (!drag.current || drag.current.id !== event.pointerId) return;
    const rect = event.currentTarget.getBoundingClientRect();
    setPan({
      x: drag.current.startX + ((event.clientX - drag.current.x) / rect.width) * 1000,
      y: drag.current.startY + ((event.clientY - drag.current.y) / rect.height) * 600,
    });
  };
  const onPointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    pointers.current.delete(event.pointerId);
    if (pointers.current.size < 2) pinchDistance.current = null;
    if (drag.current?.id === event.pointerId) drag.current = null;
  };

  const getMarkerClass = (marker: MapMarker) => {
    if (marker.status === 'active') return 'fill-cyan-300 stroke-white text-slate-950';
    if (marker.status === 'other-timeline') return 'fill-amber-300 stroke-amber-100 text-slate-950';
    if (marker.status === 'completed') return 'fill-emerald-400/80 stroke-emerald-100 text-slate-950';
    if (marker.kind === 'collectible') return 'fill-amber-300 stroke-amber-100 text-slate-950';
    return 'fill-slate-800 stroke-cyan-300 text-cyan-100';
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#030a11]/90 p-2 backdrop-blur-md sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="World map"
      style={{
        paddingTop: 'max(0.5rem, env(safe-area-inset-top))',
        paddingRight: 'max(0.5rem, env(safe-area-inset-right))',
        paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))',
        paddingLeft: 'max(0.5rem, env(safe-area-inset-left))',
      }}
    >
      <div className="flex h-full max-h-[950px] w-full max-w-[1500px] flex-col overflow-hidden rounded-xl border border-cyan-300/25 bg-[#08121c]/95 shadow-[0_0_70px_rgba(8,145,178,0.12)]">
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-cyan-300/15 px-4 py-3 sm:px-7 sm:py-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-cyan-300/30 bg-cyan-400/10 text-cyan-200">
              <MapIcon className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h1 className="font-display text-sm font-bold tracking-[0.22em] text-cyan-100 sm:text-lg">WORLD MAP</h1>
              <p className="truncate text-[10px] tracking-[0.18em] text-slate-400 sm:text-xs">{map.regionName}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden rounded border border-amber-300/25 bg-amber-300/5 px-3 py-1.5 text-[10px] font-semibold tracking-widest text-amber-200 sm:inline">
              TIMELINE: {map.timeline.toUpperCase()}
            </span>
            <button type="button" onClick={onClose} aria-label="Close map" className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 text-slate-200 hover:border-cyan-300/50 hover:text-cyan-100">
              <X className="h-5 w-5" />
            </button>
          </div>
        </header>

        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          <section className="relative min-h-0 flex-1 overflow-hidden bg-[#07111a]">
            <div className="absolute left-3 top-3 z-10 rounded border border-white/10 bg-[#07111a]/80 px-2.5 py-1.5 font-mono-tabular text-[9px] uppercase tracking-wider text-slate-400 sm:left-5 sm:top-5 sm:text-[10px]">
              World-coordinate schematic · routes not mapped
            </div>
            <div className="absolute right-3 top-3 z-10 flex h-10 w-10 flex-col items-center justify-center rounded-full border border-cyan-300/20 bg-[#07111a]/85 text-cyan-200 sm:right-5 sm:top-5">
              <span className="text-[9px] font-bold">N</span>
              <span className="-mt-1 text-xs">↑</span>
            </div>
            <div
              className="absolute inset-0 touch-none cursor-grab active:cursor-grabbing"
              onWheel={(event) => {
                event.preventDefault();
                changeZoom(zoom * (event.deltaY < 0 ? 1.12 : 0.9));
              }}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
              onDoubleClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); }}
            >
              <svg viewBox="0 0 1000 600" className="h-full w-full" aria-label={`${map.regionName} map`} preserveAspectRatio="xMidYMid meet">
                <defs>
                  <pattern id="world-map-grid" width="50" height="50" patternUnits="userSpaceOnUse">
                    <path d="M 50 0 L 0 0 0 50" fill="none" stroke="#164253" strokeWidth="0.8" opacity="0.35" />
                  </pattern>
                  <radialGradient id="world-map-glow">
                    <stop offset="0%" stopColor="#0e7490" stopOpacity="0.15" />
                    <stop offset="100%" stopColor="#07111a" stopOpacity="0" />
                  </radialGradient>
                </defs>
                <rect width="1000" height="600" fill="url(#world-map-grid)" />
                <rect width="1000" height="600" fill="url(#world-map-glow)" />
                <g transform={`translate(${pan.x} ${pan.y}) translate(500 300) scale(${zoom}) translate(-500 -300)`}>
                  {visibleMarkers.map((marker) => {
                    const point = mapPoint(map, marker.x, marker.z);
                    return (
                      <g
                        key={marker.id}
                        transform={`translate(${point.x} ${point.y})`}
                        onPointerDown={(event) => event.stopPropagation()}
                        onClick={(event) => { event.stopPropagation(); setSelected(marker); }}
                        className="cursor-pointer"
                        role="button"
                        aria-label={`Inspect ${marker.name}`}
                      >
                        {marker.status === 'active' && <circle r="19" fill="none" stroke="#67e8f9" strokeWidth="1.5" opacity="0.7"><animate attributeName="r" values="11;21;11" dur="2.4s" repeatCount="indefinite" /></circle>}
                        {marker.status === 'other-timeline' && <circle r="15" fill="none" stroke="#fbbf24" strokeWidth="1.5" strokeDasharray="3 3" />}
                        <circle r="12" className={getMarkerClass(marker)} strokeWidth="2" />
                        <text textAnchor="middle" dominantBaseline="central" className={getMarkerClass(marker)} fontSize="11" fontWeight="bold" pointerEvents="none">{kindSymbols[marker.kind]}</text>
                        {marker.edge && <path d="M0 -7 L4 1 L0 -1 L-4 1 Z" transform={`rotate(${(map.navigation.bearing * 180) / Math.PI})`} fill="#07111a" stroke="#fff" strokeWidth="0.8" pointerEvents="none" />}
                        <text x="16" y="4" fill="#d9edf2" fontSize="11" fontFamily="system-ui" paintOrder="stroke" stroke="#07111a" strokeWidth="3" pointerEvents="none">{marker.name}</text>
                      </g>
                    );
                  })}
                  <g transform={`translate(${playerPoint.x} ${playerPoint.y}) rotate(${180 - (map.player.yaw * 180) / Math.PI})`}>
                    <circle r="16" fill="rgba(34,211,238,.13)" stroke="#67e8f9" strokeWidth="1.5" />
                    <path d="M0 -12 L7 8 L0 4 L-7 8 Z" fill="#e0fbff" stroke="#22d3ee" strokeWidth="1.5" />
                  </g>
                </g>
              </svg>
            </div>

            <div className="absolute bottom-3 left-3 flex items-center gap-1.5 sm:bottom-5 sm:left-5">
              <button type="button" onClick={() => changeZoom(zoom / 1.2)} aria-label="Zoom out" className="map-control"><Minus className="h-4 w-4" /></button>
              <span className="min-w-12 text-center font-mono-tabular text-[10px] text-slate-300">{Math.round(zoom * 100)}%</span>
              <button type="button" onClick={() => changeZoom(zoom * 1.2)} aria-label="Zoom in" className="map-control"><Plus className="h-4 w-4" /></button>
              <button type="button" onClick={() => {
                const player = mapPoint(map, map.player.x, map.player.z);
                setPan({ x: -(player.x - 500) * zoom, y: -(player.y - 300) * zoom });
                setSelected(null);
              }} className="map-control ml-1 gap-1.5 px-2.5 text-[10px]">
                <LocateFixed className="h-3.5 w-3.5" /> Recenter
              </button>
            </div>
          </section>

          <aside className="touch-scroll-panel flex max-h-[42vh] shrink-0 flex-col border-t border-cyan-300/15 bg-[#0a1621] lg:max-h-none lg:w-[330px] lg:border-l lg:border-t-0 xl:w-[370px]">
            <div className="border-b border-white/8 p-4 sm:p-5">
              <div className="flex items-center gap-2 text-[10px] font-semibold tracking-[0.18em] text-cyan-300">
                <Crosshair className="h-3.5 w-3.5" /> ACTIVE OBJECTIVE
              </div>
              <h2 className="mt-2 text-sm font-semibold text-slate-100">{map.objective?.name ?? 'No active destination'}</h2>
              <div className="mt-3 flex items-end justify-between gap-3">
                <div>
                  <p className="font-mono-tabular text-2xl font-semibold text-cyan-100">{formatDistance(map.navigation.distance)} m</p>
                  <p className="mt-1 text-[10px] uppercase tracking-widest text-slate-500">Straight-line distance</p>
                </div>
                <span className="rounded border border-cyan-300/20 bg-cyan-300/5 px-2.5 py-1.5 text-right text-xs font-medium text-cyan-100">
                  <span className="block">WORLD · {map.navigation.direction}</span>
                  <span className="block text-[10px] text-slate-400">FACING · {map.navigation.relativeDirection}</span>
                </span>
              </div>
              <p className="mt-2 text-[10px] leading-relaxed text-slate-500">
                {map.objective?.timeline !== undefined &&
                map.objective.timeline !== 'both' &&
                map.objective.timeline !== map.timeline
                  ? `This destination is in the ${map.objective.timeline.toUpperCase()} and is unavailable in the current timeline. `
                  : ''}
                {map.markers.find((marker) => marker.id === 'active-objective')?.edge
                  ? 'Destination is beyond this region; the edge marker points toward it. '
                  : ''}
                No route graph is available. Direction and distance use live world coordinates; no traversable path is implied.
              </p>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
              {selected ? (
                <div className="mb-5 rounded-lg border border-cyan-300/20 bg-cyan-300/5 p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[10px] font-semibold tracking-widest text-cyan-300">{selected.kind.toUpperCase()}</p>
                      <h3 className="mt-1 text-sm font-semibold text-white">{selected.name}</h3>
                    </div>
                    <button type="button" onClick={() => setSelected(null)} aria-label="Dismiss marker details" className="text-slate-500 hover:text-white"><X className="h-4 w-4" /></button>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-slate-300">{selected.description}</p>
                  <p className="mt-2 font-mono-tabular text-[10px] text-slate-500">X {selected.x.toFixed(1)} · Z {selected.z.toFixed(1)}</p>
                </div>
              ) : null}
              <h3 className="mb-3 text-[10px] font-semibold tracking-[0.18em] text-slate-400">LEGEND</h3>
              <div className="grid grid-cols-2 gap-x-3 gap-y-2.5 text-[11px] text-slate-300">
                {([
                  ['◆', 'Story discovery', 'text-cyan-200'],
                  ['●', 'Landmark', 'text-slate-200'],
                  ['✦', 'Collectible', 'text-amber-200'],
                  ['⬡', 'Puzzle mechanism', 'text-cyan-200'],
                  ['✚', 'Checkpoint', 'text-emerald-200'],
                  ['▲', 'Exit / entrance', 'text-cyan-200'],
                  ['░', 'Undiscovered sector', 'text-slate-500'],
                ] as const).map(([symbol, label, color]) => <div key={label} className="flex items-center gap-2"><span className={`${color} text-sm`}>{symbol}</span>{label}</div>)}
                <div className="col-span-2 flex items-center gap-2"><span className="flex h-4 w-4 items-center justify-center rounded-full border border-emerald-300 text-[9px] text-emerald-200"><Check className="h-2.5 w-2.5" /></span> Completed / collected</div>
                <div className="col-span-2 flex items-center gap-2"><span className="text-cyan-100">▲</span> R-07 position and facing</div>
              </div>
              <div className="mt-5 border-t border-white/8 pt-4">
                <h3 className="mb-2 text-[10px] font-semibold tracking-[0.18em] text-slate-400">LOCATIONS</h3>
                <div className="space-y-1">
                  {visibleMarkers.filter((marker) => marker.id !== 'active-objective').map((marker) => (
                    <button key={marker.id} type="button" onClick={() => setSelected(marker)} className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-left hover:bg-white/5">
                      <span className={`w-5 text-center ${marker.status === 'completed' ? 'text-emerald-300' : marker.kind === 'collectible' ? 'text-amber-300' : 'text-cyan-200'}`}>{marker.status === 'completed' ? '✓' : kindSymbols[marker.kind]}</span>
                      <span className={`min-w-0 flex-1 truncate text-xs ${marker.status === 'completed' ? 'text-slate-500 line-through' : 'text-slate-200'}`}>{marker.name}</span>
                      {marker.timeline !== 'both' && <span className="text-[9px] uppercase tracking-wider text-amber-300/80">{marker.timeline}</span>}
                    </button>
                  ))}
                </div>
                <p className="mt-3 text-[10px] text-slate-600">Explore nearby to discover additional locations. Map progress is saved with your campaign.</p>
              </div>
            </div>
          </aside>
        </div>
        <footer className="flex shrink-0 items-center justify-between gap-3 border-t border-cyan-300/15 px-4 py-2 text-[9px] tracking-wider text-slate-500 sm:px-6 sm:text-[10px]">
          <span className="truncate">R-07 · {map.player.x.toFixed(1)}, {map.player.z.toFixed(1)}</span>
          <span className="hidden sm:inline">DRAG TO PAN · WHEEL / PINCH TO ZOOM</span>
          <span className="shrink-0">{map.discoveredIds.length} DISCOVERED</span>
        </footer>
        {map.discoveryNotice && (
          <div className="absolute left-1/2 top-20 z-20 -translate-x-1/2 rounded-lg border border-cyan-300/35 bg-[#0b1a26]/95 px-4 py-2 text-center text-xs text-cyan-100 shadow-xl">
            Location discovered: <strong>{map.discoveryNotice}</strong>
          </div>
        )}
      </div>
    </div>
  );
}
