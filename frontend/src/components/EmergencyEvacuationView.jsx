
import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Flame,
  MapPin,
  PhoneCall,
  ShieldAlert,
  ShieldCheck,
  Clock,
  Route,
  Building2
} from 'lucide-react';
import { calculateEmergencyRoutes } from '../services/api';

function isUnavailable(node) {
  return (
    node.is_available === false ||
    node.is_available === 0 ||
    node.is_available === '0' ||
    node.availability_status === 'unavailable'
  );
}

function formatWalkingTime(seconds) {
  const total = Number(seconds || 0);
  const minutes = Math.floor(total / 60);
  const remainingSeconds = Math.round(total % 60);

  return minutes
    ? `~${minutes} min ${remainingSeconds} sec`
    : `~${remainingSeconds} sec`;
}

export default function EmergencyEvacuationView({
  nodes = [],
  currentStartId,
  hotlines = [],
  hotlinesError = '',
  onTriggerEvacuation
}) {
  const [selectedRoomId, setSelectedRoomId] = useState(currentStartId || '');
  const [routeData, setRouteData] = useState(null);
  const [loadingRoutes, setLoadingRoutes] = useState(false);
  const [routeError, setRouteError] = useState('');

  useEffect(() => {
    if (
      currentStartId &&
      nodes.some(node => node.id === currentStartId && !isUnavailable(node))
    ) {
      setSelectedRoomId(currentStartId);
    }
  }, [currentStartId, nodes]);

  useEffect(() => {
    let active = true;

    if (!selectedRoomId) {
      setRouteData(null);
      setRouteError('');
      return () => {
        active = false;
      };
    }

    setLoadingRoutes(true);
    setRouteError('');

    calculateEmergencyRoutes(selectedRoomId)
      .then(data => {
        if (!active) return;
        setRouteData(data);
      })
      .catch(error => {
        if (!active) return;
        setRouteData(null);
        setRouteError(error.message || 'Could not calculate evacuation route.');
      })
      .finally(() => {
        if (active) setLoadingRoutes(false);
      });

    return () => {
      active = false;
    };
  }, [selectedRoomId]);

  const sourceNode = nodes.find(node => node.id === selectedRoomId);
  const destination = nodes.find(node => node.id === 'out-node-gate');

  const selectedRoute = routeData?.nearest || routeData?.routes?.[0] || null;
  const route = selectedRoute?.route;

  const distance = Number(route?.totalCost || 0);
  const walkingTime = formatWalkingTime(route?.walkingTimeSeconds);

  const routeInstructions = route?.instructions || [];

  return (
    <section className="space-y-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-md sm:p-6">

      <header className="border-b border-slate-100 pb-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-3 py-1 text-[11px] font-bold text-rose-700">
            <Flame className="h-3.5 w-3.5" />
            Campus Evacuation
          </span>

          <h2 className="text-base font-bold text-slate-900">
            Emergency Evacuation & Safe Exit Route
          </h2>
        </div>

        <p className="mt-2 text-xs text-slate-600">
          Select your current campus location to calculate a route to the Main
          Campus Gate shown on the campus reference map.
        </p>

        <label className="mt-4 block max-w-xl text-xs font-semibold text-slate-700">
          Your current location

          <select
            value={selectedRoomId}
            onChange={event => setSelectedRoomId(event.target.value)}
            className="mt-2 block min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="">Select your current location</option>

            {nodes
              .filter(node => !isUnavailable(node))
              .map(node => (
                <option key={node.id} value={node.id}>
                  {node.name} ({node.floor_id})
                </option>
              ))}
          </select>
        </label>
      </header>

      <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
        <p>
          Do not use elevators during an evacuation. Follow official campus
          instructions and posted safety signs. This digital route is
          supplementary.
        </p>
      </div>

      {!destination ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
          <AlertTriangle className="mr-2 inline h-5 w-5" />
          Main Campus Gate destination is missing from the campus data.
        </div>
      ) : (
        <>
          {routeError && (
            <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
              {routeError}
            </div>
          )}

          {loadingRoutes && (
            <div className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">
              Calculating evacuation route...
            </div>
          )}

          {!loadingRoutes && !routeError && route && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-gradient-to-r from-rose-600 to-orange-600 p-4 text-white shadow-md">
                <div className="flex items-center gap-3">
                  <div className="rounded-xl bg-white/20 p-3">
                    <ShieldCheck className="h-7 w-7" />
                  </div>

                  <div>
                    <h3 className="text-sm font-bold">
                      Evacuation Route Calculated
                    </h3>

                    <p className="mt-1 text-xs text-white/90">
                      From {sourceNode?.name || 'Selected location'} to{' '}
                      {selectedRoute.exit.name}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={!route.success}
                  onClick={() =>
                    onTriggerEvacuation(selectedRoomId, selectedRoute)
                  }
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-white px-4 py-2 text-xs font-bold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                >
                  Plot evacuation on map
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-xl border border-rose-100 bg-rose-50 p-4">
                  <p className="flex items-center gap-2 text-[10px] font-bold uppercase text-rose-600">
                    <Route className="h-4 w-4" />
                    Escape distance
                  </p>
                  <p className="mt-2 text-xl font-bold text-rose-900">
                    {distance} m
                  </p>
                </div>

                <div className="rounded-xl border border-amber-100 bg-amber-50 p-4">
                  <p className="flex items-center gap-2 text-[10px] font-bold uppercase text-amber-700">
                    <Clock className="h-4 w-4" />
                    Estimated time
                  </p>
                  <p className="mt-2 text-xl font-bold text-amber-900">
                    {walkingTime}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <p className="flex items-center gap-2 text-[10px] font-bold uppercase text-slate-600">
                    <ShieldAlert className="h-4 w-4" />
                    Elevator rule
                  </p>
                  <p className="mt-2 text-sm font-bold text-rose-700">
                    Lifts excluded
                  </p>
                </div>

                <div className="rounded-xl border border-emerald-100 bg-emerald-50 p-4">
                  <p className="flex items-center gap-2 text-[10px] font-bold uppercase text-emerald-700">
                    <MapPin className="h-4 w-4" />
                    Destination
                  </p>
                  <p className="mt-2 text-sm font-bold text-emerald-900">
                    {selectedRoute.exit.name}
                  </p>
                </div>
              </div>

              <section>
                <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900">
                  <Route className="h-4 w-4 text-rose-600" />
                  Step-by-Step Evacuation Instructions
                </h3>

                <ol className="max-w-2xl space-y-2">
                  {routeInstructions.map((step, index) => (
                    <li
                      key={`${selectedRoute.exit.id}-${index}`}
                      className="flex gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3"
                    >
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-rose-600 text-xs font-bold text-white">
                        {step.step || index + 1}
                      </span>

                      <span className="pt-1 text-xs text-slate-700">
                        {step.text}
                      </span>
                    </li>
                  ))}
                </ol>
              </section>
            </>
          )}

          {!loadingRoutes && !routeError && !route && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
              No route is available from this location to Main Campus Gate.
              Follow posted campus safety instructions.
            </div>
          )}
        </>
      )}

      <section className="border-t border-slate-100 pt-5">
        <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900">
          <PhoneCall className="h-4 w-4 text-emerald-600" />
          Campus Emergency Hotline Directory
        </h3>

        {hotlinesError ? (
          <p className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
            The hotline directory could not be loaded. Follow campus signage
            or contact campus staff.
          </p>
        ) : hotlines.length === 0 ? (
          <p className="text-xs text-slate-600">
            No hotline numbers are configured.
          </p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {hotlines.map(hotline => (
              <li
                key={hotline.id}
                className="rounded-xl border border-slate-200 bg-slate-50 p-4"
              >
                <p className="text-[10px] font-bold uppercase text-slate-500">
                  {hotline.description || 'Campus emergency contact'}
                </p>

                <p className="mt-2 text-xs font-bold text-slate-900">
                  {hotline.name}
                </p>

                <a
                  className="mt-2 inline-block text-sm font-bold text-emerald-700"
                  href={`tel:${hotline.phone}`}
                >
                  {hotline.phone}
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>
    </section>
  );
}
