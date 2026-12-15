import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import * as api from "../api/endpoints";
import type { Member } from "../api/types";
import { EmptyState, ErrorState, LoadingState, Spinner } from "../components/States";
import { useAuth } from "../state/auth-context";

const ROLE_HELP: Record<string, string> = {
  owner: "Manage members and sources, investigate alerts",
  analyst: "Read the workspace data and investigate alerts",
  viewer: "Read-only access, no comments or status changes",
};

export function WorkspacePage() {
  const {
    user,
    workspaces,
    activeWorkspaceId,
    selectWorkspace,
    createWorkspace,
  } = useAuth();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [membersError, setMembersError] = useState<string | null>(null);

  useEffect(() => {
    if (!activeWorkspaceId) {
      setMembers([]);
      return;
    }
    let cancelled = false;
    setMembersError(null);
    void api
      .listMembers(activeWorkspaceId)
      .then((list) => {
        if (!cancelled) setMembers(list);
      })
      .catch((caught: unknown) => {
        if (!cancelled) {
          setMembersError(caught instanceof Error ? caught.message : "Could not load the members.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [activeWorkspaceId]);

  const activeWorkspace = workspaces.find((workspace) => workspace.id === activeWorkspaceId);

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Workspaces</h1>
        <p className="text-sm text-slate-400">
          A workspace keeps its own sources, events, alerts and members. You can belong to
          several and switch between them.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {workspaces.map((workspace) => {
          const active = workspace.id === activeWorkspaceId;
          return (
            <article
              key={workspace.id}
              aria-current={active ? "true" : undefined}
              className={`panel flex flex-col gap-3 p-4 ${
                active ? "border-sky-600" : ""
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <h2 className="text-base font-semibold text-slate-100">{workspace.name}</h2>
                <span className={`badge ${active ? "badge-info" : "badge-neutral"}`}>
                  {active ? "Active" : "Inactive"}
                </span>
              </div>
              <p className="min-h-10 text-sm text-slate-400">
                {workspace.description ?? "No description yet."}
              </p>
              <dl className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-slate-400">
                <div className="flex gap-1">
                  <dt className="font-semibold">Your role</dt>
                  <dd className="text-slate-200">{workspace.role}</dd>
                </div>
                <div className="flex gap-1">
                  <dt className="font-semibold">Members</dt>
                  <dd className="text-slate-200">{workspace.member_count}</dd>
                </div>
              </dl>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="btn"
                  disabled={active}
                  onClick={() => selectWorkspace(workspace.id)}
                >
                  {active ? "Currently active" : "Switch to this workspace"}
                </button>
                <Link className="btn" to="/team">
                  Manage members
                </Link>
              </div>
            </article>
          );
        })}
      </div>

      <div className="panel space-y-4 p-4">
        <h2 className="text-base font-semibold">Create a workspace</h2>
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (name.trim() === "") return;
            setBusy(true);
            setFormError(null);
            void createWorkspace(name.trim(), description.trim() || undefined)
              .then(() => {
                setName("");
                setDescription("");
              })
              .catch((caught: unknown) =>
                setFormError(
                  caught instanceof Error ? caught.message : "Could not create the workspace.",
                ),
              )
              .finally(() => setBusy(false));
          }}
        >
          <div className="min-w-56 flex-1">
            <label className="label" htmlFor="new-workspace-name">
              Name
            </label>
            <input
              id="new-workspace-name"
              className="input"
              value={name}
              maxLength={120}
              onChange={(event) => setName(event.target.value)}
              placeholder="Acme Security"
            />
          </div>
          <div className="min-w-56 flex-[2]">
            <label className="label" htmlFor="new-workspace-description">
              Description (optional)
            </label>
            <input
              id="new-workspace-description"
              className="input"
              value={description}
              maxLength={500}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="What this workspace monitors"
            />
          </div>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={busy || name.trim() === ""}
          >
            {busy ? <Spinner /> : null} Create workspace
          </button>
        </form>
        {formError ? (
          <p role="alert" className="text-sm text-rose-300">
            {formError}
          </p>
        ) : null}
      </div>

      <div className="panel space-y-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold">
            Members of {activeWorkspace?.name ?? "the active workspace"}
          </h2>
          <Link className="btn" to="/team">
            Add or manage members
          </Link>
        </div>
        {!activeWorkspaceId ? (
          <EmptyState
            title="No workspace yet"
            description="Create a workspace above to see its members."
          />
        ) : membersError ? (
          <ErrorState message={membersError} />
        ) : members.length === 0 ? (
          <LoadingState label="Loading members…" />
        ) : (
          <ul className="divide-y divide-slate-800 text-sm">
            {members.map((member) => (
              <li key={member.user_id} className="flex flex-wrap items-center gap-2 py-2">
                <span className="font-medium text-slate-200">{member.display_name}</span>
                <span className="text-slate-500">{member.email}</span>
                {member.user_id === user?.id ? (
                  <span className="badge badge-info">you</span>
                ) : null}
                <span className="badge badge-neutral">{member.role}</span>
                <span className="text-xs text-slate-500">{ROLE_HELP[member.role] ?? ""}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
