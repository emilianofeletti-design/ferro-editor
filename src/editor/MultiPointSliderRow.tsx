import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  FlipHorizontal2,
  GitCommitHorizontal,
  Plus,
  Trash2,
} from 'lucide-react';
import { evaluateParameterCurve } from '../core/motionEditorEngine';
import type { CurvePoint } from '../types/motion';

export interface MultiPointSliderRowProps {
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  points?: CurvePoint[];
  timelineU: number;
  formatValue: (v: number) => string;
  onChangeValue: (v: number) => void;
  onChangePoints: (pts: CurvePoint[] | undefined) => void;
  onSeekTimeline: (u: number) => void;
  forceExpandNonce?: number;
}

let curvePointSeq = 0;

function snapValue(val: number, min: number, max: number, step: number): number {
  const safeVal = Number.isFinite(val) ? val : min;
  const clamped = Math.max(min, Math.min(max, safeVal));
  const decimals = step < 0.01 ? 3 : step < 0.1 ? 2 : step < 1 ? 1 : 0;
  const snapped = Math.round(clamped / step) * step;
  return Number(Math.max(min, Math.min(max, snapped)).toFixed(decimals));
}

function defaultPointLabel(p: number): string {
  const pct = Math.round(p * 100);
  if (pct <= 2) return 'Inizio';
  if (pct >= 98) return 'Fine';
  if (Math.abs(pct - 50) <= 2) return 'Centrale';
  if (Math.abs(pct - 25) <= 2) return 'Discesa';
  if (Math.abs(pct - 75) <= 2) return 'Risalita';
  return `Punto ${pct}%`;
}

export function buildPresetPoints(
  positions: number[],
  sampler: (p: number) => number,
  min: number,
  max: number,
  step: number,
  prefix = 'pt'
): CurvePoint[] {
  return positions.map((p, idx) => ({
    id: `${prefix}_${idx}_${Math.round(p * 100)}`,
    p,
    value: snapValue(sampler(p), min, max, step),
    label: defaultPointLabel(p),
  }));
}

export const MultiPointSliderRow: React.FC<MultiPointSliderRowProps> = ({
  label,
  min,
  max,
  step,
  value,
  points,
  timelineU,
  formatValue,
  onChangeValue,
  onChangePoints,
  onSeekTimeline,
  forceExpandNonce = 0,
}) => {
  const hasCurve = Array.isArray(points) && points.length >= 2;
  const [expanded, setExpanded] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const draggingIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (forceExpandNonce > 0 && hasCurve) {
      setExpanded(true);
    }
  }, [forceExpandNonce, hasCurve]);

  const sortedPoints = useMemo(() => {
    if (!hasCurve || !points) return [];
    return [...points].sort((a, b) => a.p - b.p);
  }, [hasCurve, points]);

  const liveValue = useMemo(
    () => (hasCurve ? evaluateParameterCurve(sortedPoints, value, timelineU) : value),
    [hasCurve, sortedPoints, value, timelineU]
  );

  // Switch from 1-point slider to 3-point curve (Inizio 0%, Centrale 50%, Fine 100%)
  const enableMultiPoint = () => {
    const initial = buildPresetPoints([0, 0.5, 1], () => value, min, max, step, 'mp');
    onChangePoints(initial);
    setSelectedId(initial[1].id);
    setExpanded(true);
  };

  const applyPointCountTemplate = (positions: number[]) => {
    const next = buildPresetPoints(
      positions,
      (p) => (hasCurve ? evaluateParameterCurve(sortedPoints, value, p) : value),
      min,
      max,
      step,
      `tpl${positions.length}`
    );
    onChangePoints(next);
    const midIdx = Math.floor(next.length / 2);
    setSelectedId(next[midIdx]?.id ?? null);
  };

  const addPointAtPlayhead = () => {
    const p = Number(Math.max(0, Math.min(1, timelineU)).toFixed(2));
    const existing = sortedPoints.find((pt) => Math.abs(pt.p - p) < 0.03);
    if (existing) {
      setSelectedId(existing.id);
      onSeekTimeline(existing.p);
      return;
    }
    const sampled = snapValue(
      hasCurve ? evaluateParameterCurve(sortedPoints, value, p) : value,
      min,
      max,
      step
    );
    curvePointSeq += 1;
    const newPt: CurvePoint = {
      id: `pt_${Date.now().toString(36)}_${curvePointSeq.toString(36)}`,
      p,
      value: sampled,
      label: defaultPointLabel(p),
    };
    const next = [...sortedPoints, newPt].sort((a, b) => a.p - b.p);
    onChangePoints(next);
    setSelectedId(newPt.id);
  };

  const updatePoint = (id: string, patch: Partial<CurvePoint>) => {
    const next = sortedPoints
      .map((pt) => {
        if (pt.id !== id) return pt;
        const nextP =
          patch.p !== undefined ? Number(Math.max(0, Math.min(1, patch.p)).toFixed(2)) : pt.p;
        const nextVal =
          patch.value !== undefined ? snapValue(patch.value, min, max, step) : pt.value;
        return {
          ...pt,
          ...patch,
          p: nextP,
          value: nextVal,
          label: patch.p !== undefined ? defaultPointLabel(nextP) : pt.label,
        };
      })
      .sort((a, b) => a.p - b.p);
    onChangePoints(next);
  };

  const deletePoint = (id: string) => {
    if (sortedPoints.length <= 2) return;
    const next = sortedPoints.filter((pt) => pt.id !== id);
    onChangePoints(next);
    if (selectedId === id) setSelectedId(next[0]?.id ?? null);
  };

  const mirrorSymmetric = () => {
    if (!hasCurve) return;
    const next = sortedPoints.map((pt) => {
      if (pt.p <= 0.501) return pt;
      const mirrorP = Number((1 - pt.p).toFixed(3));
      const mirroredVal = snapValue(
        evaluateParameterCurve(sortedPoints, value, mirrorP),
        min,
        max,
        step
      );
      return { ...pt, value: mirroredVal };
    });
    onChangePoints(next);
  };

  const collapseToSinglePoint = () => {
    const flatVal = snapValue(liveValue, min, max, step);
    onChangePoints(undefined);
    onChangeValue(flatVal);
    setExpanded(false);
    setSelectedId(null);
  };

  // SVG layout geometry
  const W = 280;
  const H = 66;
  const padX = 10;
  const padY = 9;
  const plotW = W - padX * 2;
  const plotH = H - padY * 2;
  const spanV = Math.max(1e-5, max - min);

  const toX = (p: number) => padX + Math.max(0, Math.min(1, p)) * plotW;
  const toY = (v: number) => padY + (1 - (Math.max(min, Math.min(max, v)) - min) / spanV) * plotH;
  const fromClientXY = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { p: timelineU, val: liveValue };
    const rect = svg.getBoundingClientRect();
    const nx = ((clientX - rect.left) / Math.max(1, rect.width)) * W;
    const ny = ((clientY - rect.top) / Math.max(1, rect.height)) * H;
    const p = Math.max(0, Math.min(1, (nx - padX) / plotW));
    const normY = 1 - (ny - padY) / plotH;
    const val = snapValue(min + normY * spanV, min, max, step);
    return { p: Number(p.toFixed(2)), val };
  };

  const svgCurve = useMemo(() => {
    if (!hasCurve) return null;
    const samples = 49;
    const zeroY = toY(Math.max(min, Math.min(max, 0)));
    const pts: string[] = [];
    for (let i = 0; i < samples; i++) {
      const u = i / (samples - 1);
      const v = evaluateParameterCurve(sortedPoints, value, u);
      pts.push(`${i === 0 ? 'M' : 'L'} ${toX(u).toFixed(1)} ${toY(v).toFixed(1)}`);
    }
    const linePath = pts.join(' ');
    const areaPath = `${linePath} L ${toX(1).toFixed(1)} ${zeroY.toFixed(1)} L ${toX(0).toFixed(1)} ${zeroY.toFixed(1)} Z`;
    return { linePath, areaPath, zeroY };
  }, [hasCurve, sortedPoints, value, min, max]);

  const handleSvgPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    const target = e.target as Element;
    const ptId = target.getAttribute('data-point-id');
    if (ptId) {
      e.stopPropagation();
      draggingIdRef.current = ptId;
      setSelectedId(ptId);
      const pt = sortedPoints.find((k) => k.id === ptId);
      if (pt) onSeekTimeline(pt.p);
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }
    // Clicking empty graph space scrubs the 3D playhead to inspect that instant
    const { p } = fromClientXY(e.clientX, e.clientY);
    onSeekTimeline(p);
  };

  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const dragId = draggingIdRef.current;
    if (!dragId) return;
    const pt = sortedPoints.find((k) => k.id === dragId);
    if (!pt) return;
    const { p, val } = fromClientXY(e.clientX, e.clientY);
    const isEndpoint = pt.p <= 0.005 || pt.p >= 0.995;
    const nextP = isEndpoint ? pt.p : Math.max(0.03, Math.min(0.97, p));
    updatePoint(dragId, { p: nextP, value: val });
    onSeekTimeline(nextP);
  };

  const handleSvgPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (draggingIdRef.current) {
      draggingIdRef.current = null;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    }
  };

  return (
    <div className="space-y-1.5">
      {/* Header Row */}
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="text-slate-300 font-medium truncate">{label}</span>
        <div className="flex items-center gap-1.5 shrink-0">
          <span
            className={`font-mono-tabular ${hasCurve ? 'text-amber-300 font-medium' : 'text-slate-200'}`}
          >
            {formatValue(liveValue)}
          </span>
          {!hasCurve ? (
            <button
              type="button"
              onClick={enableMultiPoint}
              title="Imposta più punti (iniziale, centrale, finale) lungo la ripetizione"
              className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-medium rounded border border-white/[0.08] bg-[#131926] text-slate-400 hover:border-amber-500/50 hover:text-amber-300 transition-colors cursor-pointer"
            >
              <GitCommitHorizontal className="w-3 h-3" />
              <span>Punti</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              title="Mostra o nascondi curva multipunto"
              className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-medium rounded border border-amber-500/50 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25 transition-colors cursor-pointer"
            >
              <GitCommitHorizontal className="w-3 h-3" />
              <span>{sortedPoints.length} pt</span>
              {expanded ? (
                <ChevronUp className="w-2.5 h-2.5" />
              ) : (
                <ChevronDown className="w-2.5 h-2.5" />
              )}
            </button>
          )}
        </div>
      </div>

      {/* Mode A: Classic 1-Point Slider */}
      {!hasCurve && (
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => {
            const parsed = parseFloat(e.target.value);
            if (Number.isFinite(parsed)) onChangeValue(parsed);
          }}
          className="w-full fm-slider"
        />
      )}

      {/* Mode B: Compact summary preview bar when multi-point is active but collapsed */}
      {hasCurve && !expanded && svgCurve && (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="w-full block rounded-md bg-[#0B0F17] border border-amber-500/25 hover:border-amber-500/50 transition-colors overflow-hidden cursor-pointer"
          title="Clicca per modificare i punti della curva"
        >
          <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-9 block">
            <path d={svgCurve.areaPath} fill="rgba(245, 158, 11, 0.14)" />
            <path
              d={svgCurve.linePath}
              fill="none"
              stroke="#F59E0B"
              strokeWidth="1.8"
              vectorEffect="non-scaling-stroke"
            />
            {sortedPoints.map((pt) => (
              <circle
                key={pt.id}
                cx={toX(pt.p)}
                cy={toY(pt.value)}
                r="3.2"
                fill="#090C12"
                stroke="#F59E0B"
                strokeWidth="1.6"
              />
            ))}
            <line
              x1={toX(timelineU)}
              y1={2}
              x2={toX(timelineU)}
              y2={H - 2}
              stroke="#38BDF8"
              strokeWidth="1.2"
              strokeDasharray="2 2"
            />
          </svg>
        </button>
      )}

      {/* Mode C: Full Interactive Multi-Point Curve & Point Sliders Card */}
      {hasCurve && expanded && svgCurve && (
        <div className="rounded-lg bg-[#0B0F17] border border-white/[0.09] p-2.5 space-y-2.5">
          {/* Quick Templates & Actions */}
          <div className="flex items-center justify-between gap-1 flex-wrap">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => applyPointCountTemplate([0, 0.5, 1])}
                title="3 punti: Inizio (0%), Centrale (50%), Fine (100%)"
                className={`px-1.5 py-0.5 text-[10px] font-medium rounded border transition-colors cursor-pointer ${
                  sortedPoints.length === 3
                    ? 'bg-amber-500/18 border-amber-500/60 text-amber-300'
                    : 'bg-[#131926] border-white/[0.08] text-slate-400 hover:text-slate-200'
                }`}
              >
                3 pt
              </button>
              <button
                type="button"
                onClick={() => applyPointCountTemplate([0, 0.25, 0.5, 0.75, 1])}
                title="5 punti: Inizio (0%), Discesa (25%), Centrale (50%), Risalita (75%), Fine (100%)"
                className={`px-1.5 py-0.5 text-[10px] font-medium rounded border transition-colors cursor-pointer ${
                  sortedPoints.length === 5
                    ? 'bg-amber-500/18 border-amber-500/60 text-amber-300'
                    : 'bg-[#131926] border-white/[0.08] text-slate-400 hover:text-slate-200'
                }`}
              >
                5 pt
              </button>
              <button
                type="button"
                onClick={addPointAtPlayhead}
                title={`Aggiungi punto alla posizione corrente della timeline (${Math.round(timelineU * 100)}%)`}
                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-medium rounded border border-white/[0.08] bg-[#131926] text-slate-300 hover:border-amber-500/50 hover:text-amber-300 transition-colors cursor-pointer"
              >
                <Plus className="w-2.5 h-2.5" />
                <span>Qui ({Math.round(timelineU * 100)}%)</span>
              </button>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={mirrorSymmetric}
                title="Specchia andata (0–50%) sul ritorno (50–100%) per un ciclo simmetrico"
                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] rounded border border-white/[0.08] bg-[#131926] text-slate-400 hover:text-sky-300 hover:border-sky-400/50 transition-colors cursor-pointer"
              >
                <FlipHorizontal2 className="w-2.5 h-2.5" />
                <span>Specchia</span>
              </button>
              <button
                type="button"
                onClick={collapseToSinglePoint}
                title="Torna a un singolo valore fisso su tutta la ripetizione"
                className="px-1.5 py-0.5 text-[10px] rounded border border-white/[0.08] bg-[#131926] text-slate-400 hover:text-rose-300 hover:border-rose-400/50 transition-colors cursor-pointer"
              >
                1 pt
              </button>
            </div>
          </div>

          {/* Interactive Draggable SVG Curve */}
          <div className="relative rounded-md bg-[#090C12] border border-white/[0.06] overflow-hidden select-none">
            <svg
              ref={svgRef}
              viewBox={`0 0 ${W} ${H}`}
              onPointerDown={handleSvgPointerDown}
              onPointerMove={handleSvgPointerMove}
              onPointerUp={handleSvgPointerUp}
              onPointerCancel={handleSvgPointerUp}
              className="w-full h-[68px] block touch-none cursor-crosshair"
            >
              {/* Vertical phase grid lines: 0, 25, 50, 75, 100% */}
              {[0, 0.25, 0.5, 0.75, 1].map((g) => (
                <line
                  key={g}
                  x1={toX(g)}
                  y1={padY - 4}
                  x2={toX(g)}
                  y2={H - padY + 4}
                  stroke={g === 0.5 ? 'rgba(148,163,184,0.22)' : 'rgba(148,163,184,0.09)'}
                  strokeWidth="1"
                />
              ))}

              {/* Zero baseline */}
              {min < 0 && max > 0 && (
                <line
                  x1={padX}
                  y1={svgCurve.zeroY}
                  x2={W - padX}
                  y2={svgCurve.zeroY}
                  stroke="rgba(148,163,184,0.25)"
                  strokeDasharray="3 3"
                  strokeWidth="1"
                />
              )}

              {/* Area & Curve */}
              <path d={svgCurve.areaPath} fill="rgba(245, 158, 11, 0.16)" />
              <path
                d={svgCurve.linePath}
                fill="none"
                stroke="#F59E0B"
                strokeWidth="2"
                vectorEffect="non-scaling-stroke"
              />

              {/* Live Playhead Vertical Line */}
              <line
                x1={toX(timelineU)}
                y1={2}
                x2={toX(timelineU)}
                y2={H - 2}
                stroke="#38BDF8"
                strokeWidth="1.2"
              />
              <circle cx={toX(timelineU)} cy={toY(liveValue)} r="2.8" fill="#38BDF8" />

              {/* Draggable Control Point Nodes */}
              {sortedPoints.map((pt) => {
                const isSel = selectedId === pt.id;
                const cx = toX(pt.p);
                const cy = toY(pt.value);
                return (
                  <g key={pt.id}>
                    {/* Generous invisible hit target */}
                    <circle
                      cx={cx}
                      cy={cy}
                      r="9"
                      fill="transparent"
                      data-point-id={pt.id}
                      className="cursor-grab active:cursor-grabbing"
                    />
                    <circle
                      cx={cx}
                      cy={cy}
                      r={isSel ? '4.8' : '3.8'}
                      fill={isSel ? '#F59E0B' : '#090C12'}
                      stroke={isSel ? '#FFFFFF' : '#F59E0B'}
                      strokeWidth="1.8"
                      data-point-id={pt.id}
                      className="cursor-grab active:cursor-grabbing"
                    />
                  </g>
                );
              })}
            </svg>
            <div className="flex items-center justify-between px-2 py-0.5 text-[9px] font-mono-tabular text-slate-500 border-t border-white/[0.04]">
              <span>0% Inizio</span>
              <span>25%</span>
              <span>50% Centrale</span>
              <span>75%</span>
              <span>100% Fine</span>
            </div>
          </div>

          {/* Individual Point Sliders */}
          <div className="space-y-1.5">
            {sortedPoints.map((pt) => {
              const isSel = selectedId === pt.id;
              const isEndpoint = pt.p <= 0.005 || pt.p >= 0.995;
              const pct = Math.round(pt.p * 100);
              return (
                <div
                  key={pt.id}
                  onClick={() => {
                    setSelectedId(pt.id);
                    onSeekTimeline(pt.p);
                  }}
                  className={`px-2 py-1.5 rounded border transition-colors cursor-pointer space-y-1 ${
                    isSel
                      ? 'bg-amber-500/10 border-amber-500/45'
                      : 'bg-[#111723] border-white/[0.05] hover:border-white/[0.12]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className={`font-medium truncate ${isSel ? 'text-amber-300' : 'text-slate-300'}`}
                      >
                        {pt.label || defaultPointLabel(pt.p)}
                      </span>
                      {!isEndpoint ? (
                        <label
                          className="inline-flex items-center text-[10px] font-mono-tabular text-slate-400"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="number"
                            min={3}
                            max={97}
                            step={1}
                            value={pct}
                            onChange={(e) => {
                              const raw = parseInt(e.target.value, 10);
                              if (!Number.isNaN(raw)) {
                                const clampedP = Math.max(0.03, Math.min(0.97, raw / 100));
                                updatePoint(pt.id, { p: clampedP });
                                onSeekTimeline(clampedP);
                              }
                            }}
                            aria-label="Posizione percentuale punto"
                            className="w-9 px-1 py-0 text-right bg-[#090C12] border border-white/[0.1] rounded text-[10px] text-slate-200 focus:outline-none focus:border-amber-500"
                          />
                          <span className="ml-0.5">%</span>
                        </label>
                      ) : (
                        <span className="font-mono-tabular text-[10px] text-slate-500">{pct}%</span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="font-mono-tabular text-[11px] text-slate-200">
                        {formatValue(pt.value)}
                      </span>
                      {sortedPoints.length > 2 && !isEndpoint && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            deletePoint(pt.id);
                          }}
                          aria-label="Elimina punto"
                          className="p-0.5 text-slate-500 hover:text-rose-400 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>

                  <input
                    type="range"
                    min={min}
                    max={max}
                    step={step}
                    value={pt.value}
                    onPointerDown={() => {
                      setSelectedId(pt.id);
                      onSeekTimeline(pt.p);
                    }}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value);
                      if (!Number.isFinite(v)) return;
                      updatePoint(pt.id, { value: v });
                      onSeekTimeline(pt.p);
                    }}
                    className="w-full fm-slider"
                  />
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
