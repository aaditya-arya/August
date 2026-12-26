"use client";
import { useState, useEffect, useCallback } from "react";
import type { World } from "@/lib/universe-store";
import { Orbit, ArrowUpRight, Undo2, Search, RefreshCw } from "lucide-react";
type Item = World["items"][number];
const pill =
  "inline-flex items-center gap-2 rounded-full border border-border px-3.5 py-2 text-sm hover:bg-accent/10 disabled:opacity-50";
const date = (s: string) =>
  new Date(s).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
function Original({ id }: { id: string }) {
  const [text, set] = useState("");
  return (
    <details
      onToggle={async (e) => {
        if (e.currentTarget.open && !text)
          try {
            const res = await fetch("/api/notes?id=" + encodeURIComponent(id));
            set((await res.json()).note.content);
          } catch {
            set("Entry unavailable.");
          }
      }}
    >
      <summary className="text-sm text-accent cursor-pointer">
        Original journal entry
      </summary>
      <p className="whitespace-pre-wrap mt-2 text-[15px] leading-relaxed">{text || "Loading…"}</p>
    </details>
  );
}
export default function Universe() {
  const [world, set] = useState<World & { sample?: boolean }>(),
    [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [search, find] = useState(""),
    [area, choose] = useState(""),
    [opened, open] = useState(""),
    [research, show] = useState<Record<string, string[][]>>({});
  const send = useCallback(async (action = "", target = "", value = "") => {
    wait(true);
    fail("");
    try {
      const res = await fetch(
        "/api/universe",
        action
          ? {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action, target, value }),
            }
          : { cache: "no-store" },
      );
      const data = await res.json();
      if (!res.ok) throw Error(data.error);
      if (action === "research")
        show((prev) => ({ ...prev, [target]: data.evidence }));
      else {
        set(data);
        if (action) window.dispatchEvent(new Event("universe-updated"));
      }
    } catch (e) {
      fail(e instanceof Error ? e.message : "Please try again.");
    } finally {
      wait(false);
    }
  }, []);
  useEffect(() => {
    const timer = setTimeout(() => void send(), 0);
    return () => clearTimeout(timer);
  }, [send]);
  useEffect(() => {
    if (!busy && world?.jobs.some((j) => j.state !== "failed")) {
      const t = setTimeout(() => send(), 15000);
      return () => clearTimeout(t);
    }
  }, [world, busy, send]);
  function ask(action: string, id: string, label: string, initial = "") {
    const answer = window.prompt(label, initial)?.trim();
    if (answer) void send(action, id, answer);
  }
  const areas = [...new Set(world?.groups.map((g) => g.path[0]))];
  const byId = new Map(world?.items.map((i) => [i.id, i]));
  function subject(i: Item, style: string, sharedQuotes: Set<string>) {
    const last = i.history.at(-1)!;
    const quoteKey = last.quote.trim().toLowerCase();
    const isSharedSentence = sharedQuotes.has(quoteKey);
    const subtitle = isSharedSentence
      ? [
          last.owner !== "self" ? last.owner : "",
          i.history.length > 1 ? `${i.history.length} notes` : "",
        ]
          .filter(Boolean)
          .join(" · ")
      : [
          last.owner !== "self" ? last.owner : "",
          style === "timeline" ? date(last.at) : "",
          style === "notes" || last.intent === i.status ? last.quote : last.intent,
        ]
          .filter(Boolean)
          .join(" · ");
    return (
      <details key={i.id} className="border-t border-border/70 py-3">
        <summary className="cursor-pointer list-none">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-base font-medium text-foreground">{i.name}</span>
            <span className="text-xs text-accent shrink-0">
              {i.status || (last.intent && last.intent !== last.quote ? last.intent : "")}
            </span>
          </div>
          {subtitle && (
            <p className="text-sm leading-relaxed text-muted mt-1 line-clamp-2">
              {subtitle}
            </p>
          )}
        </summary>
        <ol className="ml-4 mt-4 pl-4 border-l border-accent/40 space-y-4">
          {i.history.map((h) => (
            <li key={h.id}>
              <p className="text-xs text-muted">
                {date(h.at)} · {h.owner} · {h.intent}
              </p>
              <blockquote className="my-2 whitespace-pre-wrap text-[15px] leading-relaxed">
                {h.quote}
              </blockquote>
              {!world?.sample && <Original id={h.note} />}
            </li>
          ))}
        </ol>
        {!world?.sample && (
          <div className="flex gap-2 flex-wrap mt-4">
            {["status", "identify", "move", "split"].map((a) => (
              <button
                key={a}
                className={pill}
                onClick={() =>
                  ask(
                    a,
                    i.id,
                    a === "move" || a === "split"
                      ? "Destination path, separated by /"
                      : a === "identify"
                        ? "Correct subject name"
                        : "Current status",
                  )
                }
              >
                {a === "split" ? "Split into new collection" : a}
              </button>
            ))}
            <button className={pill} onClick={() => send("hide", i.id, "yes")}>
              Dismiss
            </button>
          </div>
        )}
      </details>
    );
  }
  return (
    <main className="max-w-[1440px] mx-auto px-6 py-8 md:px-10 md:py-10 pb-32 break-words">
      <div className="flex gap-2 items-center text-accent uppercase tracking-[.2em] text-xs font-medium">
        <Orbit size={18} />
        August{" "}
        <div className="ml-auto flex gap-2">
          {world?.undo && (
            <button
              className={pill}
              disabled={busy}
              onClick={() => send("undo", world.undo)}
            >
              <Undo2 size={15} />
              Undo
            </button>
          )}
          <button
            aria-label="Refresh"
            className={pill}
            disabled={busy}
            onClick={() => send()}
          >
            <RefreshCw size={15} />
          </button>
        </div>
      </div>
      <h1 className="font-serif text-4xl md:text-5xl mt-4 tracking-tight">
        Your <em className="text-accent">universe.</em>
      </h1>
      <p className="text-base text-muted mt-2">
        People, projects and interests from your writing.
      </p>
      {error && (
        <p role="alert" className="mt-5">
          {error}
        </p>
      )}
      {busy && <p role="status">Updating…</p>}
      {world && (
        <fieldset disabled={busy} className="min-w-0">
          {world.sample && (
            <p className="mt-5 rounded-2xl bg-accent/10 px-4 py-3 text-sm">
              Read-only sample. Personal collections are waiting for server
              setup. Open a subject to explore its history.
            </p>
          )}
          {!!world.jobs.length && (
            <div className="mt-5 text-sm">
              {world.jobs.length} waiting to organize.{" "}
              {world.jobs.some((j) => j.state === "failed") && (
                <button className={pill} onClick={() => send("retry")}>
                  Retry failed entries
                </button>
              )}
            </div>
          )}
          {world.pending.length > 0 && (
            <details className="mt-7 rounded-3xl bg-accent/10 px-6 py-5">
              <summary className="cursor-pointer text-accent">
                {world.pending.length} waiting for your perspective
              </summary>
              {world.pending.map((p) => (
                <section className="py-4" key={p.id}>
                  <h2 className="font-serif text-xl">
                    What did you mean by {p.name}?
                  </h2>
                  <p className="text-sm my-3">“{p.quote}”</p>
                  <div className="flex flex-wrap gap-2">
                    {p.options.map((o) => (
                      <button
                        key={o}
                        className={pill}
                        onClick={() => send("answer", p.id, o)}
                      >
                        {o.split("|").slice(0, 2).join(" · ")}
                      </button>
                    ))}
                    <button
                      className={pill}
                      onClick={() =>
                        ask(
                          "answer",
                          p.id,
                          "Name | kind | Area/Collection",
                          [p.name, p.kind, p.paths[0].join("/")].join("|"),
                        )
                      }
                    >
                      Something else
                    </button>
                    <button
                      className={pill}
                      onClick={() => send("answer", p.id, "later")}
                    >
                      Decide later
                    </button>
                    <button
                      className={pill}
                      onClick={() => send("answer", p.id, "ignore")}
                    >
                      Ignore
                    </button>
                    {world.lookup && p.publicTitle && (
                      <button
                        className={pill}
                        onClick={() => send("research", p.id, p.publicTitle)}
                      >
                        Search Wikipedia for “{p.publicTitle}”
                      </button>
                    )}
                  </div>
                  {research[p.id]?.map(([name, description]) => (
                    <p className="text-sm mt-2" key={name}>
                      <a
                        href={
                          "https://en.wikipedia.org/wiki/" +
                          encodeURIComponent(name)
                        }
                        target="_blank"
                        rel="noreferrer"
                      >
                        {name} ↗
                      </a>{" "}
                      {description}
                    </p>
                  ))}
                </section>
              ))}
            </details>
          )}
          <label className="flex items-center gap-3 px-5 py-3.5 my-6 border border-border rounded-2xl bg-surface">
            <Search size={19} className="text-muted" />
            <input
              className="w-full text-base outline-none bg-transparent"
              placeholder="Search your universe"
              value={search}
              onChange={(e) => find(e.target.value)}
            />
          </label>
          <div className="flex flex-wrap gap-2 mb-8">
            {["", ...areas].map((a) => (
              <button
                key={a}
                className={
                  pill + (area === a ? " bg-accent/15 text-accent" : "")
                }
                aria-pressed={area === a}
                onClick={() => choose(a)}
              >
                {a || "All areas"}
              </button>
            ))}
          </div>
          <h2 className="font-serif text-2xl md:text-3xl mb-5">
            {area || "Recently updated"}
          </h2>
          {!world.groups.length && (
            <p className="text-base text-muted">Collections appear here as August organizes your journal.</p>
          )}
          <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-6 items-start">
            {world.groups
              .filter((g) => !area || g.path[0] === area)
              .map((g) => {
                const list = g.items
                  .map((id) => byId.get(id)!)
                  .filter((i) =>
                    [
                      ...g.path,
                      i.name,
                      i.status,
                      ...i.history.map((h) => h.quote),
                    ]
                      .join(" ")
                      .toLowerCase()
                      .includes(search.toLowerCase()),
                  );
                if (!list.length) return null;
                const full = opened === g.id;
                const quoteCounts = new Map<string, number>();
                for (const item of list) {
                  const q = (item.history.at(-1)?.quote || "").trim().toLowerCase();
                  if (q) quoteCounts.set(q, (quoteCounts.get(q) || 0) + 1);
                }
                const sharedQuotes = new Set(
                  [...quoteCounts.entries()].filter(([, n]) => n >= 2).map(([q]) => q),
                );
                return (
                  <section
                    key={g.id}
                    className="august-card rounded-3xl p-6"
                  >
                    <p className="text-xs uppercase tracking-wider text-muted">
                      {g.path.slice(0, -1).join(" / ") || "Collection"} · {date(g.at)}
                    </p>
                    <button
                      aria-expanded={full}
                      className="flex w-full items-center justify-between gap-2 mt-2 mb-4 text-left font-serif text-2xl cursor-pointer"
                      onClick={() => open(full ? "" : g.id)}
                    >
                      {g.path.at(-1)}
                      <ArrowUpRight size={20} />
                    </button>
                    {list
                      .slice(0, full ? undefined : 6)
                      .map((i) => subject(i, g.style, sharedQuotes))}
                    {list.length > 6 && (
                      <button
                        className="mt-2 text-sm font-medium text-accent cursor-pointer"
                        onClick={() => open(full ? "" : g.id)}
                      >
                        {full ? "Show less" : "Show all · " + list.length}
                      </button>
                    )}
                    {full && !world.sample && (
                      <div className="flex gap-2 mt-4 flex-wrap">
                        <button
                          className={pill}
                          onClick={() =>
                            ask(
                              "rename",
                              g.id,
                              "Collection name",
                              g.path.at(-1),
                            )
                          }
                        >
                          Rename
                        </button>
                        <button
                          className={pill}
                          onClick={() =>
                            ask("relocate", g.id, "New path", g.path.join("/"))
                          }
                        >
                          Move
                        </button>
                        <select
                          aria-label="Merge collection"
                          className={pill}
                          value=""
                          onChange={(e) => send("merge", g.id, e.target.value)}
                        >
                          <option value="">Merge into…</option>
                          {world.groups
                            .filter((other) => g.id !== other.id)
                            .map((other) => (
                              <option key={other.id}>
                                {other.path.join("/")}
                              </option>
                            ))}
                        </select>
                      </div>
                    )}
                  </section>
                );
              })}
          </div>
          {!!world.links.length && (
            <h2 className="mt-8 font-serif text-2xl">Connections</h2>
          )}
          {world.links.map((l) => (
            <div key={l.id} className="flex items-center gap-2 flex-wrap my-3">
              {l.from} ↔ {l.to}
              {!l.confirmed && (
                <button
                  className={pill}
                  onClick={() => send("link", l.id, "confirm")}
                >
                  Confirm
                </button>
              )}
              <button
                className={pill}
                onClick={() => send("link", l.id, "reject")}
              >
                Dismiss
              </button>
            </div>
          ))}
          {!world.sample && (
            <footer className="mt-10 flex flex-wrap items-center gap-4 text-sm text-muted">
              <button className={pill} onClick={() => send("history", "", "all")}>
                Organize all previous entries with AI
              </button>
              <label>
                <input
                  type="checkbox"
                  checked={world.lookup}
                  onChange={(e) =>
                    send("lookup", "", e.target.checked ? "on" : "off")
                  }
                />{" "}
                Allow public title searches on Wikipedia
              </label>
            </footer>
          )}
        </fieldset>
      )}
    </main>
  );
}
