import { useLayoutEffect, useRef, useState } from "preact/hooks";
import type { NavProject, NavResponse } from "../core/messages";
import { SERVICE_NAMES } from "./board/labels";
import { pageQueryString } from "./board/api";

export type ProjectMove = { projectName: string; delta: -1 | 1 };
export type FocusRequest = ProjectMove | null;

export interface NavTreeProps {
  nav: NavResponse;
  currentProject: string | undefined;
  onMove: (move: ProjectMove) => void;
  onDeleteSavedSearch?: (project: string, id: number) => void;
  focusRequest?: FocusRequest;
}

function href(query: {
  project: string;
  service?: string;
  source?: string;
  pulls?: "only";
  savedSearch?: string;
}): string {
  return `/?${pageQueryString(query)}`;
}

function serviceTitle(service: NavProject["services"][number]): string | undefined {
  if (service.sources.length !== 1) return undefined;
  return service.sources[0]?.url;
}

export function NavTree({
  nav,
  currentProject,
  onMove,
  onDeleteSavedSearch,
  focusRequest = null,
}: NavTreeProps) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(
      nav.projects.map((project) => [project.name, project.name === currentProject]),
    ),
  );
  const buttonRefs = useRef(new Map<string, HTMLButtonElement>());

  useLayoutEffect(() => {
    if (focusRequest === null) return undefined;
    const focus = () => {
      const button = buttonRefs.current.get(
        `${focusRequest.projectName}:${String(focusRequest.delta)}`,
      );
      if (button?.disabled) {
        buttonRefs.current
          .get(`${focusRequest.projectName}:${String(-focusRequest.delta)}`)
          ?.focus();
      } else {
        button?.focus();
      }
    };
    const timer = setTimeout(focus, 0);
    return () => {
      clearTimeout(timer);
    };
  }, [focusRequest, nav.projects]);

  const toggle = (projectName: string) => {
    setExpanded((current) => ({ ...current, [projectName]: current[projectName] !== true }));
  };

  return (
    <ul id="project-tree" class="project-list">
      {nav.projects.map((project, index) => {
        const isExpanded = expanded[project.name] === true;
        return (
          <li key={project.name} class="project-tree-item">
            <div class="project-tree-heading">
              <button
                type="button"
                class="project-expand"
                aria-expanded={isExpanded}
                aria-controls={`project-tree-${String(index)}`}
                aria-label={`${project.name}を${isExpanded ? "閉じる" : "開く"}`}
                onClick={() => {
                  toggle(project.name);
                }}
              >
                {isExpanded ? "▼" : "▶"}
              </button>
              <a href={href({ project: project.name })}>{project.name}</a>
              <button
                type="button"
                aria-label={`${project.name}を上へ`}
                disabled={index === 0}
                data-project-move={project.name}
                data-direction="-1"
                ref={(button) => {
                  if (button === null) buttonRefs.current.delete(`${project.name}:-1`);
                  else buttonRefs.current.set(`${project.name}:-1`, button);
                }}
                onClick={() => {
                  onMove({ projectName: project.name, delta: -1 });
                }}
              >
                上へ
              </button>
              <button
                type="button"
                aria-label={`${project.name}を下へ`}
                disabled={index === nav.projects.length - 1}
                data-project-move={project.name}
                data-direction="1"
                ref={(button) => {
                  if (button === null) buttonRefs.current.delete(`${project.name}:1`);
                  else buttonRefs.current.set(`${project.name}:1`, button);
                }}
                onClick={() => {
                  onMove({ projectName: project.name, delta: 1 });
                }}
              >
                下へ
              </button>
            </div>
            {isExpanded && (
              <ul id={`project-tree-${String(index)}`}>
                <li>
                  <a href={href({ project: project.name })}>統合ガントチャート</a>
                </li>
                <li>
                  <a href={href({ project: project.name, pulls: "only" })}>PR/MR</a>
                </li>
                {project.services.map((service) => {
                  const title = serviceTitle(service);
                  return (
                    <li key={service.service}>
                      <a
                        href={href({ project: project.name, service: service.service })}
                        {...(title === undefined ? {} : { title })}
                      >
                        {SERVICE_NAMES[service.service]}
                      </a>
                      {service.sources.length === 1 && service.sources[0]?.failed && (
                        <span class="failed" role="img" aria-label="前回の取得が失敗しました">
                          ⚠
                        </span>
                      )}
                      {service.sources.length > 1 && (
                        <ul>
                          {service.sources.map((source) => (
                            <li key={source.key}>
                              <a
                                href={href({ project: project.name, source: source.key })}
                                title={source.url}
                              >
                                {source.label}
                              </a>
                              {source.failed && (
                                <span
                                  class="failed"
                                  role="img"
                                  aria-label="前回の取得が失敗しました"
                                >
                                  ⚠
                                </span>
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  );
                })}
                {(project.savedSearches?.length ?? 0) > 0 && (
                  <li class="saved-search-group">
                    <span>保存した検索</span>
                    <ul>
                      {(project.savedSearches ?? []).map((saved) => (
                        <li key={saved.id} class="saved-search-item">
                          <a href={href({ project: project.name, savedSearch: String(saved.id) })}>
                            {saved.name}
                          </a>
                          <button
                            type="button"
                            aria-label={`保存した検索「${saved.name}」を消す`}
                            onClick={() => {
                              onDeleteSavedSearch?.(project.name, saved.id);
                            }}
                          >
                            ×
                          </button>
                        </li>
                      ))}
                    </ul>
                  </li>
                )}
              </ul>
            )}
          </li>
        );
      })}
    </ul>
  );
}
