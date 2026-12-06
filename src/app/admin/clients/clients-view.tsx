"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight, ImagePlus, ListChecks, MessageSquareReply, Plus, QrCode, Search, Share2, Store } from "lucide-react";
import { PRIMARY } from "@/lib/reviews/look";
import { isPaidUp, type Plan, type ReviewBusiness, type Subscription } from "@/lib/reviews/types";
import { REPLY_STATUS_TONE as REPLY_TONE, type ReplyStatus } from "@/lib/reviews/replies-types";
import { Empty, PageHead, Panel, Pill, TABLE, TD, TH, TR, Tile, fmtDate, type Tone } from "../ui";
import BusinessDialog, { formFrom } from "./business-dialog";
import { clientPath } from "./parts";

type Word = { label: string; tone: Tone };
export type ClientRow = {
  b: ReviewBusiness;
  /** How many things this client needs from the team: the same list as its Overview and the Today page. */
  todo: number;
  /** null when the client has not taken that service. */
  qr: (Word & { live: boolean; rated: number; sent: number }) | null;
  replies: ReplyStatus | null;
  posts: (Word & { on: boolean }) | null;
  social: (Word & { on: boolean }) | null;
  due: Word & { sub: Subscription };
  plan: string;
};

const FILTERS = ["all", "qr", "replies", "posts", "social", "todo"] as const;
type Filter = (typeof FILTERS)[number];
const FILTER_NAME: Record<Filter, string> = { all: "All", qr: "Review QR", replies: "Auto-replies", posts: "Google posts", social: "Instagram and Facebook", todo: "Needs you" };
const SHOWS: Record<Filter, (r: ClientRow) => boolean> = {
  all: () => true,
  qr: (r) => Boolean(r.qr),
  replies: (r) => Boolean(r.replies),
  posts: (r) => Boolean(r.posts),
  social: (r) => Boolean(r.social),
  todo: (r) => r.todo > 0,
};

const NOT_TAKEN = <span className="text-slate-400">Not taken</span>;

export default function ClientsView({ rows, plans, aiProviders, storage }: { rows: ClientRow[]; plans: Plan[]; aiProviders: string[]; storage: string }) {
  const [adding, setAdding] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const router = useRouter();

  const count = (f: Filter) => rows.filter(SHOWS[f]).length;
  const needle = query.trim().toLowerCase();
  const shown = rows.filter(SHOWS[filter]).filter((r) => !needle || [r.b.name, r.b.city, r.b.phone].some((v) => (v ?? "").toLowerCase().includes(needle)));
  const of = (n: number) => (n ? `Of ${n} who took it` : "No client has it yet");

  return (
    <>
      <PageHead
        title="Clients"
        sub="One row per client, one column per service. Open a client to work on everything they have."
        actions={
          <button onClick={() => setAdding(true)} className={PRIMARY}>
            <Plus size={16} /> Add client
          </button>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        <Tile label="Clients" value={rows.length} sub={`${rows.filter((r) => isPaidUp(r.b)).length} paid up`} icon={Store} />
        <Tile label="Review QR" value={`${rows.filter((r) => r.qr?.live).length} live`} sub={of(count("qr"))} icon={QrCode} tone="good" />
        <Tile label="Auto-replies" value={`${rows.filter((r) => r.replies === "On").length} on`} sub={of(count("replies"))} icon={MessageSquareReply} tone="good" />
        <Tile label="Google posts" value={`${rows.filter((r) => r.posts?.on).length} on`} sub={of(count("posts"))} icon={ImagePlus} tone="good" />
        <Tile label="Instagram and Facebook" value={`${rows.filter((r) => r.social?.on).length} on`} sub={of(count("social"))} icon={Share2} tone="good" />
        <Tile label="Need you" value={count("todo")} sub="With something to fix" icon={ListChecks} tone={count("todo") ? "warn" : "plain"} />
      </div>

      <Panel title="All clients" count={rows.length} className="mt-4">
        {rows.length === 0 ? (
          <Empty
            icon={QrCode}
            title="No clients yet"
            sub="Add a client, or turn a new sign-up into one."
            action={
              <button onClick={() => setAdding(true)} className={PRIMARY}>
                <Plus size={16} /> Add client
              </button>
            }
          />
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2 px-5 py-3">
              {FILTERS.map((f) => (
                <button
                  key={f}
                  type="button"
                  aria-pressed={filter === f}
                  onClick={() => setFilter(f)}
                  className={`h-9 whitespace-nowrap rounded-full px-3.5 text-[13px] font-semibold transition-colors ${
                    filter === f ? "bg-[#102A43] text-white" : "bg-white text-slate-700 ring-1 ring-inset ring-[#102A43]/15 hover:bg-slate-50"
                  }`}
                >
                  {FILTER_NAME[f]} <span className={filter === f ? "text-white/70" : "text-slate-400"}>{count(f)}</span>
                </button>
              ))}
              <span className="flex-1" />
              <label className="flex h-9 min-w-0 max-w-xs flex-[1_1_220px] items-center gap-2 rounded-xl bg-white px-3 text-slate-400 ring-1 ring-inset ring-[#102A43]/15 focus-within:ring-2 focus-within:ring-accent">
                <Search size={15} aria-hidden="true" />
                <span className="sr-only">Search clients</span>
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search name, city or phone"
                  className="min-w-0 flex-1 border-0 bg-transparent text-[13px] text-slate-900 outline-none placeholder:text-slate-400"
                />
              </label>
            </div>
            {shown.length === 0 ? (
              <div className="border-t border-[#102A43]/[0.06] px-5 py-10 text-center text-sm text-slate-500">
                No client matches.{" "}
                <button type="button" onClick={() => { setFilter("all"); setQuery(""); }} className="font-semibold text-accent-dim hover:underline">
                  Show all clients
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto border-t border-[#102A43]/[0.06]">
                <table className={TABLE}>
                  <thead>
                    <tr>
                      <th className={TH}>Client</th>
                      <th className={TH}>Review QR</th>
                      <th className={TH}>Auto-replies</th>
                      <th className={TH}>Google posts</th>
                      <th className={TH}>Instagram and Facebook</th>
                      <th className={TH}>Next payment due</th>
                      <th className={TH}><span className="sr-only">Open</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map(({ b, todo, qr, replies, posts, social, due, plan }) => (
                      <tr key={b.id} className={`${TR} cursor-pointer`} onClick={() => router.push(clientPath(b.id))}>
                        <td className={TD}>
                          <Link href={clientPath(b.id)} prefetch={false} onClick={(e) => e.stopPropagation()} className="font-semibold text-slate-900 hover:text-accent-dim hover:underline">{b.name}</Link>
                          <div className="whitespace-nowrap text-xs text-slate-500">
                            {[b.category, b.city].filter(Boolean).join(", ")}
                          </div>
                          {todo > 0 && <div className="mt-0.5 whitespace-nowrap text-xs font-semibold text-amber-700">{todo} to do</div>}
                        </td>
                        <td className={`${TD} whitespace-nowrap`}>
                          {qr ? (
                            <>
                              <Pill tone={qr.tone}>{qr.label}</Pill>
                              <div className="mt-1 text-xs text-slate-500">{qr.rated} rated · {qr.sent} sent</div>
                            </>
                          ) : NOT_TAKEN}
                        </td>
                        <td className={`${TD} whitespace-nowrap`}>{replies ? <Pill tone={REPLY_TONE[replies]}>{replies}</Pill> : NOT_TAKEN}</td>
                        <td className={`${TD} whitespace-nowrap`}>{posts ? <Pill tone={posts.tone}>{posts.label}</Pill> : NOT_TAKEN}</td>
                        <td className={`${TD} whitespace-nowrap`}>{social ? <Pill tone={social.tone}>{social.label}</Pill> : NOT_TAKEN}</td>
                        <td className={`${TD} whitespace-nowrap`}>
                          <div className="flex items-center gap-2">
                            <span className="text-slate-900">{b.paidUntil ? fmtDate(b.paidUntil) : "No payment yet"}</span>
                            {(due.tone !== "plain" || due.sub === "Paused") && <Pill tone={due.tone}>{due.label}</Pill>}
                          </div>
                          <div className="mt-0.5 text-xs text-slate-500">{plan || "No plan"}</div>
                        </td>
                        <td className={`${TD} text-right`}>
                          <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-accent-dim">
                            Open <ChevronRight size={14} />
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </Panel>

      <p className="mt-4 text-xs text-slate-400">
        Review writer: {aiProviders.length ? `${aiProviders.join(", then ")}, then built-in templates` : "built-in templates (no AI key set)"}. Storage: {storage}.
      </p>

      {adding && (
        <BusinessDialog
          title="Add a client"
          initial={formFrom({})}
          plans={plans}
          url="/api/admin/businesses"
          method="POST"
          submitLabel="Create client"
          onClose={() => setAdding(false)}
        />
      )}
    </>
  );
}
