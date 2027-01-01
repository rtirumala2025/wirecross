"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { useEffect, useState } from "react";
import { BoardControls } from "@/components/board/BoardControls";
import { SerialMonitor } from "@/components/board/SerialMonitor";
import { useBoard } from "@/components/board/useBoard";
import { CodeEditor } from "@/components/CodeEditor";
import { ConfirmPopover } from "@/components/ConfirmPopover";
import { ThemeToggle } from "@/components/ThemeToggle";
import { projectStepId } from "@/lib/path/steps";
import { loadProject } from "@/lib/projects/catalog";
import type { Project, ProjectSummary } from "@/lib/projects/types";
import { finishLesson, recordActivity, updateProject, useProgress } from "@/lib/storage/progress-store";
import { Problem } from "./Results";
import { StageGuide } from "./StageGuide";
import { useJob } from "./useJob";

const VIEWS = ["Guide", "Code", "Board"] as const;
const START_OVER = "project-start-over";

function Workspace({ project }: { project: Project }) {
  const { progress } = useProgress();
  const saved = progress.path.projects[project.slug];
  const code = saved?.code ?? project.starter;
  const reached = saved?.stage ?? 0;
  const [picked, setPicked] = useState<number | null>(null);
  const at = Math.min(picked ?? reached, project.stages.length - 1);
  const [view, setView] = useState<(typeof VIEWS)[number]>("Guide");
  const { runner, state } = useBoard();
  const { busy, outcome, start, clear } = useJob();
  /** The source the board last ran, so an old error is not pinned to edited code. */
  const [ran, setRan] = useState("");

  const fault = ran === code ? state.fault : null;
  const tested = outcome?.kind === "problem" && outcome.source === code ? outcome.problem : null;

  async function check() {
    const result = await start({ kind: "check", slug: project.slug, stage: at, source: code });
    if (result?.kind !== "check" || !result.checks.every(({ passed }) => passed)) return;
    setPicked(at);
    updateProject(project.slug, { stage: Math.max(reached, at + 1) });
    if (at === project.stages.length - 1) finishLesson(projectStepId(project.slug), 100);
    else recordActivity();
  }

  const pane = (name: (typeof VIEWS)[number]) => (view === name ? "flex" : "hidden lg:flex");

  return (
    <>
      <div role="group" aria-label="View" className="grid grid-cols-3 border-b border-line bg-panel lg:hidden">
        {VIEWS.map((name) => (
          <button
            key={name}
            type="button"
            aria-pressed={view === name}
            onClick={() => setView(name)}
            className={`h-11 border-b-2 text-[13px] font-medium ${view === name ? "border-copper" : "border-transparent text-muted"}`}
          >
            {name}
          </button>
        ))}
      </div>
      <main className="flex min-h-0 flex-1 lg:grid lg:grid-cols-[minmax(20rem,24rem)_minmax(0,1fr)_minmax(18rem,22rem)]">
        <section aria-label="Guide" className={`${pane("Guide")} min-w-0 flex-1 flex-col overflow-y-auto border-line lg:border-r`}>
          <StageGuide
            key={at}
            project={project}
            at={at}
            reached={reached}
            busy={busy}
            outcome={outcome}
            onAttack={() => start({ kind: "attack", slug: project.slug, stage: at, source: code })}
            onCheck={check}
            onPick={(stage) => {
              clear();
              setPicked(stage);
            }}
          />
        </section>
        <section aria-label="Code" className={`${pane("Code")} min-w-0 flex-1 flex-col`}>
          <div className="flex h-11 shrink-0 items-center justify-between border-b border-line bg-panel px-3">
            <span className="font-mono text-[13px] text-muted">{project.file}</span>
            <button type="button" popoverTarget={START_OVER} className="h-8 rounded-md px-2 text-[13px] text-muted hover:text-fg">
              Start over
            </button>
          </div>
          <CodeEditor file={project.file} code={code} onChange={(next) => updateProject(project.slug, { code: next })} errorLine={(fault ?? tested)?.line} />
        </section>
        <section aria-label="Board" className={`${pane("Board")} min-w-0 flex-1 flex-col border-line lg:border-l`}>
          <div className="flex flex-col gap-3 border-b border-line bg-panel p-3">
            <BoardControls
              state={state}
              onRun={() => {
                setRan(code);
                runner.run(code);
              }}
              onStop={() => runner.stop()}
              onPower={() => runner.powerCycle()}
              onErase={() => runner.eraseMemory()}
            />
            {project.parts.map(({ pin, label, on, off }) => {
              const high = state.pins[pin] > 0;
              return (
                <p key={pin} className="flex items-center gap-2 text-[13px]">
                  <span aria-hidden className={`size-4 rounded-full border-2 ${high ? "border-gold bg-gold" : "border-line-hover"}`} />
                  <span className="font-medium">{label}</span>
                  <span className="text-muted">{high ? on : off}</span>
                  <span className="ml-auto font-mono text-xs text-muted">pin {pin}</span>
                </p>
              );
            })}
            {fault && <Problem {...fault} />}
          </div>
          <SerialMonitor state={state} onSend={(line) => runner.send(line)} tryLines={project.tryLines} />
        </section>
      </main>
      <ConfirmPopover
        id={START_OVER}
        title="Start over?"
        message="Your code and finished stages for this project are erased."
        onConfirm={() => {
          runner.stop();
          runner.eraseMemory();
          clear();
          setPicked(null);
          updateProject(project.slug, { code: null, stage: 0 });
        }}
        className="top-1/3 left-1/2 -translate-x-1/2"
      />
    </>
  );
}

export function ProjectWorkspace({ summary }: { summary: ProjectSummary }) {
  const { hydrated } = useProgress();
  const [project, setProject] = useState<Project | null>(null);
  useEffect(() => {
    let current = true;
    loadProject(summary.slug).then((loaded) => current && setProject(loaded));
    return () => {
      current = false;
    };
  }, [summary.slug]);

  return (
    <div className="flex h-dvh flex-col">
      <header className="flex h-14 shrink-0 items-center gap-3 border-b border-line bg-panel px-4">
        <Link href="/path" aria-label="Back to your path" className="grid size-9 place-items-center rounded-md text-muted hover:text-fg">
          <ArrowLeft className="size-5" aria-hidden />
        </Link>
        <h1 className="min-w-0 flex-1 truncate text-[15px] font-semibold">{summary.title}</h1>
        <ThemeToggle />
      </header>
      {hydrated && project ? <Workspace project={project} /> : <p className="py-16 text-center text-[13px] text-muted">Loading the project…</p>}
    </div>
  );
}
