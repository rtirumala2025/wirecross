import type { Project, ProjectSummary } from "./types";

export const PROJECTS: ProjectSummary[] = [
  {
    slug: "serial-door-lock",
    title: "Serial door lock",
    afterUnit: "u3",
    minutes: 60,
    summary: "Build a lock that opens for a code. Break it four ways, and fix each one.",
    skills: ["Arduino C++", "Lockouts", "EEPROM", "Timing leaks", "Challenge and response"],
  },
  {
    slug: "greenhouse-heater",
    title: "Remote heater",
    afterUnit: "u6",
    minutes: 60,
    summary: "Build a greenhouse heater that takes orders by radio. Then make sure nobody else can cook the plants.",
    skills: ["Input limits", "Fail-safe design", "Signed commands", "Replay counters", "EEPROM"],
  },
  {
    slug: "harbor-light",
    title: "Self-updating light",
    afterUnit: "u8",
    minutes: 75,
    summary: "Build a harbor light that installs new signals over a wire. Then make sure only real, newer and complete updates get in.",
    skills: ["Bounds checks", "Signed updates", "Rollback protection", "Two slots", "Power-cut safety"],
  },
];

export const findProject = (slug: string) => PROJECTS.find((project) => project.slug === slug);

const MODULES: Record<string, () => Promise<{ project: Project }>> = {
  "serial-door-lock": () => import("./door-lock"),
  "greenhouse-heater": () => import("./heater"),
  "harbor-light": () => import("./harbor-light"),
};

export const loadProject = async (slug: string): Promise<Project> => (await MODULES[slug]()).project;
