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
];

export const findProject = (slug: string) => PROJECTS.find((project) => project.slug === slug);

const MODULES: Record<string, () => Promise<{ project: Project }>> = {
  "serial-door-lock": () => import("./door-lock"),
};

export const loadProject = async (slug: string): Promise<Project> => (await MODULES[slug]()).project;
