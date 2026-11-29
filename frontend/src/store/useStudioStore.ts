import { create } from 'zustand';
import { api } from '../api/client';
import type {
  Deck,
  GeneratedAsset,
  ProjectDetail,
  Screenshot,
  Slide,
  StudioViewMode,
} from '../types/studio';

export type SelectionTarget = 'feature_graphic' | string | null;
export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

interface StudioSnapshot {
  decks: Deck[];
  activeDeckId: string | null;
  selectedTarget: SelectionTarget;
}

interface StudioState {
  studioTheme: 'light' | 'dark';
  project: ProjectDetail | null;
  activeDeckId: string | null;
  selectedTarget: SelectionTarget;
  viewMode: StudioViewMode;
  zoom: number | 'fit';
  showSafeZones: boolean;
  saveStatus: SaveStatus;
  past: StudioSnapshot[];
  future: StudioSnapshot[];

  toggleStudioTheme: () => void;
  setProject: (project: ProjectDetail | null, preferredDeckId?: string) => void;
  setActiveDeckId: (deckId: string) => void;
  setSelectedTarget: (target: SelectionTarget) => void;
  setViewMode: (mode: StudioViewMode) => void;
  setZoom: (zoom: number | 'fit') => void;
  toggleSafeZones: () => void;

  updateProjectMeta: (name: string) => Promise<void>;
  renameDeck: (deckId: string, name: string) => Promise<void>;
  deleteDeck: (deckId: string) => Promise<number>;
  updateActiveDeck: (
    updater: (deck: Deck) => Deck,
    options?: { pushHistory?: boolean; persist?: boolean }
  ) => void;
  updateSlideLocal: (
    slideId: string,
    updater: (slide: Slide) => Slide,
    options?: { pushHistory?: boolean; persist?: boolean }
  ) => void;
  addSlideToActiveDeck: (payload: { duplicate_slide_id?: string; screenshot_id?: string | null }) => Promise<void>;
  deleteSlideFromActiveDeck: (slideId: string) => Promise<void>;
  reorderActiveDeckSlides: (orderedIds: string[]) => Promise<void>;

  addTranslatedDeck: (deck: Deck) => void;
  applyReplacedScreenshot: (screenshot: Screenshot, palette: string[]) => void;
  addUploadedScreenshots: (screenshots: Screenshot[], palette: string[]) => void;
  setAllScreenshots: (screenshots: Screenshot[], palette?: string[]) => void;
  updateScreenshotsMetadata: (screenshots: Screenshot[]) => void;
  removeScreenshotFromProject: (screenshotId: string, palette: string[]) => void;
  addGeneratedAsset: (asset: GeneratedAsset) => void;
  replaceSlideFromServer: (slide: Slide) => void;
  replaceDeckFromServer: (deck: Deck) => void;

  undo: () => void;
  redo: () => void;
}

const MAX_HISTORY = 40;
const deckSaveTimers = new Map<string, number>();
const slideSaveTimers = new Map<string, number>();

function cloneSnapshot(state: StudioState): StudioSnapshot | null {
  if (!state.project) return null;
  return {
    decks: structuredClone(state.project.decks),
    activeDeckId: state.activeDeckId,
    selectedTarget: state.selectedTarget,
  };
}

function getInitialTheme(): 'light' | 'dark' {
  try {
    const saved = localStorage.getItem('playdeck_studio_theme');
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // ignore storage access issues
  }
  return 'light';
}

function applyDomTheme(theme: 'light' | 'dark'): void {
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-theme', theme);
  }
  try {
    localStorage.setItem('playdeck_studio_theme', theme);
  } catch {
    // ignore
  }
}

const initialTheme = getInitialTheme();
applyDomTheme(initialTheme);

export const useStudioStore = create<StudioState>((set, get) => {
  const scheduleDeckPersist = (deck: Deck) => {
    const prev = deckSaveTimers.get(deck.id);
    if (prev) window.clearTimeout(prev);
    set({ saveStatus: 'saving' });
    const timer = window.setTimeout(async () => {
      try {
        await api.updateDeck(deck.id, {
          name: deck.name,
          language: deck.language,
          canvas_preset: deck.canvas_preset,
          tone: deck.tone,
          visual_style: deck.visual_style,
          theme: deck.theme,
          feature_graphic: deck.feature_graphic,
          aso_copy: deck.aso_copy,
        });
        set({ saveStatus: 'saved' });
      } catch {
        set({ saveStatus: 'error' });
      }
    }, 420);
    deckSaveTimers.set(deck.id, timer);
  };

  const scheduleSlidePersist = (slide: Slide) => {
    const prev = slideSaveTimers.get(slide.id);
    if (prev) window.clearTimeout(prev);
    set({ saveStatus: 'saving' });
    const timer = window.setTimeout(async () => {
      try {
        await api.updateSlide(slide.id, {
          screenshot_id: slide.screenshot_id,
          secondary_screenshot_id: slide.secondary_screenshot_id,
          clear_secondary_screenshot: slide.secondary_screenshot_id === null,
          layout_variant: slide.layout_variant,
          badge_text: slide.badge_text,
          headline: slide.headline,
          subheadline: slide.subheadline,
          config: slide.config,
        });
        set({ saveStatus: 'saved' });
      } catch {
        set({ saveStatus: 'error' });
      }
    }, 420);
    slideSaveTimers.set(slide.id, timer);
  };

  return {
    studioTheme: initialTheme,
    project: null,
    activeDeckId: null,
    selectedTarget: null,
    viewMode: 'single',
    zoom: 'fit',
    showSafeZones: false,
    saveStatus: 'idle',
    past: [],
    future: [],

    toggleStudioTheme: () =>
      set((state) => {
        const next = state.studioTheme === 'light' ? 'dark' : 'light';
        applyDomTheme(next);
        return { studioTheme: next };
      }),

    setProject: (project, preferredDeckId) =>
      set(() => {
        if (!project) {
          return { project: null, activeDeckId: null, selectedTarget: null, past: [], future: [] };
        }
        const deck =
          (preferredDeckId ? project.decks.find((d) => d.id === preferredDeckId) : undefined) ??
          project.decks[0] ??
          null;
        const firstSlide = deck?.slides[0]?.id ?? (deck?.feature_graphic.enabled ? 'feature_graphic' : null);
        return {
          project,
          activeDeckId: deck?.id ?? null,
          selectedTarget: firstSlide,
          past: [],
          future: [],
          saveStatus: 'idle',
        };
      }),

    setActiveDeckId: (deckId) =>
      set((state) => {
        const deck = state.project?.decks.find((d) => d.id === deckId);
        const firstSlide = deck?.slides[0]?.id ?? (deck?.feature_graphic.enabled ? 'feature_graphic' : null);
        return { activeDeckId: deckId, selectedTarget: firstSlide };
      }),

    setSelectedTarget: (target) => set({ selectedTarget: target }),
    setViewMode: (mode) => set({ viewMode: mode }),
    setZoom: (zoom) => set({ zoom }),
    toggleSafeZones: () => set((state) => ({ showSafeZones: !state.showSafeZones })),

    updateProjectMeta: async (name) => {
      const proj = get().project;
      if (!proj) return;
      const updated = await api.updateProject(proj.id, { name });
      set((state) => ({
        project: state.project ? { ...state.project, name: updated.name, slug: updated.slug } : null,
      }));
    },

    renameDeck: async (deckId, name) => {
      const cleaned = name.trim();
      set((state) => {
        if (!state.project) return {};
        return {
          project: {
            ...state.project,
            decks: state.project.decks.map((d) => (d.id === deckId ? { ...d, name: cleaned } : d)),
          },
          saveStatus: 'saving',
        };
      });
      try {
        const updated = await api.updateDeck(deckId, { name: cleaned });
        set((state) => {
          if (!state.project) return { saveStatus: 'saved' };
          return {
            project: {
              ...state.project,
              decks: state.project.decks.map((d) => (d.id === deckId ? { ...d, name: updated.name } : d)),
            },
            saveStatus: 'saved',
          };
        });
      } catch (err) {
        set({ saveStatus: 'error' });
        throw err;
      }
    },

    deleteDeck: async (deckId) => {
      const pendingTimer = deckSaveTimers.get(deckId);
      if (pendingTimer) {
        window.clearTimeout(pendingTimer);
        deckSaveTimers.delete(deckId);
      }
      await api.deleteDeck(deckId);
      let remainingCount = 0;
      set((state) => {
        if (!state.project) return {};
        const remaining = state.project.decks.filter((d) => d.id !== deckId);
        remainingCount = remaining.length;
        const switchedActive =
          state.activeDeckId === deckId
            ? remaining[remaining.length - 1]?.id ?? null
            : state.activeDeckId;
        const nextDeck = remaining.find((d) => d.id === switchedActive) ?? null;
        const nextTarget =
          state.activeDeckId === deckId
            ? nextDeck?.slides[0]?.id ?? (nextDeck?.feature_graphic.enabled ? 'feature_graphic' : null)
            : state.selectedTarget;
        return {
          project: { ...state.project, decks: remaining },
          activeDeckId: switchedActive,
          selectedTarget: nextTarget,
          past: [],
          future: [],
          saveStatus: 'idle',
        };
      });
      return remainingCount;
    },

    updateActiveDeck: (updater, options) => {
      const pushHistory = options?.pushHistory ?? true;
      const persist = options?.persist ?? true;
      const currentState = get();
      if (!currentState.project || !currentState.activeDeckId) return;

      const snapshot = pushHistory ? cloneSnapshot(currentState) : null;
      let updatedDeck: Deck | null = null;

      const nextDecks = currentState.project.decks.map((d) => {
        if (d.id !== currentState.activeDeckId) return d;
        updatedDeck = updater(d);
        return updatedDeck;
      });

      set((state) => ({
        project: state.project ? { ...state.project, decks: nextDecks } : null,
        past: snapshot ? [...state.past.slice(-(MAX_HISTORY - 1)), snapshot] : state.past,
        future: snapshot ? [] : state.future,
      }));

      if (persist && updatedDeck) {
        scheduleDeckPersist(updatedDeck);
      }
    },

    updateSlideLocal: (slideId, updater, options) => {
      const pushHistory = options?.pushHistory ?? true;
      const persist = options?.persist ?? true;
      const currentState = get();
      if (!currentState.project || !currentState.activeDeckId) return;

      const snapshot = pushHistory ? cloneSnapshot(currentState) : null;
      let updatedSlide: Slide | null = null;

      const nextDecks = currentState.project.decks.map((d) => {
        if (d.id !== currentState.activeDeckId) return d;
        return {
          ...d,
          slides: d.slides.map((s) => {
            if (s.id !== slideId) return s;
            updatedSlide = updater(s);
            return updatedSlide;
          }),
        };
      });

      set((state) => ({
        project: state.project ? { ...state.project, decks: nextDecks } : null,
        past: snapshot ? [...state.past.slice(-(MAX_HISTORY - 1)), snapshot] : state.past,
        future: snapshot ? [] : state.future,
      }));

      if (persist && updatedSlide) {
        scheduleSlidePersist(updatedSlide);
      }
    },

    addSlideToActiveDeck: async (payload) => {
      const state = get();
      if (!state.project || !state.activeDeckId) return;
      const created = await api.addSlide(state.activeDeckId, payload);
      set((curr) => {
        if (!curr.project) return {};
        return {
          project: {
            ...curr.project,
            decks: curr.project.decks.map((d) =>
              d.id === curr.activeDeckId ? { ...d, slides: [...d.slides, created] } : d
            ),
          },
          selectedTarget: created.id,
        };
      });
    },

    deleteSlideFromActiveDeck: async (slideId) => {
      const state = get();
      if (!state.project || !state.activeDeckId) return;
      await api.deleteSlide(slideId);
      set((curr) => {
        if (!curr.project) return {};
        const nextDecks = curr.project.decks.map((d) => {
          if (d.id !== curr.activeDeckId) return d;
          const remaining = d.slides
            .filter((s) => s.id !== slideId)
            .map((s, idx) => ({ ...s, sort_order: idx }));
          return { ...d, slides: remaining };
        });
        const activeDeck = nextDecks.find((d) => d.id === curr.activeDeckId);
        const nextTarget =
          curr.selectedTarget === slideId
            ? activeDeck?.slides[0]?.id ?? 'feature_graphic'
            : curr.selectedTarget;
        return {
          project: { ...curr.project, decks: nextDecks },
          selectedTarget: nextTarget,
        };
      });
    },

    reorderActiveDeckSlides: async (orderedIds) => {
      const state = get();
      if (!state.project || !state.activeDeckId) return;
      const deckId = state.activeDeckId;
      // Optimistic reorder
      set((curr) => {
        if (!curr.project) return {};
        return {
          project: {
            ...curr.project,
            decks: curr.project.decks.map((d) => {
              if (d.id !== deckId) return d;
              const byId = new Map(d.slides.map((s) => [s.id, s]));
              const reordered: Slide[] = [];
              orderedIds.forEach((id, idx) => {
                const found = byId.get(id);
                if (found) reordered.push({ ...found, sort_order: idx });
              });
              return { ...d, slides: reordered };
            }),
          },
        };
      });
      const updated = await api.reorderSlides(deckId, orderedIds);
      get().replaceDeckFromServer(updated);
    },

    addTranslatedDeck: (deck) =>
      set((state) => {
        if (!state.project) return {};
        return {
          project: { ...state.project, decks: [...state.project.decks, deck] },
          activeDeckId: deck.id,
          selectedTarget: deck.slides[0]?.id ?? 'feature_graphic',
        };
      }),

    applyReplacedScreenshot: (screenshot, palette) =>
      set((state) => {
        if (!state.project) return {};
        return {
          project: {
            ...state.project,
            extracted_palette: palette,
            screenshots: state.project.screenshots.map((s) =>
              s.id === screenshot.id ? screenshot : s
            ),
          },
        };
      }),

    addUploadedScreenshots: (screenshots, palette) =>
      set((state) => {
        if (!state.project) return {};
        return {
          project: {
            ...state.project,
            extracted_palette: palette,
            screenshots: [...state.project.screenshots, ...screenshots],
          },
        };
      }),

    setAllScreenshots: (screenshots, palette) =>
      set((state) => {
        if (!state.project) return {};
        return {
          project: {
            ...state.project,
            extracted_palette: palette ?? state.project.extracted_palette,
            screenshots,
          },
        };
      }),

    updateScreenshotsMetadata: (screenshots) =>
      set((state) => {
        if (!state.project) return {};
        const byId = new Map(screenshots.map((s) => [s.id, s]));
        return {
          project: {
            ...state.project,
            screenshots: state.project.screenshots.map((s) => byId.get(s.id) ?? s),
          },
        };
      }),

    removeScreenshotFromProject: (screenshotId, palette) =>
      set((state) => {
        if (!state.project) return {};
        return {
          project: {
            ...state.project,
            extracted_palette: palette,
            screenshots: state.project.screenshots.filter((s) => s.id !== screenshotId),
          },
        };
      }),

    addGeneratedAsset: (asset) =>
      set((state) => {
        if (!state.project) return {};
        return {
          project: {
            ...state.project,
            generated_assets: [asset, ...state.project.generated_assets],
          },
        };
      }),

    replaceSlideFromServer: (slide) =>
      set((state) => {
        if (!state.project) return {};
        return {
          project: {
            ...state.project,
            decks: state.project.decks.map((d) =>
              d.id === slide.deck_id
                ? { ...d, slides: d.slides.map((s) => (s.id === slide.id ? slide : s)) }
                : d
            ),
          },
        };
      }),

    replaceDeckFromServer: (deck) =>
      set((state) => {
        if (!state.project) return {};
        return {
          project: {
            ...state.project,
            decks: state.project.decks.map((d) => (d.id === deck.id ? deck : d)),
          },
        };
      }),

    undo: () => {
      const state = get();
      if (!state.project || state.past.length === 0) return;
      const previous = state.past[state.past.length - 1];
      if (!previous) return;
      const currentSnap = cloneSnapshot(state);
      const restoredDeck = previous.decks.find((d) => d.id === previous.activeDeckId);
      set({
        project: { ...state.project, decks: previous.decks },
        activeDeckId: previous.activeDeckId,
        selectedTarget: previous.selectedTarget,
        past: state.past.slice(0, -1),
        future: currentSnap ? [currentSnap, ...state.future].slice(0, MAX_HISTORY) : state.future,
      });
      if (restoredDeck) {
        scheduleDeckPersist(restoredDeck);
        restoredDeck.slides.forEach((s) => scheduleSlidePersist(s));
      }
    },

    redo: () => {
      const state = get();
      if (!state.project || state.future.length === 0) return;
      const next = state.future[0];
      if (!next) return;
      const currentSnap = cloneSnapshot(state);
      const restoredDeck = next.decks.find((d) => d.id === next.activeDeckId);
      set({
        project: { ...state.project, decks: next.decks },
        activeDeckId: next.activeDeckId,
        selectedTarget: next.selectedTarget,
        past: currentSnap ? [...state.past, currentSnap].slice(-MAX_HISTORY) : state.past,
        future: state.future.slice(1),
      });
      if (restoredDeck) {
        scheduleDeckPersist(restoredDeck);
        restoredDeck.slides.forEach((s) => scheduleSlidePersist(s));
      }
    },
  };
});
