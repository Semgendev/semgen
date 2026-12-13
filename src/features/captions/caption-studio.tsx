"use client";

import { createSupabaseBrowserClient } from "@/lib/supabase/client";

import { BrollPanel } from "../broll/broll-panel";
import { EMPTY_BROLL, resolveBroll, type Broll } from "../broll/plan";
import type { BrollProps, BrollSource } from "../broll/remotion/broll-layer";
import type { BrollUrls } from "../broll/urls";
import type { SceneLuma } from "./readable";
import { useTranslations } from "next-intl";
import { createPortal } from "react-dom";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  useTransition,
  type ReactNode,
} from "react";

import { Button } from "@/components/ui/button";
import { useStableSignedUrl } from "@/lib/stable-url";
import { cn } from "@/lib/utils";

import { saveCustomColors } from "@/features/preferences/actions";
import { MAX_CUSTOM_COLORS } from "@/features/preferences/schemas";

import { usePlayerControls } from "@/features/projects/player";
import { useRouter } from "@/i18n/routing";
import { setEditPlan } from "@/features/edit/actions";
import { EditPanel } from "@/features/edit/edit-panel";
import { magicEdit } from "@/features/edit/plan-ops";
import { startTranscription } from "@/features/transcription/actions";
import type { EditPlan } from "@/features/edit/plan";
import type { TranscriptWord } from "@/features/transcription/types";

import { setCaptionStyle } from "./actions";
import {
  useCaptionWords,
  usePublishCaptionPresetId,
  useBlockRequest,
  usePublishLostMoves,
  useMovesBridge,
  usePublishMovesSave,
  usePublishSplitBlocks,
  usePublishPickedBlock,
  useRequestBlock,
  usePublishTranscriptVisible,
} from "./caption-words";
import { CaptionPlayer } from "./caption-player";
import { applyColors, type CaptionColors } from "./colors";
import { MovePanel, MoveScopeBar } from "./move-panel";
import {
  blockKey,
  isHidden,
  isSplit,
  lostBlockKeys,
  hasSharedMoves,
  isApart,
  placementOf,
  resetElement,
  resetBlock,
  isBlockMoved,
  setApart,
  setHidden,
  setSplit,
  setWordLook,
  shiftElement,
  wordLookOf,
  withStyleMoves,
  type CaptionMoves,
  type PartId,
  type ElementId,
  type MoveTarget,
  type StyleMoves,
} from "./moves";
import { WordColorPanel, type WordScope } from "./word-color-panel";
import type { SplitBlocks } from "./caption-words";
import { paginate } from "./paginate";
import type { CaptionEditor } from "./remotion/captioned-video";
import { CAPTION_PRESETS, CARD_LIGHTS, DEFAULT_PRESET, PRESET_IDS, type PresetId } from "./presets";
import { SettingsPanel } from "./settings-panel";
import { PANEL_CARD, StylePanel } from "./style-panel";
import { StudioDrawer } from "./studio-drawer";
import { StudioTabs, type TabId } from "./studio-tabs";
import { applyTweaks, hasEcho, hasLight, hasShadow, hasTweaks, type CaptionTweaks } from "./tweaks";

// Colour pickers save a moment after the last change (a native picker fires on every move).
const SAVE_DELAY_MS = 500;

// The video with its captions, the gallery of styles (each one animated in a loop) and the settings
// (colours, font, animation, position, outline). Every choice applies at once and is saved in the
// background.
// arrow presses closer than this are one step of the undo history
const MOVES_BURST_MS = 900;
const MAX_MOVES_STEPS = 100;

// what one step of the undo history brings back
type StudioLook = {
  preset: PresetId;
  colors: CaptionColors;
  tweaks: CaptionTweaks;
  moves: CaptionMoves;
  editPlan: EditPlan;
};

const NO_BROLL_URLS: BrollUrls = {};
const BROLL_POLL_MS = 2500;

// sessionStorage sends no event in the same tab: the component re-reads it after its own writes
const noSubscribe = () => () => {};

export function CaptionStudio({
  projectId,
  src,
  initialPreset,
  initialColors,
  initialTweaks,
  initialMoves,
  initialCustomColors,
  titleSlot,
  transcriptionSlot,
  initialEditPlan,
  durationMs,
  sourceWords,
  scene = null,
  initialBroll = EMPTY_BROLL,
  initialBrollUrls = NO_BROLL_URLS,
}: {
  projectId: string;
  src: string;
  initialPreset: PresetId;
  initialColors: CaptionColors;
  initialTweaks: CaptionTweaks;
  initialMoves: CaptionMoves;
  initialCustomColors: string[];
  titleSlot: ReactNode;
  // null when the project has no video to transcribe: the tab is not shown
  transcriptionSlot: ReactNode | null;
  // the auto-edit (cuts, zoom, transitions, sounds), found on the words of the original transcript
  initialEditPlan: EditPlan;
  durationMs: number;
  sourceWords: Pick<TranscriptWord, "text" | "start" | "end">[];
  // how bright the video is behind the captions (readable colours, readable.ts)
  scene?: SceneLuma | null;
  // the user's photos and clips placed over the video, and links to their files
  initialBroll?: Broll;
  initialBrollUrls?: BrollUrls;
}) {
  const t = useTranslations("captions");
  // a refresh of the page signs the video again: the player keeps the address it already plays
  const stableSrc = useStableSignedUrl(src);
  const words = useCaptionWords();
  const [preset, setPreset] = useState<PresetId>(initialPreset);
  const [colors, setColors] = useState<CaptionColors>(initialColors);
  const [tweaks, setTweaks] = useState<CaptionTweaks>(initialTweaks);
  const [customColors, setCustomColors] = useState<string[]>(initialCustomColors);
  // texts moved by hand, per style; the ref always holds the latest (sent with every save)
  const [moves, setMoves] = useState<CaptionMoves>(initialMoves);
  const movesRef = useRef(moves);
  // the text touched on the video, and whether its moves go to every block
  const [picked, setPicked] = useState<{ key: string; element: ElementId } | null>(null);
  // the word tapped twice on the video, whose colour is being chosen (its start, in ms)
  const [colorWord, setColorWord] = useState<number | null>(null);
  // a double tap changes the word, or its whole caption
  const [wordScope, setWordScope] = useState<WordScope>("word");
  // "every block" is chosen by default (all the captions follow the one moved, as in CapCut), each
  // time another text is picked; "this block only" is one tap away at the top of the move window
  const [scope, setScope] = useState<{ id: string; all: boolean }>({ id: "", all: true });
  const pickedId = picked ? `${picked.key}|${picked.element}` : "";
  const everyBlock = scope.id === pickedId ? scope.all : true;
  const setEveryBlock = (all: boolean) => setScope({ id: pickedId, all });
  // the moves as they were when the drag started (the drag gives a distance from there)
  const dragBase = useRef<StyleMoves | undefined | null>(null);
  const videoCard = useRef<HTMLDivElement>(null);
  // On a phone the panel is a drawer under the video (studio-drawer.tsx): a text picked on the video
  // opens it with the move controls; the video shrinks above it and stays whole.
  const studio = useRef<HTMLDivElement>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [pickedBefore, setPickedBefore] = useState(false);
  // A word's colour opens the drawer. A text picked to be moved does not on a phone: the video stays
  // big (a smaller video made the text hard to see) and a bar above it gives the choice "every
  // block / this block only"; its button opens the drawer with the other controls.
  const panelOpen = colorWord !== null;
  if (panelOpen !== pickedBefore) {
    setPickedBefore(panelOpen);
    if (panelOpen) setDrawerOpen(true);
  }
  // On a phone, everything on the screen but the video picture (header, title, timeline, buttons):
  // the picture takes what is left above the drawer.
  useEffect(() => {
    const card = videoCard.current;
    if (!card) return;
    const measure = () => {
      const picture = card.querySelector<HTMLElement>("[data-player-picture]");
      const top = card.getBoundingClientRect().top + window.scrollY;
      const around = card.offsetHeight - (picture?.offsetHeight ?? 0);
      studio.current?.style.setProperty("--video-top", `${Math.round(top + around + 8)}px`);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(card);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);
  // On a phone, with the drawer closed, swiping up anywhere opens it on the current tool instead of
  // scrolling the page into an empty space (Ashanti, 2026-12-09). The drawer's own handle, a text
  // being moved on the video and swipes down are left alone.
  useEffect(() => {
    if (drawerOpen || picked) return;
    if (!window.matchMedia("(max-width: 1023px)").matches) return;
    let start: { x: number; y: number } | null = null;
    const onStart = (event: TouchEvent) => {
      const touch = event.touches[0];
      const inDrawer =
        event.target instanceof Element && event.target.closest("[data-studio-drawer]");
      start =
        touch && event.touches.length === 1 && !inDrawer
          ? { x: touch.clientX, y: touch.clientY }
          : null;
    };
    const onMove = (event: TouchEvent) => {
      const touch = event.touches[0];
      if (!start || !touch) return;
      const dy = touch.clientY - start.y;
      if (dy < -24 && Math.abs(dy) > Math.abs(touch.clientX - start.x)) {
        event.preventDefault();
        start = null;
        setDrawerOpen(true);
      }
    };
    window.addEventListener("touchstart", onStart, { passive: true });
    window.addEventListener("touchmove", onMove, { passive: false });
    return () => {
      window.removeEventListener("touchstart", onStart);
      window.removeEventListener("touchmove", onMove);
    };
  }, [drawerOpen, picked]);
  // an animation was just chosen: the settings preview plays it once (id changes at every click)
  const [replay, setReplay] = useState<{ id: number; mode: "once" | "stop" } | null>(null);
  const [failed, setFailed] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const player = usePlayerControls();
  // the text is checked before the style is chosen: the transcript is the first tab
  const [tab, setTab] = useState<TabId>(transcriptionSlot ? "transcription" : "styles");
  // the transcript tab cuts its lines like the chosen style
  const publishPresetId = usePublishCaptionPresetId();
  useEffect(() => {
    publishPresetId?.(preset);
  }, [publishPresetId, preset]);
  const publishTranscriptVisible = usePublishTranscriptVisible();
  useEffect(() => {
    publishTranscriptVisible?.(tab === "transcription");
  }, [publishTranscriptVisible, tab]);
  const [, startSaving] = useTransition();

  // The auto-edit: applied at once on the video, saved a moment after the last change.
  const [editPlan, setEditPlanState] = useState<EditPlan>(initialEditPlan);
  const [broll, setBroll] = useState<Broll>(initialBroll);
  const [brollUrls, setBrollUrls] = useState<BrollUrls>(initialBrollUrls);
  const changeBroll = useCallback((next: Broll, urls?: BrollUrls) => {
    setBroll(next);
    if (urls) setBrollUrls(urls);
  }, []);
  // Claude is placing the b-roll: read the project (RLS: its owner) until it is done
  const brollPlacing = broll.status === "placing";
  useEffect(() => {
    if (!brollPlacing) return;
    const supabase = createSupabaseBrowserClient();
    const timer = setInterval(async () => {
      const { data } = await supabase.from("projects").select("broll").eq("id", projectId).single();
      const latest = resolveBroll(data?.broll);
      if (latest.status !== "placing") setBroll(latest);
    }, BROLL_POLL_MS);
    return () => clearInterval(timer);
  }, [brollPlacing, projectId]);
  const brollShown = useMemo<BrollProps | null>(() => {
    const sources: Record<string, BrollSource> = {};
    for (const item of broll.media) {
      const url = brollUrls[item.id];
      if (url)
        sources[item.id] = {
          src: url.src,
          kind: item.kind,
          width: item.width,
          height: item.height,
        };
    }
    return broll.placements.length > 0 ? { placements: broll.placements, sources } : null;
  }, [broll, brollUrls]);
  const [editSave, setEditSave] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const editTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const editPending = useRef<EditPlan | null>(null);
  const flushEdit = useCallback(() => {
    if (editTimer.current) clearTimeout(editTimer.current);
    editTimer.current = null;
    const waiting = editPending.current;
    editPending.current = null;
    if (waiting) void setEditPlan(projectId, waiting);
  }, [projectId]);
  useEffect(() => {
    window.addEventListener("pagehide", flushEdit);
    return () => {
      window.removeEventListener("pagehide", flushEdit);
      flushEdit();
    };
  }, [flushEdit]);
  const publishSave = usePublishMovesSave();
  // Saved a moment after the last change; the header shows the same "saving / saved" for it as for
  // the style, so every change of the studio reads as saved in one place.
  function saveEdit(next: EditPlan, delayMs: number) {
    setEditPlanState(next);
    setEditSave("saving");
    publishSave?.("saving");
    editPending.current = next;
    if (editTimer.current) clearTimeout(editTimer.current);
    editTimer.current = setTimeout(() => {
      editTimer.current = null;
      editPending.current = null;
      void setEditPlan(projectId, next).then((result) => {
        setEditSave(result.ok ? "saved" : "error");
        publishSave?.(result.ok ? "saved" : "error");
      });
    }, delayMs);
  }
  function changeEdit(next: EditPlan) {
    recordStep(true);
    saveEdit(next, SAVE_DELAY_MS);
  }
  // "Edit my video in 1 click" before any transcript: the transcription is started, and the edit is
  // made as soon as the words arrive (kept across a reload of the page, per project)
  const magicKey = `semgen:magic-after-text:${projectId}`;
  const [, setMagicVersion] = useState(0);
  const magicPending = useSyncExternalStore(
    noSubscribe,
    () => window.sessionStorage.getItem(magicKey) !== null,
    () => false,
  );
  const setMagicPending = (on: boolean) => {
    if (on) window.sessionStorage.setItem(magicKey, "1");
    else window.sessionStorage.removeItem(magicKey);
    setMagicVersion((version) => version + 1);
  };
  const router = useRouter();
  function magicAfterText() {
    setMagicPending(true);
    void startTranscription(projectId, null).then((result) => {
      // already running counts too: the edit waits for it
      if (!result.ok && result.code !== "already_running") {
        setMagicPending(false);
        setTab("transcription");
      }
      router.refresh();
    });
  }
  function applyMagicEdit() {
    setMagicPending(false);
    changeEdit(magicEdit(editPlan, sourceWords, durationMs));
    setTab("edit");
  }
  useEffect(() => {
    if (!magicPending || sourceWords.length === 0 || durationMs <= 0) return;
    // right after this render (the words just arrived), not inside it
    const timer = window.setTimeout(applyMagicEdit, 0);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the words arrive
  }, [magicPending, sourceWords]);

  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // the change waiting for its save (they are grouped a moment after the last one)
  const pending = useRef<{
    preset: PresetId;
    colors: CaptionColors;
    tweaks: CaptionTweaks;
    moves: CaptionMoves;
  } | null>(null);

  // Sends the waiting change now. Leaving the page or hiding the tab must not lose the last choice.
  const flush = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const waiting = pending.current;
    pending.current = null;
    if (waiting) {
      void setCaptionStyle(
        projectId,
        waiting.preset,
        waiting.colors,
        waiting.tweaks,
        waiting.moves,
      );
    }
  }, [projectId]);

  useEffect(() => {
    const onHidden = () => {
      if (document.visibilityState === "hidden") flush();
    };
    document.addEventListener("visibilitychange", onHidden);
    window.addEventListener("pagehide", flush);
    return () => {
      document.removeEventListener("visibilitychange", onHidden);
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, [flush]);

  function save(
    nextPreset: PresetId,
    nextColors: CaptionColors,
    nextTweaks: CaptionTweaks,
    delayMs: number,
  ) {
    setFailed(false);
    publishSave?.("saving");
    if (timer.current) clearTimeout(timer.current);
    const nextMoves = movesRef.current;
    pending.current = {
      preset: nextPreset,
      colors: nextColors,
      tweaks: nextTweaks,
      moves: nextMoves,
    };
    timer.current = setTimeout(() => {
      timer.current = null;
      pending.current = null;
      startSaving(async () => {
        const result = await setCaptionStyle(
          projectId,
          nextPreset,
          nextColors,
          nextTweaks,
          nextMoves,
        );
        if (!result.ok) setFailed(true);
        publishSave?.(result.ok ? "saved" : "error");
      });
    }, delayMs);
  }

  function choose(next: PresetId) {
    // choosing the style that is already chosen opens its settings
    if (next === preset) {
      setSettingsOpen(true);
      return;
    }
    // colours stay; the other adjustments belong to the style that was left (the texts moved by
    // hand stay with their style, its blocks are not the same as the new one's)
    recordStep(false);
    setPicked(null);
    setPreset(next);
    setTweaks({});
    save(next, colors, {}, 0);
    // the new style is seen moving at once: a paused video plays on from where it is
    if (!player.isPlaying()) player.togglePlay();
  }

  function recolor(next: CaptionColors) {
    recordStep(true);
    setColors(next);
    save(preset, next, tweaks, SAVE_DELAY_MS);
  }

  function retweak(next: CaptionTweaks) {
    recordStep(true);
    setTweaks(next);
    save(preset, colors, next, 300);
  }

  function resetSettings() {
    recordStep(false);
    setColors({});
    setTweaks({});
    save(preset, {}, {}, 0);
  }

  function updateCustomColors(next: string[]) {
    setCustomColors(next);
    void saveCustomColors(next);
  }

  function addCustomColor(color: string) {
    updateCustomColors(
      [color, ...customColors.filter((known) => known !== color)].slice(0, MAX_CUSTOM_COLORS),
    );
  }

  function removeCustomColor(color: string) {
    updateCustomColors(customColors.filter((known) => known !== color));
  }

  // every card shows the user's colours, so the choice is made on the real result
  const styles = useMemo(
    () =>
      Object.fromEntries(PRESET_IDS.map((id) => [id, applyColors(CAPTION_PRESETS[id], colors)])),
    [colors],
  );

  function reset() {
    recordStep(false);
    setPicked(null);
    setPreset(DEFAULT_PRESET);
    setColors({});
    setTweaks({});
    save(DEFAULT_PRESET, {}, {}, 0);
  }

  const hasColors = Boolean(colors.text || colors.accent);
  const isDefault = preset === DEFAULT_PRESET && !hasColors && !hasTweaks(tweaks);

  // the video and the settings preview show the style with all the adjustments
  const current = useMemo(
    () => applyTweaks(styles[preset] ?? CAPTION_PRESETS[preset], tweaks),
    [styles, preset, tweaks],
  );

  // The captions of the video (computed again only when the text, the cuts or the way the style
  // cuts change: never for a colour or a move).
  const { layout, grouping, maxWordsPerPage, maxCharsPerLine, keyWord, singleWords, compose } =
    current;
  const pages = useMemo(
    () =>
      paginate(
        words,
        { layout, grouping, maxWordsPerPage, maxCharsPerLine, keyWord, singleWords, compose },
        preset,
      ),
    [
      words,
      layout,
      grouping,
      maxWordsPerPage,
      maxCharsPerLine,
      keyWord,
      singleWords,
      compose,
      preset,
    ],
  );
  const styleMoves = moves[preset];

  // The transcript tab asks for a block to be selected on the video (the icon of a line).
  const blockRequest = useBlockRequest();
  const requestBlock = useRequestBlock();
  const [handledRequest, setHandledRequest] = useState(blockRequest?.id ?? 0);
  if (blockRequest && blockRequest.id !== handledRequest) {
    setHandledRequest(blockRequest.id);
    // a word opened on the transcript, or the text put back to the original: the block is let go
    if (blockRequest.kind === "clear" || blockRequest.kind === "reset-moves") setPicked(null);
    if (blockRequest.kind === "select") {
      const page = pages.find((candidate) => candidate.firstWord >= blockRequest.firstWord);
      if (page) {
        const key = blockKey(page);
        const both =
          page.words.some((word) => word.emphasis) && page.words.some((word) => !word.emphasis);
        setPicked({ key, element: both && isSplit(styleMoves, key) ? "text" : "block" });
      }
    }
  }

  // The cross on the frame (or the panel button): the transcript removes the block's words.
  function deleteBlock(key: string) {
    const page = pages.find((candidate) => blockKey(candidate) === key);
    if (page) requestBlock?.("delete", page.firstWord);
    setPicked(null);
  }
  // Splitting a block in two parts (its text, its key word) and putting it back.
  function splitBlock(key: string) {
    updateMoves(setSplit(freshMoves(), key, true), 0);
    setPicked({ key, element: "text" });
  }
  function mergeBlock(key: string) {
    updateMoves(setSplit(freshMoves(), key, false), 0);
    setPicked(null);
  }
  // The eye of a line of the transcript list: the block is hidden on the video (its words stay),
  // or shown again.
  function toggleHidden(key: string) {
    updateMoves(setHidden(freshMoves(), key, !isHidden(freshMoves(), key)), 0);
    setPicked(null);
  }
  // Removing the words of a part for good: the transcript does it (one step of its undo history).
  function deletePart(key: string, part: PartId) {
    const page = pages.find((candidate) => blockKey(candidate) === key);
    if (page) requestBlock?.(part === "text" ? "delete-text" : "delete-emphasis", page.firstWord);
    setPicked(null);
  }

  // The split and the hidden blocks, told to the transcript list (its "merge" icons and its eyes).
  const splitInfo = useMemo(() => {
    const info: SplitBlocks = {};
    for (const page of pages) {
      const key = blockKey(page);
      const both =
        page.words.some((word) => word.emphasis) && page.words.some((word) => !word.emphasis);
      const split = both && isSplit(styleMoves, key);
      const hidden = isHidden(styleMoves, key);
      if (split || hidden) info[page.firstWord] = { split, hidden };
    }
    return info;
  }, [pages, styleMoves]);
  const splitKey = JSON.stringify(splitInfo);
  const publishSplit = usePublishSplitBlocks();
  useEffect(() => {
    publishSplit?.(JSON.parse(splitKey) as SplitBlocks);
  }, [publishSplit, splitKey]);

  // The block being moved, told to the transcript list (its line is tinted).
  const publishPicked = usePublishPickedBlock();
  const pickedFirstWord = picked
    ? (pages.find((page) => blockKey(page) === picked.key)?.firstWord ?? null)
    : null;
  useEffect(() => {
    publishPicked?.(pickedFirstWord);
  }, [publishPicked, pickedFirstWord]);

  // Moves left behind by a change of the text: they are kept (undo brings the block, and its move,
  // back) and the transcript tab tells the user in its notice.
  const lostCount = useMemo(() => lostBlockKeys(styleMoves, pages).length, [styleMoves, pages]);
  const publishLostMoves = usePublishLostMoves();
  useEffect(() => {
    publishLostMoves?.({ presetId: preset, count: lostCount });
  }, [publishLostMoves, preset, lostCount]);

  // the latest moves of this style (arrows held down move faster than the screen is redrawn)
  function freshMoves(): StyleMoves | undefined {
    return movesRef.current[preset];
  }

  // Every change of the studio can be undone: style, colours, settings, moves and the auto-edit
  // (the undo / redo buttons of the header take them in the order they were made, with the
  // corrections of the text). A burst of arrow presses, one drag or one slider move is one step.
  const lookPast = useRef<StudioLook[]>([]);
  const lookFuture = useRef<StudioLook[]>([]);
  const lastRecord = useRef(0);
  const bridge = useMovesBridge();
  function currentLook(): StudioLook {
    return { preset, colors, tweaks, moves: movesRef.current, editPlan };
  }
  function recordStep(grouped: boolean) {
    const now = Date.now();
    const sameBurst = grouped && now - lastRecord.current < MOVES_BURST_MS;
    lastRecord.current = now;
    if (sameBurst) return;
    lookPast.current = [...lookPast.current.slice(-(MAX_MOVES_STEPS - 1)), currentLook()];
    lookFuture.current = [];
    bridge.changed();
  }
  function restoreLook(look: StudioLook) {
    lastRecord.current = 0;
    movesRef.current = look.moves;
    setMoves(look.moves);
    if (look.preset !== preset) setPicked(null);
    setPreset(look.preset);
    setColors(look.colors);
    setTweaks(look.tweaks);
    save(look.preset, look.colors, look.tweaks, 0);
    if (look.editPlan !== editPlan) saveEdit(look.editPlan, 0);
  }
  function undoLook() {
    const previous = lookPast.current[lookPast.current.length - 1];
    if (!previous) return;
    lookPast.current = lookPast.current.slice(0, -1);
    lookFuture.current = [currentLook(), ...lookFuture.current];
    restoreLook(previous);
  }
  function redoLook() {
    const [next, ...rest] = lookFuture.current;
    if (!next) return;
    lookFuture.current = rest;
    lookPast.current = [...lookPast.current, currentLook()];
    restoreLook(next);
  }
  useEffect(() => {
    bridge.setHandlers({
      undo: undoLook,
      redo: redoLook,
      retry: () => {
        save(preset, colors, tweaks, 0);
        if (editSave === "error") saveEdit(editPlan, 0);
      },
    });
  });

  // record: true = a step of the history; "burst" = joins the previous step when it follows closely;
  // false = no step (the rest of a drag)
  function updateMoves(next: StyleMoves, delayMs: number, record: boolean | "burst" = true) {
    if (record) recordStep(record === "burst");
    const all = withStyleMoves(movesRef.current, preset, next);
    movesRef.current = all;
    setMoves(all);
    save(preset, colors, tweaks, delayMs);
  }

  // The text went back to the original: every move, split and hidden part of every style goes too
  // (one step of the history, so it can be taken back).
  function clearAllMoves() {
    if (Object.keys(movesRef.current).length === 0) return;
    recordStep(false);
    movesRef.current = {};
    setMoves({});
    save(preset, colors, tweaks, 0);
  }

  const target: MoveTarget | null = picked
    ? { ...picked, everyBlock: everyBlock && !isApart(styleMoves, picked.key) }
    : null;

  // stable for the player: a new editor object at every render would redraw the video
  const latestMoves = useRef({
    fresh: freshMoves,
    everyBlock,
    update: updateMoves,
    remove: deleteBlock,
    split: splitBlock,
    merge: mergeBlock,
    toggle: toggleHidden,
    removePart: deletePart,
    clearAll: clearAllMoves,
  });
  useEffect(() => {
    latestMoves.current = {
      fresh: freshMoves,
      everyBlock,
      update: updateMoves,
      remove: deleteBlock,
      split: splitBlock,
      merge: mergeBlock,
      toggle: toggleHidden,
      removePart: deletePart,
      clearAll: clearAllMoves,
    };
  });

  // The transcript list asks for a block to be merged back, or a hidden part to be shown again.
  const handledMoves = useRef(blockRequest?.id ?? 0);
  useEffect(() => {
    if (!blockRequest || blockRequest.id === handledMoves.current) return;
    handledMoves.current = blockRequest.id;
    if (blockRequest.kind === "reset-moves") {
      latestMoves.current.clearAll();
      return;
    }
    const page = pages.find((candidate) => candidate.firstWord >= blockRequest.firstWord);
    if (!page) return;
    const key = blockKey(page);
    const latest = latestMoves.current;
    if (blockRequest.kind === "merge") latest.merge(key);
    else if (blockRequest.kind === "toggle-hidden") latest.toggle(key);
  }, [blockRequest, pages]);
  const deleteLabel = t("move.deleteBlock");
  const splitLabel = t("move.split");
  const deleteTextLabel = t("move.deleteText");
  const deleteKeyWordLabel = t("move.deleteKeyWord");
  const editor = useMemo<CaptionEditor>(
    () => ({
      selected: picked,
      onPick: (key, element) => {
        dragBase.current = null;
        setPicked({ key, element });
      },
      onDeselect: () => {
        dragBase.current = null;
        setPicked(null);
      },
      onWordColor: (start) => {
        dragBase.current = null;
        setPicked(null);
        setColorWord(start);
      },
      onCross: (key, element) => {
        const latest = latestMoves.current;
        if (element === "text" || element === "emphasis") latest.removePart(key, element);
        else latest.remove(key);
      },
      onSplit: (key) => latestMoves.current.split(key),
      labels: {
        delete: deleteLabel,
        split: splitLabel,
        deleteText: deleteTextLabel,
        deleteKeyWord: deleteKeyWordLabel,
      },
      onDrag: (key, element, dx, dy, done) => {
        const latest = latestMoves.current;
        const first = dragBase.current === null;
        if (dragBase.current === null) dragBase.current = latest.fresh();
        const base = dragBase.current;
        const dragged = {
          key,
          element,
          everyBlock: latest.everyBlock && !isApart(base, key),
        };
        // one drag = one step of the history, taken at its first move
        latest.update(shiftElement(base, dragged, dx, dy), done ? 0 : 400, first);
        if (done) dragBase.current = null;
      },
    }),
    [picked, deleteLabel, splitLabel, deleteTextLabel, deleteKeyWordLabel],
  );

  // what the picked text says (title of the panel), and what can be done with it
  const pickedInfo = useMemo(() => {
    if (!picked) return null;
    const page = pages.find((candidate) => blockKey(candidate) === picked.key);
    const kind: "block" | PartId =
      picked.element === "text" || picked.element === "emphasis" ? picked.element : "block";
    if (!page) return { text: "", kind, canSplit: false };
    const chosen = page.words.filter((word) =>
      kind === "block" ? true : kind === "emphasis" ? word.emphasis : !word.emphasis,
    );
    return {
      text: chosen.map((word) => word.text).join(" "),
      kind,
      canSplit:
        page.words.some((word) => word.emphasis) && page.words.some((word) => !word.emphasis),
    };
  }, [picked, pages]);

  const placement = picked ? placementOf(styleMoves, picked.key, picked.element) : null;

  // On the transcript tab, the move window sits in the top right corner of the list (small, the
  // lines stay readable); on the styles tab it takes the place of the panel, as before.
  // (on a phone it is always in the drawer)
  const moveSlot =
    picked &&
    tab === "transcription" &&
    typeof window !== "undefined" &&
    window.matchMedia("(min-width: 1024px)").matches
      ? document.querySelector<HTMLElement>("[data-move-slot]")
      : null;

  // The content of the move window. On a phone it is a sheet at the bottom of the screen (the video
  // stays in view above it); on a desktop, in place of the panel or in the corner of the list.
  const moveContent =
    picked && target && pickedInfo && placement ? (
      <MovePanel
        text={pickedInfo.text}
        kind={pickedInfo.kind}
        canSplit={pickedInfo.canSplit}
        // a whole block: lit when anything of it was moved; a part (text / key word): that part only
        canReset={
          pickedInfo.kind === "block"
            ? isBlockMoved(styleMoves, picked.key)
            : placement.x !== 0 || placement.y !== 0 || placement.layer !== undefined
        }
        everyBlock={everyBlock}
        apart={isApart(styleMoves, picked.key)}
        // shown while the block is apart, even once nothing is moved for every block any more
        showApart={hasSharedMoves(styleMoves) || isApart(styleMoves, picked.key)}
        onShift={(dx, dy) => updateMoves(shiftElement(freshMoves(), target, dx, dy), 400, "burst")}
        onReset={() => {
          if (pickedInfo.kind === "block") {
            // the whole block goes back to where the captions were made
            updateMoves(resetBlock(freshMoves(), picked.key, target.everyBlock), 0);
            return;
          }
          // a part goes back to the base place: its own move, and the shared one if it is on
          let next = resetElement(freshMoves(), { ...target, everyBlock: false });
          if (target.everyBlock) next = resetElement(next, target);
          updateMoves(next, 0);
        }}
        onSplit={() => splitBlock(picked.key)}
        onMerge={() => mergeBlock(picked.key)}
        onDelete={() => {
          if (pickedInfo.kind === "block") deleteBlock(picked.key);
          else deletePart(picked.key, pickedInfo.kind);
        }}
        onPart={(part) => setPicked({ key: picked.key, element: part })}
        onEveryBlock={setEveryBlock}
        onApart={(apart) => updateMoves(setApart(freshMoves(), picked.key, apart), 0)}
        onDone={() => setPicked(null)}
      />
    ) : null;

  // The colour of the word tapped twice (it takes the place of the move window).
  const colorWordText =
    colorWord === null
      ? null
      : (pages.flatMap((page) => page.words).find((word) => word.start === colorWord)?.text ??
        null);
  const panelContent =
    colorWord !== null && colorWordText !== null ? (
      <WordColorPanel
        word={colorWordText}
        look={wordLookOf(styleMoves, colorWord)}
        hasBand={Boolean(
          current.rows?.band.box ??
          current.emphasis.box ??
          current.base.box ??
          current.closing?.box,
        )}
        scope={wordScope}
        onScope={setWordScope}
        onChange={(patch) => {
          const caption = pages.find((page) => page.words.some((one) => one.start === colorWord));
          const starts =
            wordScope === "caption" && caption
              ? caption.words.map((one) => one.start)
              : [colorWord];
          updateMoves(setWordLook(freshMoves() ?? {}, starts, patch), 0);
        }}
        onDone={() => setColorWord(null)}
      />
    ) : (
      moveContent
    );

  // no text yet: the video shows no caption, say why and where to start
  const needsText = words.length === 0 && transcriptionSlot !== null;

  // the page does not scroll on a desktop: both cards end at the bottom of the window.
  // --studio-offset: header (3.8rem) + back link + paddings.
  // The video card takes 6/13 of the width plus 30 px, for a wider timeline.
  return (
    <div
      ref={studio}
      data-moving={picked ? "true" : undefined}
      className="grid gap-5 [--studio-offset:5.6rem] max-lg:gap-0 max-lg:pb-(--sheet-h,5.5rem) lg:grid-cols-[minmax(0,1fr)_minmax(0,calc((100%_-_1.25rem)*6/13_+_30px))] lg:items-start"
    >
      <div className="order-2 lg:sticky lg:top-[4.75rem] lg:order-1 lg:h-[calc(100dvh-var(--studio-offset))]">
        <StudioDrawer
          root={studio}
          open={drawerOpen}
          onOpenChange={setDrawerOpen}
          className={PANEL_CARD}
          handleLabel={drawerOpen ? t("drawerClose") : t("drawerOpen")}
          bar={
            <StudioTabs
              tabs={[
                ...(transcriptionSlot
                  ? [{ id: "transcription" as const, label: t("tabTranscription") }]
                  : []),
                { id: "styles", label: t("tabStyles") },
                { id: "edit", label: t("tabEdit") },
              ]}
              value={tab}
              onChange={(next) => {
                setPicked(null);
                setTab(next);
                setDrawerOpen(true);
              }}
              label={t("tabsLabel")}
            />
          }
        >
          {/* A text touched on the video: its controls take the place of the panel (on a phone, a
              sheet at the bottom of the screen, so the video stays in view above it). */}
          {panelContent && !moveSlot ? (
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 lg:p-4">
              {panelContent}
            </div>
          ) : null}
          {panelContent && moveSlot
            ? createPortal(
                <div className="bg-surface border-border pointer-events-auto w-80 shrink-0 overflow-y-auto overscroll-contain rounded-xl border p-3 shadow-lg">
                  {panelContent}
                </div>,
                moveSlot,
              )
            : null}
          {/* Kept mounted while hidden: the text being corrected, its undo history and its
              automatic save survive a visit to the styles. */}
          {transcriptionSlot ? (
            <div
              hidden={tab !== "transcription"}
              className="min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain p-4 lg:overflow-hidden [&:not([hidden])]:flex"
            >
              {transcriptionSlot}
            </div>
          ) : null}
          {tab === "edit" && !panelOpen ? (
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4">
              <EditPanel
                plan={editPlan}
                onChange={changeEdit}
                words={sourceWords}
                durationMs={durationMs}
                saveState={editSave}
                onMagicWithoutText={
                  transcriptionSlot === null ? undefined : magicPending ? null : magicAfterText
                }
                videoSrc={stableSrc}
                broll={
                  <BrollPanel
                    projectId={projectId}
                    broll={broll}
                    urls={brollUrls}
                    onChange={changeBroll}
                  />
                }
              />
            </div>
          ) : null}
          {(tab === "transcription" && transcriptionSlot) || tab === "edit" || panelOpen ? null : (
            <>
              <StylePanel
                text={{
                  title: t("stylesTitle"),
                  reset: t("resetStyle"),
                  settings: t("settingsTitle"),
                  back: t("backToStyles"),
                  openSettings: t("openSettings"),
                  livePreview: t("livePreview"),
                  personalize: t("personalize"),
                }}
                selected={preset}
                labelOf={(id) => t(`styles.${id}`)}
                styleOf={(id) => styles[id] ?? CAPTION_PRESETS[id]}
                lightOf={(id) => colors.accent ?? CARD_LIGHTS[id]}
                replay={replay}
                current={current}
                settingsOpen={settingsOpen}
                onSettingsOpenChange={setSettingsOpen}
                onSelect={choose}
                onReset={reset}
                resetDisabled={isDefault}
                settings={
                  <SettingsPanel
                    colors={colors}
                    tweaks={tweaks}
                    customColors={customColors}
                    onColors={recolor}
                    onTweaks={retweak}
                    onAddCustomColor={addCustomColor}
                    onRemoveCustomColor={removeCustomColor}
                    onReplay={(mode) => setReplay((last) => ({ id: (last?.id ?? 0) + 1, mode }))}
                    onResetAll={resetSettings}
                    hasLight={hasLight(CAPTION_PRESETS[preset])}
                    hasEcho={hasEcho(CAPTION_PRESETS[preset])}
                    hasShadow={hasShadow(CAPTION_PRESETS[preset])}
                  />
                }
              />
            </>
          )}
        </StudioDrawer>
      </div>

      {/* right: the video in a card as tall as the left panel; it never moves while the panel scrolls */}
      <div
        ref={videoCard}
        data-moving={picked ? "true" : undefined}
        className="bg-surface border-border order-1 flex scroll-mt-28 flex-col items-center justify-center gap-2 rounded-2xl border p-3 [--player-room:13.1rem] max-lg:gap-0.5 max-lg:border-0 max-lg:bg-transparent max-lg:p-0 max-lg:[--player-room:calc(var(--sheet-h,5.5rem)+var(--video-top,16rem))] lg:sticky lg:top-[4.75rem] lg:order-2 lg:h-[calc(100dvh-var(--studio-offset))]"
      >
        {/* on a phone the name takes room above the video: it is shown on a computer only */}
        <div className="w-full shrink-0 max-lg:hidden">{titleSlot}</div>
        {picked && pickedInfo && colorWord === null ? (
          <div className="w-full lg:hidden">
            <MoveScopeBar
              kind={pickedInfo.kind}
              everyBlock={everyBlock}
              apart={isApart(styleMoves, picked.key)}
              onEveryBlock={setEveryBlock}
              onMore={() => setDrawerOpen(true)}
            />
          </div>
        ) : null}
        <CaptionPlayer
          src={stableSrc}
          style={current}
          pages={pages}
          moves={styleMoves}
          editor={editor}
          editPlan={editPlan}
          scene={scene}
          broll={brollShown}
        />
        {/* keeps its room while a text is moved: the video does not jump */}
        {words.length > 0 ? (
          <p
            aria-hidden={picked ? true : undefined}
            className={cn(
              "text-text-3 shrink-0 text-center text-xs max-lg:hidden",
              picked && "invisible",
            )}
          >
            {t("move.hint")}
          </p>
        ) : null}
        {needsText ? (
          <div className="text-text-2 flex shrink-0 flex-col items-center gap-2 text-center text-sm">
            <p>{t("noWords")}</p>
            {tab !== "transcription" ? (
              <Button variant="outline" size="sm" onClick={() => setTab("transcription")}>
                {t("goTranscription")}
              </Button>
            ) : null}
          </div>
        ) : null}
        {failed ? (
          <p role="alert" className="text-danger text-sm">
            {t("saveFailed")}
          </p>
        ) : null}
      </div>
    </div>
  );
}
