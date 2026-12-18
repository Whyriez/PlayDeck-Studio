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
import { Copy, GripVertical, Image as ImageIcon, Languages, Pencil, Plus, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { CanvasSlide } from '../../canvas/CanvasSlide';
import { FeatureGraphicCanvas } from '../../canvas/FeatureGraphicCanvas';
import { LAYOUT_META } from '../../canvas/layouts';
import { useStudioStore } from '../../store/useStudioStore';
import {
  CANVAS_PRESETS,
  formatDeckLabel,
  type Deck,
  type GeneratedAsset,
  type Screenshot,
  type Slide,
} from '../../types/studio';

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
  const thumbWidth = 188;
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
        borderWidth: selected ? '1.5px' : '1px',
        backgroundColor: selected ? 'var(--bg-surface-subtle)' : 'var(--bg-app)',
      }}
      className="group rounded-[8px] border p-2 transition-colors"
    >
      <div className="flex items-center justify-between mb-1.5">
        <button
          type="button"
          {...attributes}
          {...listeners}
          className="flex items-center gap-1.5 font-mono-tech text-[11px] cursor-grab"
          style={{ color: selected ? 'var(--text-primary)' : 'var(--text-secondary)' }}
        >
          <GripVertical size={12} />
          <span>{String(index + 1).padStart(2, '0')}</span>
          {selected && (
            <span
              className="w-1.5 h-1.5 rounded-full shrink-0"
              style={{ backgroundColor: 'var(--accent-signal)' }}
            />
          )}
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
  decks: Deck[];
  activeDeckId: string;
  appName: string;
  screenshots: Screenshot[];
  generatedAssets: GeneratedAsset[];
  onSelectDeck: (deckId: string) => void;
  onRenameDeck: (deckId: string, name: string) => void;
  onRequestDeleteDeck: (deck: { id: string; label: string }) => void;
  onOpenTranslate: () => void;
  onNewDeckVariant: () => void;
}

export function SlideFilmstrip({
  deck,
  decks,
  activeDeckId,
  appName,
  screenshots,
  generatedAssets,
  onSelectDeck,
  onRenameDeck,
  onRequestDeleteDeck,
  onOpenTranslate,
  onNewDeckVariant,
}: SlideFilmstripProps) {
  const selectedTarget = useStudioStore((s) => s.selectedTarget);
  const setSelectedTarget = useStudioStore((s) => s.setSelectedTarget);
  const addSlideToActiveDeck = useStudioStore((s) => s.addSlideToActiveDeck);
  const deleteSlideFromActiveDeck = useStudioStore((s) => s.deleteSlideFromActiveDeck);
  const reorderActiveDeckSlides = useStudioStore((s) => s.reorderActiveDeckSlides);
  const updateActiveDeck = useStudioStore((s) => s.updateActiveDeck);

  const [renamingDeckId, setRenamingDeckId] = useState<string | null>(null);
  const [deckNameDraft, setDeckNameDraft] = useState('');

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));
  const fgWidth = 188;
  const fgScale = fgWidth / 1024;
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

  const bannerSelected = selectedTarget === 'feature_graphic';
  const isSocialDeck = CANVAS_PRESETS[deck.canvas_preset]?.category === 'social';

  return (
    <aside
      className="w-[232px] shrink-0 border-r h-full overflow-y-auto p-3 space-y-3"
      style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
    >
      {/* Swiss Architectural Decks Index */}
      <div className="space-y-2 pb-3 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
        <div className="flex items-center justify-between gap-1">
          <span
            className="font-mono-tech text-[10.5px] font-semibold uppercase tracking-wider"
            style={{ color: 'var(--text-secondary)' }}
          >
            DECKS ({decks.length})
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onOpenTranslate}
              title="1-Click Bilingual Translate Clone"
              className="h-6 px-1.5 rounded-[5px] border text-[10.5px] font-medium flex items-center gap-1 cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
            >
              <Languages size={11} />
            </button>
            <button
              type="button"
              onClick={onNewDeckVariant}
              title="Create new deck variant"
              className="h-6 px-2 rounded-[5px] border text-[10.5px] font-medium flex items-center gap-1 cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
            >
              <Plus size={10} />
              New
            </button>
          </div>
        </div>

        <div className="space-y-1 max-h-[176px] overflow-y-auto pr-0.5">
          {decks.map((d, idx) => {
            const active = d.id === activeDeckId;
            const label = formatDeckLabel(d, idx);
            const isRenaming = renamingDeckId === d.id;

            if (isRenaming) {
              return (
                <input
                  key={d.id}
                  autoFocus
                  value={deckNameDraft}
                  onChange={(e) => setDeckNameDraft(e.target.value)}
                  onBlur={() => {
                    setRenamingDeckId(null);
                    const nextName = deckNameDraft.trim();
                    if (nextName && nextName !== label) {
                      onRenameDeck(d.id, nextName);
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                    if (e.key === 'Escape') {
                      setRenamingDeckId(null);
                      setDeckNameDraft(label);
                    }
                  }}
                  className="w-full h-7 px-2 rounded-[6px] border text-[11.5px] font-medium outline-none"
                  style={{
                    borderColor: 'var(--accent-focus)',
                    backgroundColor: 'var(--bg-app)',
                    color: 'var(--text-primary)',
                  }}
                />
              );
            }

            return (
              <div
                key={d.id}
                className="group h-7 px-2 rounded-[6px] border flex items-center justify-between gap-1.5 transition-colors"
                style={{
                  borderColor: active ? 'var(--border-strong)' : 'transparent',
                  backgroundColor: active ? 'var(--bg-surface-subtle)' : 'transparent',
                  color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                }}
              >
                <button
                  type="button"
                  onClick={() => onSelectDeck(d.id)}
                  onDoubleClick={() => {
                    setDeckNameDraft(label);
                    setRenamingDeckId(d.id);
                  }}
                  title={`${label} · Double-click to rename`}
                  className="flex-1 min-w-0 h-full flex items-center gap-1.5 text-left cursor-pointer"
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full shrink-0"
                    style={
                      active
                        ? { backgroundColor: 'var(--accent-signal)' }
                        : { border: '1px solid var(--border-strong)' }
                    }
                  />
                  <span className={`text-[11.5px] truncate ${active ? 'font-semibold' : 'font-medium'}`}>
                    {label}
                  </span>
                  <span
                    className="font-mono-tech text-[9.5px] uppercase px-1 py-0.2 rounded-[3px] shrink-0"
                    style={{
                      backgroundColor: active ? 'var(--bg-surface)' : 'var(--bg-surface-subtle)',
                      color: 'var(--text-muted)',
                    }}
                  >
                    {d.language}
                  </span>
                </button>

                <div className="flex items-center gap-0.5 shrink-0">
                  {!active && (
                    <span
                      className="font-mono-tech text-[10px] group-hover:hidden pr-0.5"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {d.slides.length}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setDeckNameDraft(label);
                      setRenamingDeckId(d.id);
                    }}
                    title="Rename deck"
                    className={`p-0.5 rounded cursor-pointer hover:opacity-100 ${
                      active ? 'opacity-70' : 'opacity-0 group-hover:opacity-75'
                    }`}
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    <Pencil size={10} />
                  </button>
                  <button
                    type="button"
                    onClick={() => onRequestDeleteDeck({ id: d.id, label })}
                    title="Delete deck"
                    className={`p-0.5 rounded cursor-pointer hover:opacity-100 ${
                      active ? 'opacity-75' : 'opacity-0 group-hover:opacity-80'
                    }`}
                    style={{ color: 'var(--status-danger)' }}
                  >
                    <X size={11} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Pinned Feature Graphic (only for Play Store / Landscape decks) */}
      {!isSocialDeck && (
        <div
          className="rounded-[8px] border p-2 transition-colors"
          style={{
            borderColor: bannerSelected ? 'var(--accent-focus)' : 'var(--border-subtle)',
            borderWidth: bannerSelected ? '1.5px' : '1px',
            backgroundColor: bannerSelected ? 'var(--bg-surface-subtle)' : 'var(--bg-app)',
          }}
        >
          <div className="flex items-center justify-between mb-1.5">
            <span
              className="text-[10px] font-semibold uppercase tracking-wider flex items-center gap-1.5"
              style={{ color: bannerSelected ? 'var(--text-primary)' : 'var(--text-secondary)' }}
            >
              <ImageIcon size={11} />
              <span>Banner</span>
              {bannerSelected && (
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: 'var(--accent-signal)' }}
                />
              )}
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={deck.feature_graphic.enabled}
              title="Include Feature Graphic in Export"
              onClick={() =>
                updateActiveDeck((d) => ({
                  ...d,
                  feature_graphic: { ...d.feature_graphic, enabled: !d.feature_graphic.enabled },
                }))
              }
              className="w-7 h-4 rounded-full p-0.5 flex items-center transition-colors cursor-pointer"
              style={{
                backgroundColor: deck.feature_graphic.enabled ? 'var(--accent-primary)' : 'var(--border-strong)',
                justifyContent: deck.feature_graphic.enabled ? 'flex-end' : 'flex-start',
              }}
            >
              <span
                className="w-3 h-3 rounded-full block transition-transform"
                style={{
                  backgroundColor: deck.feature_graphic.enabled ? 'var(--accent-primary-text)' : 'var(--bg-surface)',
                }}
              />
            </button>
          </div>
          <button
            type="button"
            onClick={() => setSelectedTarget('feature_graphic')}
            className="block rounded-[4px] overflow-hidden border cursor-pointer relative"
            style={{
              width: `${fgWidth}px`,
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
      )}

      {/* Slides Header */}
      <div className="flex items-center justify-between pt-1">
        <span className="font-mono-tech text-[10.5px] font-semibold tracking-wider" style={{ color: 'var(--text-secondary)' }}>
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
