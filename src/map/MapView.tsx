import { useEffect, useMemo, useRef, useState, type Ref, type SyntheticEvent } from "react";
import { geoConicEqualArea, geoGraticule10, geoPath } from "d3-geo";
import { select } from "d3-selection";
import { zoom, zoomIdentity, type ZoomBehavior } from "d3-zoom";
import type { MapLabel, MapPoint, MapShape, MapViewProps } from "./types";
import type { PartCallout } from "./indiaModel";
import { positionLabels, positionSpots } from "./quizLayout";
import { QuizMark } from "./QuizMark";
import "../styles/map.css";
import "../styles/map-quiz.css";

type LayerControl = {
  id: string;
  label: string;
  pressed: boolean;
};

/** 퀴즈 중의 지도. 주 경계만 남기고 확대·이동을 잠근다. */
export type QuizMapState = {
  /** 이름을 맞혀야 하는, 지도에 강조할 곳. */
  askedId: string | null;
  /** 지도에서 한 곳을 눌러 답할 차례인지. */
  pickable: boolean;
  marks: Record<string, "correct" | "wrong">;
  names: ReadonlyMap<string, string>;
  onPick: (id: string) => void;
};

type Props = MapViewProps & {
  layers: LayerControl[];
  onToggleLayer: (id: string) => void;
  selectingStates: boolean;
  onToggleStateSelection: () => void;
  quiz?: QuizMapState;
  quizButton: Ref<HTMLButtonElement>;
  onStartQuiz: () => void;
  callouts?: PartCallout[];
};

export function MapView({
  fit,
  country,
  neighbors,
  areas,
  boundaries,
  lines,
  points,
  visibleLayers,
  selectedId,
  onSelect,
  projection: projectionOptions,
  layers,
  onToggleLayer,
  selectingStates,
  onToggleStateSelection,
  quiz,
  quizButton,
  onStartQuiz,
  callouts = [],
}: Props) {
  const locked = Boolean(quiz);
  const frameRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const zoomRef = useRef<ZoomBehavior<SVGSVGElement, unknown> | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [transform, setTransform] = useState(zoomIdentity);

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize({ width, height });
    });
    observer.observe(frame);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    if (locked) {
      // 퀴즈 중에는 기본 화면으로 되돌리고 확대·이동 입력을 받지 않는다.
      if (zoomRef.current) select(svg).call(zoomRef.current.transform, zoomIdentity);
      select(svg).on(".zoom", null);
      setTransform(zoomIdentity);
      return;
    }
    const behavior = zoom<SVGSVGElement, unknown>()
      .scaleExtent([1, 18])
      .on("zoom", (event) => {
        setTransform(event.transform);
      });
    zoomRef.current = behavior;
    select(svg).call(behavior);
    // D3 also routes a touch double-tap through its dblclick.zoom listener.
    if (selectingStates) select(svg).on("dblclick.zoom", null);
    return () => {
      select(svg).on(".zoom", null);
    };
  }, [selectingStates, locked]);

  const fitted = useRef(false);
  useEffect(() => {
    if (size.width < 20) return;
    if (!fitted.current) {
      fitted.current = true;
      return;
    }
    const svg = svgRef.current;
    const behavior = zoomRef.current;
    if (!svg || !behavior) return;
    select(svg).call(behavior.transform, zoomIdentity);
  }, [size.width, size.height]);

  const compactQuiz = locked && size.height < 540;
  const geographic = useMemo(() => {
    if (size.width < 20 || size.height < 20) return null;
    const next = geoConicEqualArea()
      .parallels([projectionOptions.parallels[0], projectionOptions.parallels[1]])
      .rotate([-projectionOptions.centerLon, 0]);
    next.fitExtent(
      [
        [size.width < 500 ? 22 : 44, compactQuiz ? 15 : 35],
        [size.width - (size.width < 500 ? 22 : 44), size.height - (compactQuiz ? 23 : 54)],
      ],
      fit,
    );
    return next;
  }, [
    fit,
    compactQuiz,
    projectionOptions.centerLon,
    projectionOptions.parallels,
    size.height,
    size.width,
  ]);

  // 경로는 투영이 바뀔 때만 다시 계산한다. 채점·문제 전환·확대는 같은 경로를 쓴다.
  const paths = useMemo(() => {
    if (!geographic) return null;
    const draw = geoPath(geographic);
    const project = (shape: MapShape) => ({ ...shape, d: draw(shape.geometry) ?? undefined });
    return {
      draw, country: draw(country) ?? undefined, grid: draw(geoGraticule10()) ?? undefined,
      neighbors: neighbors.map(project), boundaries: boundaries.map(project),
      areas: areas.map(project), lines: lines.map(project),
    };
  }, [geographic, country, neighbors, boundaries, areas, lines]);

  // 화면에서 너무 작거나 흩어져 누르기 어려운 곳은 퀴즈에서 동그라미로도 표시한다.
  const compact = size.width < 500;
  const quizLayout = useMemo(() => {
    if (!paths || !locked) return { spots: [], pins: [] };
    const { draw } = paths;
    const spots = boundaries.map(shape => {
      const [[left, top], [right, bottom]] = draw.bounds(shape.geometry);
      const area = draw.area(shape.geometry);
      const [x, y] = draw.centroid(shape.geometry);
      return { id: shape.id, x, y, small: area < 220 || area / Math.max(1, (right - left) * (bottom - top)) < 0.12 };
    });
    return { spots, pins: positionSpots(spots, size) };
  }, [boundaries, paths, locked, size]);
  const labels = quiz ? positionLabels(quizLayout.spots.filter(s => quiz.marks[s.id]), quiz.names, size) : [];
  const quizClass = (id: string) => !quiz ? "" : quiz.marks[id] ? ` is-${quiz.marks[id]}` : quiz.askedId === id ? " is-asked" : "";
  const pick = quiz?.pickable ? (event: SyntheticEvent, id: string) => { event.stopPropagation(); quiz.onPick(id); } : undefined;

  function zoomBy(factor: number) {
    const svg = svgRef.current;
    const behavior = zoomRef.current;
    if (!svg || !behavior) return;
    select(svg).call(behavior.scaleBy, factor);
  }

  function resetView() {
    const svg = svgRef.current;
    const behavior = zoomRef.current;
    if (!svg || !behavior) return;
    select(svg).call(behavior.transform, zoomIdentity);
  }

  function choose(event: SyntheticEvent, id: string) {
    event.stopPropagation();
    onSelect(id);
  }

  const scale = transform.k || 1;
  const visiblePoints = quiz ? [] : points.filter((point) => visibleLayers.has(point.layer));
  const orderedPoints = [
    ...visiblePoints.filter((point) => point.id !== selectedId),
    ...visiblePoints.filter((point) => point.id === selectedId),
  ];

  return (
    <div className="map-frame" ref={frameRef}>
      <svg
        ref={svgRef}
        role="group"
        aria-label="인도 지도"
        tabIndex={pick ? -1 : undefined}
        aria-describedby={pick ? "quiz-prompt" : undefined}
        className={quiz ? `quiz-mode${quiz.pickable ? " is-pickable" : ""}` : selectingStates ? "selecting-states" : undefined}
        onClick={(event) => {
          if (quiz) return;
          // A near miss on land should leave the current place open.
          if (event.target instanceof Element && event.target.matches(".map-country")) return;
          onSelect(null);
        }}
      >
        {paths && geographic ? (
          <g transform={transform.toString()}>
            {paths.neighbors.map((shape) => (
              <path
                key={shape.id}
                className={shape.className}
                d={shape.d}
              />
            ))}
            <path className="map-country" d={paths.country} />
            <path className="map-grid" d={paths.grid} />
            {paths.boundaries
              .filter((shape) => quiz || visibleLayers.has(shape.layer))
              .map((shape) => (
                <path
                  key={shape.id}
                  className={quiz ? `${shape.className}${quizClass(shape.id)}` : `${shape.className}${shape.id === selectedId ? " selected" : ""}`}
                  d={shape.d}
                  role={pick ? "button" : undefined}
                  tabIndex={pick ? 0 : undefined}
                  aria-label={pick ? quiz?.names.get(shape.id) : undefined}
                  onKeyDown={pick && (event => {
                    if (!event.repeat && (event.key === "Enter" || event.key === " ")) {
                      event.preventDefault();
                      pick(event, shape.id);
                    }
                  })}
                  onClick={quiz ? pick && ((event) => pick(event, shape.id)) : selectingStates ? (event) => choose(event, shape.id) : undefined}
                />
              ))}
            {paths.areas
              .filter((shape) => !quiz && visibleLayers.has(shape.layer))
              .map((shape) => (
                <path
                  key={shape.id}
                  className={`${shape.className}${shape.id === selectedId ? " selected" : ""}`}
                  d={shape.d}
                  onClick={(event) => choose(event, shape.id)}
                />
              ))}
            <path className="country-outline" d={paths.country} />
            {quiz?.pickable && quizLayout.pins.map(spot => (
              <g key={spot.id} className="quiz-spot" aria-hidden="true" onClick={event => pick?.(event, spot.id)}>
                <line x1={spot.cx} y1={spot.cy} x2={spot.x} y2={spot.y} />
                <circle cx={spot.x} cy={spot.y} r="12" fill="transparent" />
                <circle cx={spot.x} cy={spot.y} className="quiz-spot-dot" r={compact ? 5 : 6} />
              </g>
            ))}
            {quiz?.askedId && quizLayout.spots.filter(spot => spot.id === quiz.askedId && spot.small).map(spot => (
              <g key={spot.id} className="quiz-spot is-asked" transform={`translate(${spot.x} ${spot.y})`}>
                <circle className="quiz-spot-ring" r="11" />
                <circle className="quiz-spot-dot" r="6" />
              </g>
            ))}
            {quiz && <g className="quiz-labels">
              {labels.map(({ id, cx, cy, x, y }) => <g key={id} className={quizClass(id)}>
                <line x1={cx} y1={cy} x2={x} y2={y} />
                <circle className="quiz-anchor" cx={cx} cy={cy} r="3" />
              </g>)}
              {labels.map(({ id, x, y, width }) => <g key={id} className={quizClass(id)} transform={`translate(${x} ${y})`}>
                <rect x={-width / 2} y="-11" width={width} height="22" rx="7" />
                <QuizMark status={quiz.marks[id]} size={12} x={-width / 2 + 7} y={-6} />
                <text textAnchor="middle" x="7" dy="0.35em">{quiz.names.get(id)}</text>
              </g>)}
            </g>}
            {paths.lines
              .filter((shape) => !quiz && visibleLayers.has(shape.layer))
              .map((shape) => (
                <g key={shape.id} onClick={(event) => choose(event, shape.id)}>
                  <path
                    className="map-river-hit"
                    d={shape.d}
                  />
                  <path
                    className={`${shape.className}${shape.id === selectedId ? " selected" : ""}`}
                    d={shape.d}
                  />
                </g>
              ))}
            {!quiz && orderedPoints.map((point) => (
              <PointMark
                key={point.id}
                point={point}
                selected={point.id === selectedId}
                project={geographic}
                scale={scale}
                onChoose={choose}
              />
            ))}
            {!quiz && <g className="map-labels">
              {[
                { text: "인도", lon: 78.8, lat: 22.7, className: "country-name" },
                { text: "아라비아해", lon: 71.1, lat: 14.3, className: "sea-name" },
                { text: "벵골만", lon: 87.1, lat: 15.8, className: "sea-name" },
              ].map(({ text, lon, lat, className }) => (
                <PlacedLabel key={text} lon={lon} lat={lat} label={{ text, dx: 0, dy: 0, anchor: "middle", leader: false }} className={`map-label ${className}`} project={geographic} scale={scale} />
              ))}
              {neighbors.map((shape) =>
                shape.label ? (
                  <PlacedLabel
                    key={`${shape.id}-label`}
                    lon={shape.label.lon}
                    lat={shape.label.lat}
                    label={shape.label}
                    className="map-label map-label-neighbor"
                    project={geographic}
                    scale={scale}
                  />
                ) : null,
              )}
              {areas
                .filter((shape) => visibleLayers.has(shape.layer) && shape.label)
                .map((shape) => (
                  <PlacedLabel
                    key={`${shape.id}-label`}
                    lon={shape.label!.lon}
                    lat={shape.label!.lat}
                    label={shape.label!}
                    className="map-label map-label-landform"
                    project={geographic}
                    scale={scale}
                  />
                ))}
              {lines
                .filter((shape) => visibleLayers.has(shape.layer) && shape.label)
                .map((shape) => (
                  <PlacedLabel
                    key={`${shape.id}-label`}
                    lon={shape.label!.lon}
                    lat={shape.label!.lat}
                    label={shape.label!}
                    className="map-label map-label-river"
                    project={geographic}
                    scale={scale}
                  />
                ))}
              {orderedPoints.map((point) => (
                <PlacedLabel
                  key={`${point.id}-label`}
                  lon={point.lon}
                  lat={point.lat}
                  label={point.label}
                  className={`map-label point-label${point.layer === "sejong" ? " map-label-institute" : ""}${point.id === selectedId ? " selected" : ""}`}
                  onChoose={(event) => choose(event, point.id)}
                  project={geographic}
                  scale={scale}
                />
              ))}
              {callouts.map((part) => (
                <PlacedLabel
                  key={part.name}
                  lon={part.lon}
                  lat={part.lat}
                  label={part.label}
                  className="map-label map-label-part"
                  project={geographic}
                  scale={scale}
                />
              ))}
            </g>}
          </g>
        ) : null}
      </svg>
      <a className="map-credit" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap</a>
      <div className="map-controls">
        {!quiz && <button ref={quizButton} className="quiz-toggle" type="button" onClick={onStartQuiz}>
          퀴즈 풀기
        </button>}
        {!quiz && <div className="map-toolbar">
          <div className="map-layers" role="group" aria-label="지도 레이어">
            {layers.map((layer) => (
              <button
                key={layer.id}
                type="button"
                aria-pressed={layer.pressed}
                onClick={() => onToggleLayer(layer.id)}
              >
                <i className={`layer-swatch swatch-${layer.id}`} aria-hidden="true" />{layer.label}
              </button>
            ))}
          </div>
          <button
            className="state-selection"
            type="button"
            aria-pressed={!selectingStates}
            onClick={onToggleStateSelection}
          >
            <span>주 선택 해제</span>
          </button>
        </div>}
        {!quiz && <div className="map-zoom">
          <button type="button" onClick={() => zoomBy(1.45)} aria-label="확대">
            +
          </button>
          <button type="button" onClick={() => zoomBy(1 / 1.45)} aria-label="축소">
            −
          </button>
          <button type="button" onClick={resetView} aria-label="전체 보기">
            전체
          </button>
        </div>}
      </div>
    </div>
  );
}

function PointMark({
  point,
  selected,
  project,
  scale,
  onChoose,
}: {
  point: MapPoint;
  selected: boolean;
  project: (coordinates: [number, number]) => [number, number] | null;
  scale: number;
  onChoose: (event: SyntheticEvent, id: string) => void;
}) {
  const at = project([point.lon, point.lat]);
  if (!at) return null;
  return (
    <g
      className={`map-point${selected ? " selected" : ""}`}
      transform={`translate(${at[0]} ${at[1]}) scale(${1 / scale})`}
      onClick={(event) => onChoose(event, point.id)}
      role="button"
      tabIndex={0}
      aria-label={point.layer === "sejong" ? `${point.label.text} 세종학당` : point.label.text}
      aria-pressed={selected}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onChoose(event, point.id);
        }
      }}
    >
      <circle r={11} className="point-hit" />
      {point.symbol === "city" ? (
        <circle r={3.3} className="city-dot" />
      ) : (
        <rect x={-4.7} y={-4.7} width={9.4} height={9.4} rx="1.3" transform="rotate(45)" />
      )}
    </g>
  );
}

function PlacedLabel({
  lon,
  lat,
  label,
  className,
  project,
  scale,
  onChoose,
}: {
  lon: number;
  lat: number;
  label: MapLabel;
  className: string;
  project: (coordinates: [number, number]) => [number, number] | null;
  scale: number;
  onChoose?: (event: SyntheticEvent) => void;
}) {
  const at = project([lon, lat]);
  if (!at) return null;
  return (
    <g transform={`translate(${at[0]} ${at[1]}) scale(${1 / scale})`}>
      {label.leader ? (
        <line className="map-leader" x1={0} y1={0} x2={label.dx} y2={label.dy} />
      ) : null}
      <text className={className} x={label.dx} y={label.dy} textAnchor={label.anchor} dy="0.32em" onClick={onChoose}>
        {label.text}
      </text>
    </g>
  );
}
