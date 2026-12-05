"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Check, ImagePlus, MessageSquareReply, Minus, Plus, QrCode, Star } from "lucide-react";
import Demo from "./demo";
import PlanCards from "./plan-cards";
import ReviewQrPlans from "@/components/review-qr-plans";
import { ASK_NAME, SERVICE_LINE, bestValue, defaultService, offeredServices, sellsPosts, servicesOf, type PublicPlan, type Service } from "./plan-format";
import ServiceSwitch from "./service-switch";

export type { PublicPlan };


const DISPLAY = "font-display";
const INK = "text-[#102A43]";

const QR_STEPS = [
  { title: "Scan", body: "Your QR stands on the counter, table or reception. Any phone camera opens it. No app." },
  { title: "Tap the stars", body: "The customer rates you and picks a review that fits your business, or writes their own." },
  { title: "Post on Google", body: "The review is copied, Google opens, they paste and tap Post. Under a minute." },
];

const REPLY_STEPS = [
  { title: "Connect Google once", body: "You open a secure Google link and allow CreateVerse to manage replies for your business. No password is shared with us." },
  { title: "Approve your replies", body: "We set the reply for each star rating, or let AI write one for each review, in your language. Nothing goes out until you agree." },
  { title: "Every review answered", body: "Every morning we check your profile and reply to each new review from your business name, good or bad." },
];

const SERVICE_CARDS: { service: Service; icon: typeof QrCode; name: string; title: string; body: string; points: string[] }[] = [
  {
    service: "qr",
    icon: QrCode,
    name: "Review QR",
    title: "More Google reviews",
    body: "A QR on your counter. Happy customers scan, tap the stars and post a ready review on Google in under a minute.",
    points: ["Your own QR code and printed poster", "Review suggestions in your customers' languages", "Each review about the service they got", "Every rating can still be posted, as Google requires"],
  },
  {
    service: "replies",
    icon: MessageSquareReply,
    name: "Auto-replies",
    title: "Every review answered",
    body: "Each new Google review gets a polite reply from your business, posted for you every day. You approve the wording first.",
    points: ["Replies to 5-star praise and to complaints", "Same reply per star rating, or AI-written for each review", "In the review's language", "Stop any time by disconnecting Google"],
  },
  // Shown only once a plan with Google posts is on sale.
  {
    service: "posts",
    icon: ImagePlus,
    name: "Google posts",
    title: "A listing that looks alive",
    body: "Photos, offers and news on your Google listing. We plan the posts with you and put them up for you on the day.",
    points: ["A photo, a few lines of text, or both", "Planned ahead, posted for you on the day", "Written for your business, in your language", "Connect Google once. No password shared"],
  },
];

const POSTS_FAQS = [
  {
    q: "What are Google posts?",
    a: "Short updates that show on your Google listing: a photo, an offer or a piece of news. We plan them with you and post them for you on the day. You connect Google once, on Google's own page, the same way as for auto-replies.",
  },
  {
    q: "Can I take only one service?",
    a: "Yes. Pick what you need on the sign-up form: any one, or several together. You can add or drop a service later, and your plan changes with it.",
  },
];

const FAQS = [
  {
    q: "Does the customer post the review themselves?",
    a: "Yes. They choose the stars, pick or edit a suggested review, and post it from their own Google account. Nobody posts on their behalf.",
  },
  {
    q: "Which languages are the suggestions in?",
    a: "English, Hindi, Hinglish, Punjabi, Haryanvi, Marathi, Gujarati, Tamil, Telugu and more. You pick the languages for your business, customers choose theirs on the review page, and they can always edit the text.",
  },
  {
    q: "Which reviews get an auto-reply?",
    a: "Every new review posted after auto-replies are turned on, whatever the star rating. Older reviews are left as they are, and so is any review you have already answered yourself.",
  },
  {
    q: "Can I see the replies before they go out?",
    a: "Yes. Before we turn it on, you approve the reply for each star rating, or the instructions for AI replies. For a sensitive complaint, the AI falls back to your approved reply instead of writing something new.",
  },
  {
    q: "Do I give you my Google password?",
    a: "No. You sign in on Google's own page and allow CreateVerse to manage review replies for your business. You can remove that access from your Google account at any time, and the replies stop.",
  },
  {
    q: "Can I take only the QR, or only the replies?",
    a: "Yes. Pick QR code, Auto-replies or Both on the sign-up form. You can add or drop a service later, and your plan changes with it.",
  },
  {
    q: "How do I pay?",
    a: "No payment on this page. Our team calls you to confirm the plan, then you pay by UPI or bank transfer. Your service starts as soon as payment is received.",
  },
  {
    q: "I have more than one branch.",
    a: "Each branch gets its own QR code linked to its own Google listing. Tell us on the call and we'll set them all up.",
  },
];

export default function Landing({ plans, categories }: { plans: PublicPlan[]; categories: string[] }) {
  const data = useMemo(() => ({ plans, categories }), [plans, categories]);
  // null = closed; "plans" = the plans step; any other string = the form with that plan ("" = none)
  const [popup, setPopup] = useState<string | null>(null);
  const close = useCallback(() => {
    setPopup(null);
    setPopupService(undefined);
  }, []);

  // Arriving from the homepage's "See plans" (?plans): open the plans pop-up straight away.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (!url.searchParams.has("plans")) return;
    setPopup("plans");
    url.searchParams.delete("plans");
    window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
  }, []);

  // The pricing switch: one button per choice that has plans. Each shows its own plans.
  // Google posts appear on this page only once a plan that includes them is on sale.
  const posts = sellsPosts(plans);
  const cards = SERVICE_CARDS.filter((c) => posts || c.service !== "posts");
  const faqs = posts ? FAQS.flatMap((f) => (f.q.startsWith("Can I take only") ? POSTS_FAQS : [f])) : FAQS;
  const services = servicesOf(plans);
  const best = bestValue(services) ?? "both";
  const ask = (m: Service, short = false) => (!posts && m === "both" ? (short ? "both" : "both together") : ASK_NAME[m]);
  const [service, setService] = useState<Service>(defaultService(plans));
  const shown = plans.filter((p) => p.offering === service);
  const choose = (id: string) => setPopup(id);
  // Which service the pop-up opens on; set when a service card or "Ask about" link is pressed.
  const [popupService, setPopupService] = useState<Service | undefined>(undefined);
  const missing = plans.length ? offeredServices(plans).filter((s) => !services.includes(s)) : [];
  /** A service card's button: that service's plans, or the form for it when it has no plans yet. */
  const openService = (s: Service) => {
    setPopupService(s);
    if (services.includes(s)) {
      setService(s);
      setPopup("plans");
    } else setPopup("");
  };

  return (
    <div className={`${INK} bg-white`}>
      {/* Hero: the working demo is the point */}
      <section className="relative overflow-hidden bg-[#EAF2F8] pt-[84px] sm:pt-[96px]">
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.5] [background-image:radial-gradient(#102A43_0.6px,transparent_0.6px)] [background-size:18px_18px] [mask-image:linear-gradient(to_bottom,black,transparent_85%)]"
          aria-hidden="true"
        />
        <div className="container-site relative grid items-start gap-12 pb-16 pt-6 sm:pb-24 lg:pt-14 lg:grid-cols-[1.1fr_1fr] lg:gap-8">
          <div className="max-w-xl lg:pt-16">
            <div className="flex items-center gap-1" aria-hidden="true">
              {[0, 1, 2, 3, 4].map((i) => (
                <Star key={i} className="h-5 w-5 fill-[#F6B500] text-[#F6B500]" />
              ))}
            </div>
            <h1 className={`${DISPLAY} mt-5 text-[44px] font-extrabold leading-[0.98] tracking-[-0.035em] sm:text-[64px] lg:text-[76px]`}>
              Your happy customers, on Google.
            </h1>
            <p className="mt-6 max-w-[34rem] text-[17px] leading-relaxed text-[#102A43]/75 sm:text-lg">
              More reviews, and every one answered. A QR on your counter gets customers posting a review in under a minute,
              and auto-replies answer each new Google review from your business, every day.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <a
                href="#plans"
                onClick={(e) => {
                  e.preventDefault();
                  setPopup("plans");
                }}
                className="inline-flex items-center rounded-full bg-[#0284C7] px-7 py-3.5 text-sm font-bold text-white shadow-[0_10px_24px_-10px_rgba(2,132,199,0.7)] transition hover:bg-[#0369A1]"
              >
                See plans
              </a>
              <a
                href="#how"
                onClick={(e) => {
                  e.preventDefault();
                  document.getElementById("how")?.scrollIntoView({ behavior: "smooth" });
                }}
                className="inline-flex items-center rounded-full px-5 py-3.5 text-sm font-bold text-[#102A43] ring-1 ring-[#102A43]/15 transition hover:bg-white">
                How it works
              </a>
            </div>
            <ul className="mt-10 grid max-w-lg grid-cols-3 gap-4 border-t border-[#102A43]/10 pt-6 sm:gap-5">
              {[
                ["<1 min", "to post a review"],
                ["Daily", "replies to new reviews"],
                ["12+", "Indian languages"],
              ].map(([big, small]) => (
                <li key={big}>
                  <p className={`${DISPLAY} text-[22px] font-bold leading-tight sm:text-2xl`}>{big}</p>
                  <p className="mt-0.5 text-[13px] leading-snug text-[#102A43]/60 sm:text-sm">{small}</p>
                </li>
              ))}
            </ul>
          </div>
          <Demo />
        </div>
      </section>

      {/* The services, side by side */}
      <section id="services" className="scroll-mt-24 py-20 sm:py-28">
        <div className="container-site">
          <h2 className={`${DISPLAY} max-w-2xl text-4xl font-bold tracking-[-0.03em] sm:text-5xl`}>{posts ? "Three services. Take one, or any mix." : "Two services. Take one, or both."}</h2>
          <p className="mt-4 max-w-2xl text-[#102A43]/70">
            The QR brings in new reviews. Auto-replies make sure every new review hears back from you.{posts && " Google posts keep your listing fresh between reviews."}
          </p>
          <div className={`mt-10 grid gap-5 md:grid-cols-2 ${posts ? "lg:grid-cols-3" : ""}`}>
            {cards.map((c) => (
              <div key={c.service} className="flex flex-col rounded-[26px] bg-white p-7 shadow-[0_1px_2px_rgba(16,42,67,0.05),0_18px_40px_-28px_rgba(16,42,67,0.35)] ring-1 ring-[#102A43]/[0.08] sm:p-9">
                <div className="flex items-center gap-3">
                  <span className="flex size-11 items-center justify-center rounded-full bg-sky-50 text-[#0284C7] ring-1 ring-[#0284C7]/10">
                    <c.icon className="size-5" />
                  </span>
                  <span className="text-[12px] font-bold uppercase tracking-[0.14em] text-[#102A43]/55">{c.name}</span>
                </div>
                <h3 className={`${DISPLAY} mt-5 text-[28px] font-bold leading-tight tracking-[-0.02em]`}>{c.title}</h3>
                <p className="mt-2 leading-relaxed text-[#102A43]/70">{c.body}</p>
                <ul className="mt-6 space-y-3 text-[15px]">
                  {c.points.map((pt) => (
                    <li key={pt} className="flex items-start gap-3">
                      <span className="mt-0.5 flex size-[18px] shrink-0 items-center justify-center rounded-full bg-sky-50 text-[#0284C7]">
                        <Check className="size-3" strokeWidth={3} />
                      </span>
                      <span className="text-[#102A43]/80">{pt}</span>
                    </li>
                  ))}
                </ul>
                <div className="mt-auto flex flex-wrap items-center gap-3 pt-8">
                  <button onClick={() => openService(c.service)} className="rounded-full bg-[#102A43] px-6 py-3 text-sm font-bold text-white transition hover:bg-[#0B1B2E]">
                    {services.includes(c.service) ? `See ${c.name} plans` : `Ask about ${c.name}`}
                  </button>
                  {c.service !== "posts" && <a
                    href={c.service === "qr" ? "#how" : "#review-replies"}
                    onClick={(e) => {
                      e.preventDefault();
                      document.getElementById(c.service === "qr" ? "how" : "review-replies")?.scrollIntoView({ behavior: "smooth" });
                    }}
                    className="rounded-full px-4 py-3 text-sm font-bold text-[#102A43] ring-1 ring-[#102A43]/15 transition hover:bg-[#EAF2F8]"
                  >
                    How it works
                  </a>}
                </div>
              </div>
            ))}
          </div>
          <div className="mt-5 flex flex-col items-start gap-4 rounded-[26px] bg-gradient-to-br from-[#132F4C] to-[#0B1B2E] p-7 text-white shadow-[0_30px_60px_-28px_rgba(11,27,46,0.75)] sm:flex-row sm:items-center sm:justify-between sm:p-9">
            <div>
              <p className="text-[12px] font-bold uppercase tracking-[0.14em] text-sky-200/80">{best === "all" ? "All three together" : "Both together"} · Best value</p>
              <p className={`${DISPLAY} mt-2 text-2xl font-bold tracking-[-0.02em] sm:text-[28px]`}>
                {best === "all" ? "More reviews, every one answered, and a listing that stays fresh." : "More reviews from the QR, and every one of them answered."}
              </p>
            </div>
            <button onClick={() => openService(best)} className="shrink-0 rounded-full bg-white px-6 py-3 text-sm font-bold text-[#0B1B2E] transition hover:bg-sky-50">
              {best === "all" ? "See plans for all three" : services.includes("both") ? "See plans for both" : "Ask about both"}
            </button>
          </div>
        </div>
      </section>

      {/* How it works: a real sequence, so it is numbered */}
      <section id="how" className="scroll-mt-24 border-t border-[#102A43]/10 py-20 sm:py-28">
        <div className="container-site">
          <h2 className={`${DISPLAY} max-w-2xl text-4xl font-bold tracking-[-0.03em] sm:text-5xl`}>Three taps from your counter to your Google listing.</h2>
          <p className="mt-4 text-[12px] font-bold uppercase tracking-[0.14em] text-[#102A43]/55">Review QR</p>
          <Steps steps={QR_STEPS} />
        </div>
      </section>

      {/* Pricing */}
      {/* Auto-replies: how it works, and what Google access means (Google's app review reads this section) */}
      <section id="review-replies" className="scroll-mt-24 border-t border-[#102A43]/10 bg-[#F6F9FC] py-20 sm:py-28">
        <div className="container-site">
          <div className="grid items-center gap-12 lg:grid-cols-[1.1fr_1fr] lg:gap-16">
            <div>
              <p className="text-[12px] font-bold uppercase tracking-[0.14em] text-[#102A43]/55">Auto-replies</p>
              <h2 className={`${DISPLAY} mt-3 max-w-xl text-4xl font-bold tracking-[-0.03em] sm:text-5xl`}>Every Google review answered. Without you typing.</h2>
              <p className="mt-5 max-w-xl leading-relaxed text-[#102A43]/70">
                People read your replies before they call. A thank-you on praise and a calm answer to a complaint show an active, caring business.
                Auto-replies do this for every new review, every day.
              </p>
            </div>
            <ReplyArt />
          </div>
          <Steps steps={REPLY_STEPS} />
          <p className="mt-16 max-w-3xl text-sm leading-relaxed text-slate-600">
            How Google access works: you connect your Google Business Profile so CreateVerse can check new reviews for your selected location. With
            your approval, CreateVerse posts public replies using a reply for each star rating, or drafts personalised replies with AI. You can disconnect Google whenever you want to stop the service.
          </p>
          <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm font-semibold">
            <Link className="underline underline-offset-4" href="/services/google-review-qr/privacy">Privacy policy</Link>
            <Link className="underline underline-offset-4" href="/services/google-review-qr/terms">Service terms</Link>
          </div>
        </div>
      </section>

      <section id="plans" className="bg-[#EAF2F8] py-16 sm:py-20">
        <div className="container-site">
          <div className="max-w-2xl">
            <h2 className={`${DISPLAY} text-4xl font-bold tracking-[-0.03em] sm:text-5xl`}>Simple plans. Pay after we call you.</h2>
            <p className="mt-4 text-[#102A43]/70">Pick what you need and send the form. We confirm on a call, you pay by UPI or bank transfer, and your service starts.</p>
          </div>
          {services.length > 1 && (
            <div className="mt-8">
              <ServiceSwitch services={services} value={service} onChange={setService} />
            </div>
          )}
          {plans.length > 0 && <p className="mt-4 max-w-2xl text-[15px] text-[#102A43]/75">{SERVICE_LINE[service]}</p>}

          {plans.length === 0 ? (
            <div className="mt-10 rounded-3xl bg-white p-8 ring-1 ring-[#102A43]/10">
              <p className={`${DISPLAY} text-2xl font-bold`}>Pricing on a quick call</p>
              <p className="mt-2 text-[#102A43]/70">Send the form below and we&apos;ll share plans for your business.</p>
              <button onClick={() => choose("")} className="mt-5 rounded-full bg-[#0284C7] px-6 py-3 text-sm font-bold text-white hover:bg-[#0369A1]">
                Go to the form
              </button>
            </div>
          ) : (
            <div id="plan-cards" className="mt-8">
              <PlanCards key={service} plans={shown} onChoose={choose} />
              {missing.length > 0 && (
                <p className="mt-6 text-[15px] text-[#102A43]/70">
                  Want {missing.map((m) => ask(m)).join(" or ")}?{" "}
                  {missing.map((m, i) => (
                    <span key={m}>
                      {i > 0 && " · "}
                      <button onClick={() => openService(m)} className="font-bold text-[#0369A1] underline underline-offset-4">
                        Ask about {ask(m, true)}
                      </button>
                    </span>
                  ))}{" "}
                  and we&apos;ll share pricing on the call.
                </p>
              )}
            </div>
          )}
        </div>
      </section>

      {/* FAQ */}
      <section className="border-t border-[#102A43]/10 py-20 sm:py-24">
        <div className="container-site grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
          <h2 className={`${DISPLAY} text-4xl font-bold tracking-[-0.03em] sm:text-5xl`}>Questions owners ask.</h2>
          <div className="divide-y divide-[#102A43]/10 border-y border-[#102A43]/10">
            {faqs.map((f) => (
              <details key={f.q} className="group py-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-lg font-semibold [&::-webkit-details-marker]:hidden">
                  {f.q}
                  <Plus className="h-5 w-5 shrink-0 group-open:hidden" />
                  <Minus className="hidden h-5 w-5 shrink-0 group-open:block" />
                </summary>
                <p className="mt-3 max-w-2xl leading-relaxed text-[#102A43]/70">{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {popup !== null && <ReviewQrPlans onClose={close} initial={data} startPlanId={popup === "plans" ? undefined : popup} startService={popupService ?? service} />}
    </div>
  );
}

/** Numbered steps with the big faint numbers. */
function Steps({ steps }: { steps: { title: string; body: string }[] }) {
  return (
    <ol className="mt-24 grid gap-20 sm:mt-20 sm:grid-cols-3 sm:gap-8">
      {steps.map((s, i) => (
        <li key={s.title} className="relative border-t-2 border-[#102A43] pt-6">
          <span className={`${DISPLAY} absolute -top-[2px] right-0 -translate-y-full pb-1 text-6xl font-extrabold leading-none text-[#102A43]/[0.08]`} aria-hidden="true">
            {i + 1}
          </span>
          <h3 className={`${DISPLAY} text-2xl font-bold`}>{s.title}</h3>
          <p className="mt-2 max-w-xs leading-relaxed text-[#102A43]/70">{s.body}</p>
        </li>
      ))}
    </ol>
  );
}

/** A Google review with the owner's reply under it, drawn in HTML (example business, not a real review). */
function ReplyArt() {
  return (
    <div className="relative mx-auto w-full max-w-md" aria-hidden="true">
      <div className="rounded-[26px] bg-white p-5 shadow-[0_1px_2px_rgba(16,42,67,0.05),0_24px_50px_-28px_rgba(16,42,67,0.45)] ring-1 ring-[#102A43]/[0.08] sm:p-6">
        <div className="flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-full bg-[#7C3AED] text-sm font-bold text-white">R</span>
          <div>
            <p className="text-[15px] font-semibold">Rohit Verma</p>
            <p className="flex items-center gap-1.5 text-xs text-[#102A43]/50">
              <span className="flex gap-0.5">
                {[0, 1, 2, 3, 4].map((i) => <Star key={i} className="size-3 fill-[#F6B500] text-[#F6B500]" />)}
              </span>
              a day ago
            </p>
          </div>
        </div>
        <p className="mt-3 text-[15px] leading-relaxed text-[#102A43]/85">
          Fresh kaju katli and very polite staff. They packed a gift box for us in five minutes. Will come again.
        </p>
        <div className="mt-4 rounded-2xl bg-[#F3F7FB] p-4">
          <p className="text-xs font-semibold text-[#102A43]">
            Response from the owner <span className="font-normal text-[#102A43]/50">· a day ago</span>
          </p>
          <p className="mt-1.5 text-[14px] leading-relaxed text-[#102A43]/80">
            Thank you so much, Rohit! We&apos;re glad you liked the kaju katli and the gift box. See you again soon. Team Sharma Sweets
          </p>
        </div>
      </div>
      <div className="absolute -bottom-5 right-4 flex items-center gap-2 rounded-full bg-[#102A43] px-4 py-2 text-xs font-semibold text-white shadow-[0_12px_28px_-12px_rgba(16,42,67,0.8)] sm:right-6">
        <MessageSquareReply className="size-3.5 text-sky-300" /> Replied automatically
      </div>
    </div>
  );
}
