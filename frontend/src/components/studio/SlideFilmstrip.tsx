import {
  DndContext,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import { SortableContext, arrayMove, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Copy, GripVertical, Image as ImageIcon, Plus, Trash2 } from 'lucide-react';
import { CanvasSlide } from '../../canvas/CanvasSlide';
import { FeatureGraphicCanvas } from '../../canvas/FeatureGraphicCanvas';
import { LAYOUT_META } from '../../canvas/layouts';
import { useStudioStore } from '../../store/useStudioStore';
import { CANVAS_PRESETS, type Deck, type GeneratedAsset, type Screenshot, type Slide } from '../../types/studio';

interface SortableSlideThumbProps {
  slide: Slide;
  index: number;
  deck: Deck;
  screenshots: Screenshot[];
  generatedAssets: GeneratedAsset[];
  selected: boolean;
  canDelete: boolean;
  onSelect: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}

function SortableSlideThumb({
  slide,
  index,
  deck,
  screenshots,
  generatedAssets,
  selected,
  canDelete,
  onSelect,
  onDuplicate,
  onDelete,
}: SortableSlideThumbProps) {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({ id: slide.id });
  const dims = CANVAS_PRESETS[deck.canvas_preset] ?? CANVAS_PRESETS.phone_1080x1920;
  const thumbWidth = 152;
  const scale = thumbWidth / dims.width;
  const thumbHeight = Math.round(dims.height * scale);
  const layoutShort = LAYOUT_META.find((l) => l.id === slide.layout_variant)?.short ?? slide.layout_variant;

  return (
    <div
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        borderColor: selected ? 'var(--accent-focus)' : 'var(--border-subtle)',
        backgroundColor: selected ? 'var(--accent-focus-soft)' : 'var(--bg-app)',
      }}
      className="group rounded-[8px] border p-2 transition-colors"
    >
      <div className="flex items-center justify-between mb-1.5">
        <button
          type="button"
          {...attributes}
          {...listeners}
          className="flex items-center gap-1 font-mono-tech text-[11px] cursor-grab"
          style={{ color: 'var(--text-secondary)' }}
        >
          <GripVertical size={12} />
          <span>{String(index + 1).padStart(2, '0')}</span>
        </button>

        <div className="flex items-center gap-1">
          <span className="text-[10px] font-medium" style={{ color: 'var(--text-muted)' }}>
            {layoutShort}
          </span>
          <button
            type="button"
            title="Duplicate Slide"
            onClick={onDuplicate}
            className="opacity-0 group-hover:opacity-100 p-0.5 rounded cursor-pointer"
            style={{ color: 'var(--text-secondary)' }}
          >
            <Copy size={11} />
          </button>
          {canDelete && (
            <button
              type="button"
              title="Delete Slide"
              onClick={onDelete}
              className="opacity-0 group-hover:opacity-100 p-0.5 rounded cursor-pointer"
              style={{ color: 'var(--status-danger)' }}
            >
              <Trash2 size={11} />
            </button>
          )}
        </div>
      </div>

      <button
        type="button"
        onClick={onSelect}
        className="block rounded-[4px] overflow-hidden border cursor-pointer relative"
        style={{
          width: `${thumbWidth}px`,
          height: `${thumbHeight}px`,
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div
          style={{
            width: `${dims.width}px`,
            height: `${dims.height}px`,
            transform: `scale(${scale})`,
            transformOrigin: 'top left',
            pointerEvents: 'none',
          }}
        >
          <CanvasSlide
            slide={slide}
            deckTheme={deck.theme}
            canvasPreset={deck.canvas_preset}
            screenshots={screenshots}
            generatedAssets={generatedAssets}
          />
        </div>
      </button>
    </div>
  );
}

interface SlideFilmstripProps {
  deck: Deck;
  appName: string;
  screenshots: Screenshot[];
  generatedAssets: GeneratedAsset[];
}

export function SlideFilmstrip({ deck, appName, screenshots, generatedAssets }: SlideFilmstripProps) {
  const selectedTarget = useStudioStore((s) => s.selectedTarget);
  const setSelectedTarget = useStudioStore((s) => s.setSelectedTarget);
  const addSlideToActiveDeck = useStudioStore((s) => s.addSlideToActiveDeck);
  const deleteSlideFromActiveDeck = useStudioStore((s) => s.deleteSlideFromActiveDeck);
  const reorderActiveDeckSlides = useStudioStore((s) => s.reorderActiveDeckSlides);
  const updateActiveDeck = useStudioStore((s) => s.updateActiveDeck);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));
  const fgScale = 152 / 1024;
  const fgHeight = Math.round(500 * fgScale);

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = deck.slides.findIndex((s) => s.id === active.id);
    const newIndex = deck.slides.findIndex((s) => s.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;
    const moved = arrayMove(deck.slides, oldIndex, newIndex).map((s) => s.id);
    void reorderActiveDeckSlides(moved);
  };

  return (
    <aside
      className="w-[196px] shrink-0 border-r h-full overflow-y-auto p-3 space-y-3"
      style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
    >
      {/* Pinned Feature Graphic */}
      <div
        className="rounded-[8px] border p-2"
        style={{
          borderColor: selectedTarget === 'feature_graphic' ? 'var(--accent-focus)' : 'var(--border-subtle)',
          backgroundColor: selectedTarget === 'feature_graphic' ? 'var(--accent-focus-soft)' : 'var(--bg-app)',
        }}
      >
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-[10px] font-semibold uppercase tracking-wider flex items-center gap-1" style={{ color: 'var(--text-secondary)' }}>
            <ImageIcon size={11} />
            Banner
          </span>
          <input
            type="checkbox"
            checked={deck.feature_graphic.enabled}
            title="Include Feature Graphic in Export"
            onChange={(e) =>
              updateActiveDeck((d) => ({
                ...d,
                feature_graphic: { ...d.feature_graphic, enabled: e.target.checked },
              }))
            }
            className="w-3.5 h-3.5 accent-[#0D9488] cursor-pointer"
          />
        </div>
        <button
          type="button"
          onClick={() => setSelectedTarget('feature_graphic')}
          className="block rounded-[4px] overflow-hidden border cursor-pointer relative"
          style={{
            width: '152px',
            height: `${fgHeight}px`,
            opacity: deck.feature_graphic.enabled ? 1 : 0.45,
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div
            style={{
              width: '1024px',
              height: '500px',
              transform: `scale(${fgScale})`,
              transformOrigin: 'top left',
              pointerEvents: 'none',
            }}
          >
            <FeatureGraphicCanvas
              config={deck.feature_graphic}
              appName={appName}
              theme={deck.theme}
              screenshots={screenshots}
              generatedAssets={generatedAssets}
            />
          </div>
        </button>
        <div className="mt-1 font-mono-tech text-[10px]" style={{ color: 'var(--text-muted)' }}>
          1024×500
        </div>
      </div>

      {/* Slides Header */}
      <div className="flex items-center justify-between pt-1">
        <span className="font-mono-tech text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
          SLIDES ({deck.slides.length})
        </span>
        <button
          type="button"
          onClick={() =>
            void addSlideToActiveDeck({ screenshot_id: screenshots[0]?.id ?? null })
          }
          className="h-6 px-2 rounded-[5px] border text-[11px] font-medium flex items-center gap-1 cursor-pointer"
          style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
        >
          <Plus size={11} />
          Add
        </button>
      </div>

      {/* Sortable Slide List */}
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
        <SortableContext items={deck.slides.map((s) => s.id)} strategy={verticalListSortingStrategy}>
          <div className="space-y-2.5 pb-6">
            {deck.slides.map((slide, idx) => (
              <SortableSlideThumb
                key={slide.id}
                slide={slide}
                index={idx}
                deck={deck}
                screenshots={screenshots}
                generatedAssets={generatedAssets}
                selected={selectedTarget === slide.id}
                canDelete={deck.slides.length > 1}
                onSelect={() => setSelectedTarget(slide.id)}
                onDuplicate={() => void addSlideToActiveDeck({ duplicate_slide_id: slide.id })}
                onDelete={() => void deleteSlideFromActiveDeck(slide.id)}
              />
            ))}
          </div>
        </SortableContext>
      </DndContext>
    </aside>
  );
}
