import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { getCreditBalance } from "@/features/credits/queries";
import { ExportSection } from "@/features/export/export-section";
import { ExportPreviewProvider } from "@/features/export/export-preview";
import { getLatestRenderJob } from "@/features/export/queries";
import { CaptionFontPreload } from "@/features/captions/font-preload";
import { CaptionStudio } from "@/features/captions/caption-studio";
import { CaptionWordsProvider } from "@/features/captions/caption-words";
import { resolveCaptionStyle } from "@/features/captions/project-style";
import { resolveEditPlan } from "@/features/edit/plan";
import { ToolbarPortal } from "@/features/projects/editor-toolbar";
import { PlayerProvider } from "@/features/projects/player";
import { PreviewStatusPanel } from "@/features/projects/preview-status";
import { ProjectTitle } from "@/features/projects/project-title";
import { isPreviewStale } from "@/features/projects/preview-stale";
import {
  getProject,
  getVideoUrls,
  parseProjects,
  PROJECT_LIST_COLUMNS,
} from "@/features/projects/service";
import { getCustomColors } from "@/features/preferences/queries";
import { getLatestTranscriptionJob, getTranscript } from "@/features/transcription/queries";
import { TranscriptionSection } from "@/features/transcription/transcription-section";
import { resolveBroll } from "@/features/broll/plan";
import { ClipsPanel } from "@/features/clips/clips-panel";
import { resolveClipping } from "@/features/clips/plan";
import { signBrollUrls } from "@/features/broll/urls";
import { resolveSceneLuma } from "@/features/captions/readable";
import { faceTrackStateSchema } from "@/features/reframe/state";
import { getLatestTranslationJob, getTranslationTracks } from "@/features/translation/queries";
import { TranslationBar } from "@/features/translation/translation-bar";
import { createSupabaseServerClient } from "@/lib/supabase/server";

async function ProjectContent({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>;
  searchParams: Promise<{ lang?: string | string[] }>;
}) {
  // Per-user page: rendered on every request, never prerendered (libraries below read the clock).
  await connection();
  const { locale, id } = await params;
  const { lang } = await searchParams;
  setRequestLocale(locale);
  const t = await getTranslations("projects");
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) redirect(`/${locale}/login?next=/${locale}/projects`);

  // everything is asked at once: row-level security hides what is not the user's own
  const [project, transcript, job, balance, customColors, renderJob, translations, translationJob] =
    await Promise.all([
      getProject(supabase, id),
      getTranscript(supabase, id),
      getLatestTranscriptionJob(supabase, id),
      getCreditBalance(supabase),
      getCustomColors(supabase),
      getLatestRenderJob(supabase, id),
      getTranslationTracks(supabase, id),
      getLatestTranslationJob(supabase, id),
    ]);
  if (!project) notFound();
  if (project.kind === "forge") redirect(`/${locale}/forge/${id}`);
  // a clipping request: its progress, then its clips (each an ordinary project)
  const clipping = project.kind === "clips" ? resolveClipping(project.clipping) : null;
  if (clipping) {
    const [{ data: clipJob }, { data: clipRows }] = await Promise.all([
      supabase
        .from("jobs")
        .select("status, progress, error_code")
        .eq("project_id", project.id)
        .eq("type", "clip")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase.from("projects").select(PROJECT_LIST_COLUMNS).eq("clip_of", project.id),
    ]);
    const previews = await getVideoUrls(supabase, parseProjects(clipRows ?? []));
    return (
      <div className="flex flex-col gap-6 py-2">
        <ClipsPanel
          clipping={clipping}
          job={
            clipJob
              ? {
                  status: String(clipJob.status),
                  progress: Number(clipJob.progress),
                  error_code: clipJob.error_code ? String(clipJob.error_code) : null,
                }
              : null
          }
          previews={previews}
        />
      </div>
    );
  }
  const urls = await getVideoUrls(supabase, [project]);
  const videoUrl = urls[project.id];
  // the user's b-roll and links to its files (storage RLS: their own folder)
  const broll = resolveBroll(project.broll);
  const brollUrls = await signBrollUrls(supabase, String(data.claims.sub), project.id, broll.media);

  const title = <ProjectTitle projectId={project.id} title={project.title} />;
  // ?lang=xx shows (and exports) a translated track instead of the original one.
  const translation = translations.find((track) => track.language === lang) ?? null;
  const words = translation?.words ?? transcript?.words ?? [];
  const translationBar = transcript ? (
    <TranslationBar
      projectId={project.id}
      sourceLanguage={transcript.language}
      languages={translations.map((track) => track.language)}
      current={translation?.language ?? null}
      durationSeconds={project.duration_s}
      balance={balance}
      initialJob={translationJob}
    />
  ) : null;
  // a translation is corrected in the same editor; its own key gives it its own undo history
  const transcriptionSection = project.source_video_key ? (
    <TranscriptionSection
      key={translation?.id ?? "original"}
      trackLanguage={translation?.language ?? null}
      projectId={project.id}
      title={project.title}
      durationSeconds={project.duration_s}
      balance={balance}
      initialJob={job}
      transcript={translation ?? transcript}
    />
  ) : null;
  const transcription = (
    <div className="flex flex-col gap-6">
      {translationBar}
      {transcriptionSection}
    </div>
  );

  return (
    <PlayerProvider>
      {/* the format picked in the export panel, shown live on the video */}
      <ExportPreviewProvider>
        <CaptionFontPreload selected={resolveCaptionStyle(project.caption_style).presetId} />
        {/* Remounts when the transcript arrives, so the captions start from its words. */}
        <CaptionWordsProvider
          key={translation?.id ?? transcript?.id ?? "none"}
          initialWords={words}
          initialPresetId={resolveCaptionStyle(project.caption_style).presetId}
        >
          {/* Export is drawn in the header, on the first line of the page. */}
          {videoUrl ? (
            <ToolbarPortal slot="export">
              <ExportSection
                projectId={project.id}
                source={
                  project.width && project.height
                    ? { width: project.width, height: project.height }
                    : null
                }
                durationSeconds={project.duration_s}
                // no subscription is sold yet (docs/DECISIONS.md D21)
                plan="free"
                credits={balance}
                hasText={words.length > 0}
                initialJob={renderJob}
                initialFaceTrack={faceTrackStateSchema.parse(project)}
                language={translation?.language ?? null}
              />
            </ToolbarPortal>
          ) : null}

          {videoUrl ? (
            <CaptionStudio
              projectId={project.id}
              src={videoUrl}
              initialPreset={resolveCaptionStyle(project.caption_style).presetId}
              initialColors={resolveCaptionStyle(project.caption_style).colors}
              initialTweaks={resolveCaptionStyle(project.caption_style).tweaks}
              initialMoves={resolveCaptionStyle(project.caption_style).moves}
              initialCustomColors={customColors}
              titleSlot={title}
              transcriptionSlot={transcription}
              initialEditPlan={resolveEditPlan(project.edit_plan)}
              durationMs={
                project.duration_s
                  ? Math.round(project.duration_s * 1000)
                  : (transcript?.words.at(-1)?.end ?? 0)
              }
              sourceWords={transcript?.words ?? []}
              scene={resolveSceneLuma(project.scene_luma)}
              initialBroll={broll}
              initialBrollUrls={brollUrls}
            />
          ) : (
            <div className="flex flex-col gap-6">
              {title}
              {project.source_video_key && project.preview_status !== "ready" ? (
                <PreviewStatusPanel
                  projectId={project.id}
                  status={isPreviewStale(project) ? "failed" : project.preview_status}
                />
              ) : (
                <p className="text-muted-foreground">{t("noVideo")}</p>
              )}
              {transcription}
            </div>
          )}
        </CaptionWordsProvider>
      </ExportPreviewProvider>
    </PlayerProvider>
  );
}

// The dynamic id must be read inside <Suspense>, otherwise the page cannot be prerendered.
export default function ProjectPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>;
  searchParams: Promise<{ lang?: string | string[] }>;
}) {
  return (
    <main className="mx-auto flex w-full max-w-[70rem] flex-1 flex-col gap-6 px-3 pt-2 pb-4 sm:px-6 sm:pt-3 lg:gap-3">
      <Suspense fallback={<Skeleton className="h-96 w-full" />}>
        <ProjectContent params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
