import { RotateCcw, RotateCw } from 'lucide-react';
import {
  createContext,
  useContext,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from 'react';
import type { SlideConfig } from '../types/studio';

export type CanvasElementId = 'device' | 'secondary_device' | 'copy' | `chip_${number}`;

export interface SnapGuidesState {
  verticalCenter: boolean;
  horizontalCenter: boolean;
}

export interface CanvasInteractionContextValue {
  inSlideCanvas: boolean;
  interactive: boolean;
  canvasScale: number;
  selectedElement: CanvasElementId | null;
  setSelectedElement: (id: CanvasElementId | null) => void;
  setSnapGuides: (guides: SnapGuidesState) => void;
  onPatchConfig?: (
    patcher: (cfg: SlideConfig) => SlideConfig,
    opts?: { pushHistory?: boolean; persist?: boolean }
  ) => void;
}

export const CanvasInteractionContext = createContext<CanvasInteractionContextValue | null>(null);

export interface TransformValues {
  offsetX: number;
  offsetY: number;
  scale: number;
  rotation: number;
  widthPct?: number;
}

interface CanvasTransformBoxProps {
  elementId: CanvasElementId;
  label: string;
  offsetX: number;
  offsetY: number;
  scale?: number;
  rotation?: number;
  minScale?: number;
  maxScale?: number;
  allowResize?: boolean;
  allowWidthResize?: boolean;
  widthPct?: number;
  widthResizeSymmetric?: boolean;
  allowRotate?: boolean;
  applyScaleToTransform?: boolean;
  baseTransform?: string;
  dragDisabled?: boolean;
  className?: string;
  style?: CSSProperties;
  onChange: (next: TransformValues, phase: 'start' | 'move' | 'end') => void;
  onReset: () => void;
  children: ReactNode;
}

type DragKind = 'move' | 'nw' | 'ne' | 'sw' | 'se' | 'w' | 'e' | 'rotate';

export function CanvasTransformBox({
  elementId,
  label,
  offsetX,
  offsetY,
  scale = 1,
  rotation = 0,
  minScale = 0.4,
  maxScale = 2.2,
  allowResize = false,
  allowWidthResize = false,
  widthPct = 100,
  widthResizeSymmetric = true,
  allowRotate = false,
  applyScaleToTransform = false,
  baseTransform,
  dragDisabled = false,
  className = '',
  style,
  onChange,
  onReset,
  children,
}: CanvasTransformBoxProps) {
  const interaction = useContext(CanvasInteractionContext);
  const boxRef = useRef<HTMLDivElement>(null);
  const [hovered, setHovered] = useState(false);
  const [activeDrag, setActiveDrag] = useState<DragKind | null>(null);

  const transformParts: string[] = [];
  if (offsetX !== 0 || offsetY !== 0) {
    transformParts.push(`translate(${offsetX}px, ${offsetY}px)`);
  }
  if (baseTransform) {
    transformParts.push(baseTransform);
  }
  if (rotation !== 0) {
    transformParts.push(`rotate(${rotation}deg)`);
  }
  if (applyScaleToTransform && scale !== 1) {
    transformParts.push(`scale(${scale})`);
  }
  const combinedTransform = transformParts.length > 0 ? transformParts.join(' ') : undefined;

  if (!interaction?.interactive) {
    return (
      <div
        className={className}
        style={{
          ...style,
          transform: combinedTransform,
        }}
      >
        {children}
      </div>
    );
  }

  const isSelected = interaction.selectedElement === elementId;
  const inv =
    1 / (Math.max(0.2, interaction.canvasScale) * (applyScaleToTransform ? Math.max(0.4, scale) : 1));
  const outlinePx = Math.max(1.5, Math.round(2 * inv * 10) / 10);
  const handleSize = Math.round(11 * inv);
  const handleOffset = Math.round(-handleSize / 2);
  const rotateKnobSize = Math.round(22 * inv);
  const rotateStemHeight = Math.round(24 * inv);

  const hasCustomTransform =
    offsetX !== 0 ||
    offsetY !== 0 ||
    Math.abs(scale - 1) > 0.005 ||
    Math.abs(rotation) > 0.05 ||
    (allowWidthResize && widthPct !== 100);

  const beginDrag = (mode: DragKind, downEv: ReactMouseEvent) => {
    if (downEv.button !== 0) return;
    downEv.stopPropagation();
    if (mode === 'move' && dragDisabled) return;
    if (mode !== 'move') {
      downEv.preventDefault();
    }
    interaction.setSelectedElement(elementId);

    const rect = boxRef.current?.getBoundingClientRect();
    const centerX = rect ? rect.left + rect.width / 2 : downEv.clientX;
    const centerY = rect ? rect.top + rect.height / 2 : downEv.clientY;
    const startDist = Math.max(16, Math.hypot(downEv.clientX - centerX, downEv.clientY - centerY));
    const startAngle = (Math.atan2(downEv.clientY - centerY, downEv.clientX - centerX) * 180) / Math.PI;
    const startX = downEv.clientX;
    const startY = downEv.clientY;

    const startValues: TransformValues = {
      offsetX,
      offsetY,
      scale,
      rotation,
      widthPct,
    };
    const baseFullScreenW =
      rect && startValues.widthPct ? Math.max(80, rect.width / (startValues.widthPct / 100)) : 600;

    let hasMoved = false;
    let latestValues = startValues;
    const canvasZoom = Math.max(0.2, interaction.canvasScale);

    const computeNext = (moveEv: MouseEvent): TransformValues => {
      if (mode === 'move') {
        let dx = Math.round((moveEv.clientX - startX) / canvasZoom);
        let dy = Math.round((moveEv.clientY - startY) / canvasZoom);
        if (moveEv.shiftKey) {
          if (Math.abs(dx) >= Math.abs(dy)) {
            dy = 0;
          } else {
            dx = 0;
          }
        }
        let nextX = Math.max(-1200, Math.min(1200, startValues.offsetX + dx));
        let nextY = Math.max(-1200, Math.min(1200, startValues.offsetY + dy));
        let vSnap = false;
        let hSnap = false;
        if (!moveEv.altKey) {
          if (Math.abs(nextX) <= 12) {
            nextX = 0;
            vSnap = true;
          }
          if (Math.abs(nextY) <= 12) {
            nextY = 0;
            hSnap = true;
          }
        }
        interaction.setSnapGuides({ verticalCenter: vSnap, horizontalCenter: hSnap });
        return { ...startValues, offsetX: nextX, offsetY: nextY };
      }

      if (mode === 'rotate') {
        const curAngle = (Math.atan2(moveEv.clientY - centerY, moveEv.clientX - centerX) * 180) / Math.PI;
        let diff = curAngle - startAngle;
        if (diff > 180) diff -= 360;
        if (diff < -180) diff += 360;
        let nextRot = Math.max(-45, Math.min(45, startValues.rotation + diff));
        if (!moveEv.altKey && Math.abs(nextRot) <= 2) {
          nextRot = 0;
        }
        return { ...startValues, rotation: Math.round(nextRot * 10) / 10 };
      }

      if (mode === 'w' || mode === 'e') {
        const deltaScreenX = moveEv.clientX - startX;
        const signed = mode === 'e' ? deltaScreenX : -deltaScreenX;
        const mult = widthResizeSymmetric ? 2 : 1;
        const targetScreenW = (rect?.width ?? 400) + signed * mult;
        const nextPct = Math.round(Math.max(35, Math.min(100, (targetScreenW / baseFullScreenW) * 100)));
        return { ...startValues, widthPct: nextPct };
      }

      // Corner scale handles: nw, ne, sw, se
      const curDist = Math.max(8, Math.hypot(moveEv.clientX - centerX, moveEv.clientY - centerY));
      const rawScale = startValues.scale * (curDist / startDist);
      const nextScale = Math.round(Math.max(minScale, Math.min(maxScale, rawScale)) * 100) / 100;
      return { ...startValues, scale: nextScale };
    };

    const onMouseMove = (moveEv: MouseEvent) => {
      if (!hasMoved && Math.hypot(moveEv.clientX - startX, moveEv.clientY - startY) < 2) {
        return;
      }
      const next = computeNext(moveEv);
      latestValues = next;
      if (!hasMoved) {
        hasMoved = true;
        setActiveDrag(mode);
        onChange(next, 'start');
      } else {
        onChange(next, 'move');
      }
    };

    const onMouseUp = () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      interaction.setSnapGuides({ verticalCenter: false, horizontalCenter: false });
      setActiveDrag(null);
      if (hasMoved) {
        onChange(latestValues, 'end');
      }
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  };

  const corners: Array<{ id: 'nw' | 'ne' | 'sw' | 'se'; style: CSSProperties; cursor: string }> = [
    { id: 'nw', style: { top: handleOffset, left: handleOffset }, cursor: 'nwse-resize' },
    { id: 'ne', style: { top: handleOffset, right: handleOffset }, cursor: 'nesw-resize' },
    { id: 'sw', style: { bottom: handleOffset, left: handleOffset }, cursor: 'nesw-resize' },
    { id: 'se', style: { bottom: handleOffset, right: handleOffset }, cursor: 'nwse-resize' },
  ];

  const barThickness = Math.max(5, Math.round(6 * inv));
  const barLength = Math.round(28 * inv);

  return (
    <div
      ref={boxRef}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onMouseDown={(e) => beginDrag('move', e)}
      className={`relative ${className}`}
      style={{
        ...style,
        transform: combinedTransform,
        cursor: dragDisabled ? undefined : activeDrag === 'move' ? 'grabbing' : 'grab',
      }}
    >
      {children}

      {/* Hover / Selected Selection Outline (excluded from PNG export) */}
      {(isSelected || hovered) && (
        <div
          data-export-ignore="true"
          className="pointer-events-none absolute inset-0 rounded-[8px]"
          style={{
            border: isSelected
              ? `${outlinePx}px solid var(--accent-signal)`
              : `${Math.max(1, outlinePx * 0.75)}px dashed rgba(220, 38, 38, 0.55)`,
            zIndex: 60,
          }}
        />
      )}

      {/* Interactive Transform Chrome */}
      {isSelected && (
        <>
          {/* Mini Floating Readout & Reset Pill */}
          <div
            data-export-ignore="true"
            onMouseDown={(e) => e.stopPropagation()}
            style={{
              position: 'absolute',
              left: '50%',
              top: `${Math.round(-36 * inv)}px`,
              transform: `translateX(-50%) scale(${inv})`,
              transformOrigin: 'bottom center',
              zIndex: 70,
            }}
            className="h-7 px-2.5 rounded-full border shadow-lg flex items-center gap-2 whitespace-nowrap bg-[#141413] text-[#F5F5F3] border-white/20 text-[11px]"
          >
            <span className="font-semibold text-white">{label}</span>
            <span className="font-mono-tech text-white/75">
              {offsetX !== 0 || offsetY !== 0 ? `${offsetX},${offsetY}` : '0,0'} ·{' '}
              {Math.round(scale * 100)}%
              {allowRotate && Math.abs(rotation) > 0.05 ? ` · ${rotation}°` : ''}
              {allowWidthResize && widthPct !== 100 ? ` · W${widthPct}%` : ''}
            </span>
            {hasCustomTransform && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onReset();
                }}
                title={`Reset ${label} position & size`}
                className="h-5 px-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center gap-1 cursor-pointer text-[10px] font-medium"
              >
                <RotateCcw size={10} />
                Reset
              </button>
            )}
          </div>

          {/* 4 Corner Proportional Resize Handles */}
          {allowResize &&
            corners.map((corner) => (
              <div
                key={corner.id}
                data-export-ignore="true"
                onMouseDown={(e) => beginDrag(corner.id, e)}
                title="Drag corner to resize"
                style={{
                  position: 'absolute',
                  width: `${handleSize}px`,
                  height: `${handleSize}px`,
                  borderRadius: `${Math.max(2, Math.round(2.5 * inv))}px`,
                  border: `${Math.max(1.5, Math.round(2 * inv))}px solid var(--accent-signal)`,
                  backgroundColor: '#FFFFFF',
                  boxShadow: '0 2px 6px rgba(0,0,0,0.3)',
                  cursor: corner.cursor,
                  zIndex: 65,
                  ...corner.style,
                }}
              />
            ))}

          {/* Left / Right Width Resize Handles (for Copy Block) */}
          {allowWidthResize && (
            <>
              <div
                data-export-ignore="true"
                onMouseDown={(e) => beginDrag('w', e)}
                title="Drag to adjust text width"
                style={{
                  position: 'absolute',
                  left: `${Math.round(-barThickness / 2)}px`,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  width: `${barThickness}px`,
                  height: `${barLength}px`,
                  borderRadius: '999px',
                  backgroundColor: '#FFFFFF',
                  border: `${Math.max(1.5, Math.round(1.5 * inv))}px solid var(--accent-signal)`,
                  boxShadow: '0 2px 6px rgba(0,0,0,0.3)',
                  cursor: 'ew-resize',
                  zIndex: 65,
                }}
              />
              <div
                data-export-ignore="true"
                onMouseDown={(e) => beginDrag('e', e)}
                title="Drag to adjust text width"
                style={{
                  position: 'absolute',
                  right: `${Math.round(-barThickness / 2)}px`,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  width: `${barThickness}px`,
                  height: `${barLength}px`,
                  borderRadius: '999px',
                  backgroundColor: '#FFFFFF',
                  border: `${Math.max(1.5, Math.round(1.5 * inv))}px solid var(--accent-signal)`,
                  boxShadow: '0 2px 6px rgba(0,0,0,0.3)',
                  cursor: 'ew-resize',
                  zIndex: 65,
                }}
              />
            </>
          )}

          {/* Bottom-Center Rotation Handle */}
          {allowRotate && (
            <div
              data-export-ignore="true"
              style={{
                position: 'absolute',
                left: '50%',
                bottom: `${-(rotateStemHeight + rotateKnobSize)}px`,
                transform: 'translateX(-50%)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                zIndex: 65,
              }}
            >
              <div
                style={{
                  width: `${Math.max(1.5, Math.round(1.5 * inv))}px`,
                  height: `${rotateStemHeight}px`,
                  backgroundColor: 'var(--accent-signal)',
                }}
              />
              <button
                type="button"
                onMouseDown={(e) => beginDrag('rotate', e)}
                title="Drag to rotate (-45° to +45°)"
                style={{
                  width: `${rotateKnobSize}px`,
                  height: `${rotateKnobSize}px`,
                  borderRadius: '999px',
                  border: `${Math.max(1.5, Math.round(2 * inv))}px solid var(--accent-signal)`,
                  backgroundColor: '#FFFFFF',
                  color: '#141413',
                  boxShadow: '0 2px 8px rgba(0,0,0,0.28)',
                  cursor: activeDrag === 'rotate' ? 'grabbing' : 'grab',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <RotateCw size={Math.round(11 * inv)} />
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
