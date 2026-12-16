import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import {
  ShieldCheck,
  Zap,
  Target,
  Users,
  Radio,
  BarChart3,
  Flame,
  ArrowRight,
  ArrowUpRight,
  MessageSquare,
  Lock,
  Clock,
  CheckCircle2,
  ChevronRight,
  TrendingUp,
} from "lucide-react";
import Reveal, { Stagger, StaggerItem } from "@/components/reveal";
import { politicianClients, type PoliticianClient } from "@/lib/politicians";
import { services } from "@/lib/services";
import { InstagramIcon, FacebookIcon, XIcon } from "@/components/social-icons";
import PoliticalHeroButtons from "./political-hero-buttons";
import { PageArt, PageArtInline } from "@/components/page-art";
import { PulseRail } from "@/components/illustrations";
import PoliticalFaq from "./political-faq";
import { serviceSeoKeywords, getPoliticalManagementJsonLd } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Political Campaign Agency in Punjab & Haryana",
  description:
    "Political campaign agency for Punjab and Haryana: digital war rooms, Punjabi and Hindi content, booth-level targeting and rapid response for MLAs, MPs and candidates.",
  keywords: serviceSeoKeywords["political-management"],
  alternates: {
    canonical: "https://www.createverse.in/services/political-management",
  },
  openGraph: {
    title: "Political Campaign Agency in Punjab & Haryana — CreateVerse",
    description:
      "Constituency intelligence, viral speech engines, and 24/7 rapid response operations engineered for decisive political mandates.",
    url: "https://www.createverse.in/services/political-management",
    siteName: "CreateVerse",
    type: "website",
    locale: "en_IN",
    images: [
      {
        url: "/logo.png",
        width: 1200,
        height: 630,
        alt: "Political Campaign Management — CreateVerse",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Political Campaign Management & Digital War Room — CreateVerse",
    description:
      "Constituency intelligence, viral speech engines, and 24/7 rapid response war rooms engineered for decisive political mandates.",
    images: ["/logo.png"],
  },
  robots: {
    index: true,
    follow: true,
  },
};

const stats = [
  { value: "14.2M+", label: "Verified Targeted Reach", desc: "Constituency-wide hyper-targeted digital reach" },
  { value: "65+", label: "Constituencies Managed", desc: "Parliamentary, Assembly & Municipal campaigns" },
  { value: "< 12 Mins", label: "Rapid Counter-Response", desc: "Real-time fact-checking and opposition deflection" },
  { value: "24/7", label: "Active Campaign Operations", desc: "Continuous monitoring, production and dispatch" },
];

const capabilities = [
  {
    icon: Target,
    title: "Booth-Level Voter Micro-Targeting",
    desc: "Segmenting voters by demographic, age cohort, occupation, and micro-constituency issues. Bespoke visual messaging delivered with pin-point precision across Meta, Google, and localized digital networks.",
    tag: "Data Intelligence",
  },
  {
    icon: Zap,
    title: "24/7 Rapid Response & Counter-Narrative",
    desc: "When opposition narratives or misinformation surface, our dedicated counter-propaganda desk detects, analyzes, and neutralizes them within 12 minutes with verified fact-checks and compelling video rebuttals.",
    tag: "Crisis Defense",
  },
  {
    icon: Flame,
    title: "Viral Short-Form Content & Speech Engine",
    desc: "High-retention Reels, Shorts, and speech excerpts edited to project unwavering leadership authority, empathy, and regional pride. Designed specifically to dominate organic algorithm feeds.",
    tag: "Narrative Dominance",
  },
  {
    icon: Radio,
    title: "Grassroots WhatsApp Broadcast Infrastructure",
    desc: "Structured multi-tier WhatsApp networks (Constituency -> Mandal -> Sector -> Booth) reaching up to 150,000+ local citizens directly on their phones with daily updates, rally schedules, and party commitments.",
    tag: "Direct Reach",
  },
  {
    icon: Users,
    title: "Local Influencer & Creator Army Mobilization",
    desc: "Vetting, onboarding, and orchestrating 40+ local community creators, cultural figures, and youth voices to deliver authentic, non-promotional third-party validation that resonates with swing voters.",
    tag: "Grassroots Trust",
  },
  {
    icon: BarChart3,
    title: "Real-Time Sentiment Intelligence & Polling",
    desc: "Continuous social listening and weekly digital pulse surveys across voter blocks. Delivers actionable weekly candidate briefings, speech talking points, and hyper-local grievance heatmaps.",
    tag: "Predictive Analytics",
  },
];

// Facts only: seat counts are the states' fixed totals; leaders and roles come from src/lib/politicians.ts
const stateCampaigns = [
  {
    state: "Punjab",
    body:
      "Punjab has 117 Vidhan Sabha seats and 13 Lok Sabha seats across Majha, Doaba and Malwa, and each region votes on different issues. For the 2027 Punjab Vidhan Sabha election and the panchayat and municipal polls around it, we build constituency plans in Punjabi, Hindi and English and run them day to day.",
    points: [
      "Punjabi (Gurmukhi) reels, posters, speeches and WhatsApp updates, not translated Hindi",
      "Region-wise plans for Majha, Doaba and Malwa seats",
      "Village and ward-level WhatsApp networks and volunteer groups",
      "Meta and Google election ad verification and MCMC approvals",
    ],
    leaders: [
      { name: "Kewal Singh Dhillon", href: "/clients/kewal-singh-dhillon", role: "BJP President, Punjab · Former MLA Barnala" },
      { name: "Gurkirat Singh Kotli", href: "/clients/gurkirat-singh-kotli", role: "Former Cabinet Minister, Punjab · Former MLA Khanna" },
    ],
  },
  {
    state: "Haryana",
    body:
      "Haryana has 90 Vidhan Sabha seats and 10 Lok Sabha seats. Our office is in Karnal, so for Haryana campaigns the team is on the ground in the constituency, not only on calls, from Kaithal and Assandh to Karnal and Kurukshetra.",
    points: [
      "Hindi and Haryanvi content made for each constituency",
      "Booth-level voter segments and supporter lists",
      "Rapid response desk for local news, WhatsApp forwards and opposition handles",
      "Rally, padyatra and jan sabha coverage edited the same day",
    ],
    leaders: [
      { name: "Randeep Singh Surjewala", href: "/clients/randeep-singh-surjewala", role: "MP (Rajya Sabha) · General Secretary, INC" },
      { name: "Aditya Surjewala", href: "/clients/aditya-surjewala", role: "MLA, Kaithal" },
      { name: "Shamsher Singh Gogi", href: "/clients/shamsher-singh-gogi", role: "Ex-MLA, Assandh" },
      { name: "Bhupinder Lather", href: "/clients/bhupinder-lather", role: "Political Leader, Karnal" },
    ],
  },
];

const playbook = [
  {
    phase: "Phase 01",
    timeline: "180 - 90 Days Out",
    title: "Ground Intelligence & Narrative Blueprint",
    points: [
      "Constituency digital census and voter perception mapping",
      "Core candidate narrative, vision document and slogan engineering",
      "Setting up secure communication channels and air-gapped data architecture",
    ],
  },
  {
    phase: "Phase 02",
    timeline: "90 - 30 Days Out",
    title: "Audience Scaling & Community Network Building",
    points: [
      "Aggressive organic follower acquisition and engagement scaling across platforms",
      "Deploying the multi-tiered WhatsApp community broadcasting apparatus",
      "Activation of local youth creators and grassroots influencer network",
    ],
  },
  {
    phase: "Phase 03",
    timeline: "30 - 7 Days Out",
    title: "Narrative Saturation & Counter-Propaganda Blitz",
    points: [
      "24/7 war room full deployment with 12-minute counter-narrative SLA",
      "Live broadcast of rallies, roadshows, and townhalls with multi-camera feeds",
      "High-frequency micro-targeted ad campaigns targeting undecided swing voters",
    ],
  },
  {
    phase: "Phase 04",
    timeline: "Final 48 Hours & Polling Day",
    title: "Get Out The Vote (GOTV) & Booth Turnout",
    points: [
      "Precision WhatsApp reminders with polling station details per sector",
      "Silent period compliance with hyper-focused grassroots mobilization",
      "Live monitoring of voter turnout and booth-level surge notifications",
    ],
  },
];

const socialLinkCls =
  "flex h-8 w-8 items-center justify-center rounded-full text-stone-500 ring-1 ring-black/[0.06] transition-all hover:scale-110 hover:bg-stone-100";

function ClientPortrait({ p }: { p: PoliticianClient }) {
  return (
    <div className="relative shrink-0">
      <div className="relative h-24 w-24 min-[390px]:h-28 min-[390px]:w-28 sm:h-24 sm:w-24 lg:h-28 lg:w-28 rounded-full bg-white p-1 shadow-soft ring-1 ring-black/[0.05] transition-all duration-300 group-hover:scale-105 group-hover:ring-accent/40">
        <div className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-full bg-stone-50">
          <Image
            src={p.image}
            alt={p.name}
            width={136}
            height={136}
            sizes="(max-width: 640px) 112px, 136px"
            quality={85}
            className="h-full w-full scale-[1.08] object-cover"
          />
        </div>
      </div>
      {p.party && (
        <span
          className={`absolute -bottom-1.5 left-1/2 -translate-x-1/2 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white shadow-xs ${
            p.party === "BJP" ? "bg-amber-500" : "bg-sky-600"
          }`}
        >
          {p.party}
        </span>
      )}
    </div>
  );
}

// One politician: a centred portrait on phones, a portrait-left row from tablet up
function ClientCell({ p }: { p: PoliticianClient }) {
  const hasSocials = Boolean(p.socials?.instagram || p.socials?.facebook || p.socials?.twitter);

  return (
    <div className="group flex h-full flex-col items-center text-center sm:flex-row sm:items-center sm:gap-5 sm:border-t sm:border-ink/10 sm:py-7 sm:text-left">
      {p.href ? (
        <Link href={p.href} prefetch={true} tabIndex={-1} aria-hidden="true">
          <ClientPortrait p={p} />
        </Link>
      ) : (
        <ClientPortrait p={p} />
      )}

      <div className="mt-4 flex min-w-0 grow flex-col items-center sm:mt-0 sm:items-start">
        <h3 className="text-balance font-display text-[13px] sm:text-base font-bold text-ink leading-snug tracking-tight">
          {p.href ? (
            <Link href={p.href} prefetch={true} className="transition-colors hover:text-accent">
              {p.name}
            </Link>
          ) : (
            p.name
          )}
        </h3>

        {p.role && (
          <p className="mt-1 text-[11px] sm:text-xs font-medium text-stone-600 leading-snug">{p.role}</p>
        )}

        {/* Pinned to the bottom so links and icons line up across a row of portraits */}
        <div className="mt-auto flex flex-col items-center pt-2 sm:items-start">
          {p.href && (
            <Link href={p.href} prefetch={true} className="inline-flex items-center gap-1 text-[11px] font-bold text-accent hover:underline">
              View Full Profile &rarr;
            </Link>
          )}

          {hasSocials && (
            <div className="mt-2.5 flex items-center gap-1.5">
              {p.socials.instagram && (
                <a
                  href={p.socials.instagram}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`${socialLinkCls} hover:text-[#E4405F]`}
                  aria-label={`${p.name} Instagram`}
                >
                  <InstagramIcon className="h-4 w-4" />
                </a>
              )}
              {p.socials.facebook && (
                <a
                  href={p.socials.facebook}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`${socialLinkCls} hover:text-[#1877F2]`}
                  aria-label={`${p.name} Facebook`}
                >
                  <FacebookIcon className="h-4 w-4" />
                </a>
              )}
              {p.socials.twitter && (
                <a
                  href={p.socials.twitter}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`${socialLinkCls} hover:text-black`}
                  aria-label={`${p.name} X (Twitter)`}
                >
                  <XIcon className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function PoliticalManagementPage() {
  const politicalJsonLd = getPoliticalManagementJsonLd();
  const related = services.filter((s) => s.slug !== "political-management" && s.priority).slice(0, 3);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(politicalJsonLd) }}
      />
      {/* 1. Grand Hero Section */}
      <section className="relative overflow-hidden bg-paper pt-[68px] sm:pt-[76px]">
        <div className="dot-texture absolute inset-0 opacity-80 pointer-events-none" />
        <div className="hidden sm:block absolute -left-28 top-16 h-[450px] w-[450px] rounded-full bg-[radial-gradient(circle,rgba(255,237,213,0.7)_0%,rgba(255,237,213,0.2)_40%,transparent_70%)] pointer-events-none" />
        <div className="hidden sm:block absolute -right-28 top-12 h-[450px] w-[450px] rounded-full bg-[radial-gradient(circle,rgba(224,242,254,0.6)_0%,rgba(224,242,254,0.2)_40%,transparent_70%)] pointer-events-none" />
        <PageArt variant="political" className="top-[190px]" />

        <div className="container-site relative pb-12 sm:pb-20 pt-6 sm:pt-16 lg:pt-20 lg:pb-24">
          <Reveal>
            <nav className="flex items-center gap-2 text-xs font-semibold text-stone-500 uppercase tracking-wider mb-6 sm:mb-8" aria-label="Breadcrumb">
              <Link href="/" prefetch={true} className="hover:text-accent transition-colors">
                Home
              </Link>
              <ChevronRight className="h-3.5 w-3.5 text-stone-400" />
              <Link href="/services" prefetch={true} className="hover:text-accent transition-colors">
                Services
              </Link>
              <ChevronRight className="h-3.5 w-3.5 text-stone-400" />
              <span className="text-ink font-bold">Political Campaign</span>
            </nav>

            <h1 className="text-balance mt-4 sm:mt-6 max-w-4xl xl:max-w-3xl font-display text-3xl sm:text-5xl md:text-6xl lg:text-[68px] font-bold tracking-tight text-ink leading-[1.08]">
              Turning Voter Attention into{" "}
              <span className="text-accent">Electoral Mandates.</span>
              {/* Keyword line inside the H1, same pattern as the other service pages */}
              <span className="mt-2 block font-sans text-sm sm:text-lg lg:text-xl font-semibold tracking-normal text-ink/55">
                Political campaign agency in Punjab, Haryana &amp; across India
              </span>
            </h1>

            <p className="mt-3 sm:mt-6 max-w-3xl text-sm sm:text-xl font-bold leading-snug text-ink/90">
              Constituency intelligence, viral speech engines, and rapid response operations engineered for decisive political victories.
            </p>

            <p className="mt-2.5 sm:mt-4 max-w-3xl text-xs sm:text-base leading-relaxed text-ink/80 font-normal">
              In modern elections, perception is reality. CreateVerse runs political campaigns in Punjab and Haryana from our Karnal office, building the digital, narrative and outreach machinery for Members of Parliament, State MLAs, political parties, and ambitious candidates — connecting ground sentiment with surgical digital execution.
            </p>

            <PoliticalHeroButtons />
            <PageArtInline variant="political" className="mt-7 sm:mt-9" />
          </Reveal>

          {/* 4 core impact metrics: one soft panel with hairline-divided cells */}
          <Reveal delay={0.12} className="mt-10 sm:mt-16">
            <div className="grid grid-cols-2 overflow-hidden rounded-[24px] sm:rounded-[32px] bg-white/90 shadow-soft ring-1 ring-black/[0.04] lg:grid-cols-4">
              {stats.map((s, idx) => (
                <div
                  key={s.label}
                  className={`border-stone-200/70 p-4 sm:p-7 ${idx % 2 === 1 ? "border-l" : idx > 0 ? "lg:border-l" : ""} ${
                    idx > 1 ? "border-t lg:border-t-0" : ""
                  }`}
                >
                  <span className="block whitespace-nowrap font-display text-[26px] sm:text-4xl lg:text-5xl font-bold tracking-tight text-accent leading-none">
                    {s.value}
                  </span>
                  <p className="mt-2.5 sm:mt-4 font-display text-xs sm:text-sm font-bold text-ink leading-snug">
                    {s.label}
                  </p>
                  <p className="mt-1 text-[10.5px] sm:text-xs text-stone-500 font-normal leading-relaxed">
                    {s.desc}
                  </p>
                </div>
              ))}
            </div>
          </Reveal>
        </div>
      </section>

      {/* 2. Politician Clients & Leadership Network (The Main Showcase) */}
      <section id="clients-showcase" className="relative bg-white py-14 sm:py-20 lg:py-28 border-y border-stone-200">
        <div className="container-site">
          <Reveal>
            <div className="max-w-3xl">
              <div className="inline-flex items-center gap-2 rounded-full border border-accent/20 bg-accent/[0.06] px-3 py-1 text-[10px] sm:text-xs font-bold uppercase tracking-[0.2em] text-accent mb-2 sm:mb-3">
                <span className="h-1.5 w-1.5 rounded-full bg-accent" />
                <span>Verified Leadership Mandates</span>
              </div>
              <h2 className="font-display text-2xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-ink">
                Our Politician <span className="text-accent">Clients</span>
              </h2>
              <p className="mt-3 text-xs sm:text-base leading-relaxed text-ink/80 font-normal">
                Trusted by senior Members of Parliament, State MLAs, party general secretaries, and constituency organizers across major national and regional parties.
              </p>
            </div>
          </Reveal>

          {/* Portrait-led roster: two-up on phones, hairline rows from tablet up */}
          <Stagger
            className="mt-9 sm:mt-12 grid grid-cols-2 gap-x-3 gap-y-9 sm:gap-x-10 sm:gap-y-0 lg:grid-cols-3"
            delayChildren={0.06}
          >
            {politicianClients.map((p) => (
              <StaggerItem key={p.name} className="h-full max-sm:last:odd:col-span-2">
                <ClientCell p={p} />
              </StaggerItem>
            ))}
          </Stagger>
        </div>
      </section>

      {/* 2b. Punjab & Haryana: the two states we campaign in, with the leaders we work for in each */}
      <section id="punjab-haryana" className="relative bg-paper py-14 sm:py-20 lg:py-28">
        <div className="container-site">
          <Reveal>
            <div className="max-w-3xl">
              <p className="text-[11px] sm:text-xs font-bold uppercase tracking-[0.2em] text-accent mb-2">
                Punjab · Haryana
              </p>
              <h2 className="font-display text-2xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-ink">
                Political campaigns in <span className="text-accent">Punjab</span> and Haryana
              </h2>
              <p className="mt-3 text-xs sm:text-base leading-relaxed text-ink/80 font-normal">
                Our team works out of Karnal, a short drive from the Punjab border, and runs campaigns for leaders on
                both sides of it. The playbook is the same in both states; the language, issues and voter blocks are
                not, so every constituency gets its own plan.
              </p>
            </div>
          </Reveal>

          <div className="mt-8 sm:mt-12 grid gap-10 lg:grid-cols-2 lg:gap-14">
            {stateCampaigns.map((st, idx) => (
              <Reveal key={st.state} delay={idx * 0.08}>
                <div className="border-t border-ink/10 pt-6">
                  <h3 className="font-display text-xl sm:text-2xl font-bold text-ink">
                    Political campaign agency in {st.state}
                  </h3>
                  <p className="mt-3 text-xs sm:text-base leading-relaxed text-ink/80 font-normal">{st.body}</p>
                  <ul className="mt-4 space-y-2 text-xs sm:text-sm text-ink/80">
                    {st.points.map((pt) => (
                      <li key={pt} className="flex items-start gap-2">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-5 text-[11px] sm:text-xs font-bold uppercase tracking-[0.18em] text-ink/60">
                    Leaders we work with in {st.state}
                  </p>
                  <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-2 text-sm font-semibold text-ink">
                    {st.leaders.map((l) => (
                      <li key={l.href}>
                        <Link
                          href={l.href}
                          prefetch={true}
                          className="inline-flex items-center gap-1.5 underline decoration-ink/20 underline-offset-4 transition-colors hover:text-accent hover:decoration-accent"
                        >
                          <ChevronRight className="h-3.5 w-3.5 text-accent" />
                          <span>{l.name}</span>
                        </Link>
                        <span className="block pl-5 text-[11px] font-normal text-stone-500">{l.role}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* 3. The 6 Core War Room Capabilities */}
      <section className="relative bg-paper py-14 sm:py-20 lg:py-28">
        <div className="container-site">
          <Reveal>
            <div className="max-w-3xl">
              <p className="text-[11px] sm:text-xs font-bold uppercase tracking-[0.2em] text-accent mb-2">
                Operational Architecture
              </p>
              <h2 className="font-display text-2xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-ink">
                6 Strategic Pillars of Our <span className="text-accent">War Room</span>
              </h2>
              <p className="mt-3 text-xs sm:text-base leading-relaxed text-ink/80 font-normal">
                We replace guesswork with engineering. Every capability is designed to build momentum, protect reputation, and mobilize ground votes on election day.
              </p>
            </div>
          </Reveal>

          {/* Editorial index: hairline rows instead of six boxes */}
          <div className="mt-7 sm:mt-12 grid grid-cols-1 gap-x-10 sm:grid-cols-2 lg:grid-cols-3 lg:gap-x-12">
            {capabilities.map((c, idx) => {
              const Icon = c.icon;
              return (
                <Reveal key={c.title} delay={idx * 0.06} className="h-full">
                  <div className="group flex h-full items-start gap-4 border-t border-ink/10 py-6 sm:block sm:py-8">
                    <span className="flex h-11 w-11 sm:h-12 sm:w-12 shrink-0 items-center justify-center rounded-2xl bg-white text-accent shadow-soft ring-1 ring-accent/15 transition-colors duration-300 group-hover:bg-accent group-hover:text-white">
                      <Icon className="h-5 w-5 sm:h-6 sm:w-6" strokeWidth={1.7} />
                    </span>

                    <div className="min-w-0 sm:mt-5">
                      <p className={`text-[10px] font-bold uppercase tracking-[0.18em] ${idx % 2 === 0 ? "text-accent" : "text-brand-orange"}`}>
                        {c.tag}
                      </p>
                      <h3 className="mt-1.5 font-display text-base sm:text-lg font-bold text-ink leading-snug">
                        {c.title}
                      </h3>
                      <p className="mt-2 text-xs sm:text-sm text-stone-600 leading-relaxed font-normal">
                        {c.desc}
                      </p>
                    </div>
                  </div>
                </Reveal>
              );
            })}
          </div>
        </div>
      </section>

      {/* 4. 4-Phase Election Playbook (Timeline) */}
      <section id="how-we-work" className="relative bg-white py-14 sm:py-20 lg:py-28 border-t border-stone-200 scroll-mt-24">
        <div className="container-site">
          <Reveal>
            <div className="text-center max-w-3xl mx-auto">
              <p className="text-[11px] sm:text-xs font-bold uppercase tracking-[0.2em] text-accent mb-2">
                Execution Methodology
              </p>
              <h2 className="font-display text-2xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-ink">
                The 4-Phase Election Playbook
              </h2>
              <p className="mt-3 text-xs sm:text-base leading-relaxed text-ink/80 font-normal">
                How we ramp up candidate presence, dominate local narratives, and execute election day turnout with precision.
              </p>
            </div>
          </Reveal>

          <div className="relative mx-auto mt-10 max-w-xl sm:mt-16 lg:max-w-none">
            {/* Phones and tablets: one vertical rail linking the phases */}
            <PulseRail className="absolute left-[19px] top-5 h-[calc(100%-2.5rem)] w-0.5 lg:hidden" />

            <div className="relative grid grid-cols-1 gap-9 lg:grid-cols-4 lg:gap-0">
              {playbook.map((p, idx) => {
                const num = p.phase.replace(/\D/g, "");
                const warm = idx % 2 === 1;
                return (
                  <Reveal key={p.phase} delay={idx * 0.08} className="h-full">
                    <div className="relative flex h-full items-start gap-4 lg:block lg:border-t lg:border-ink/10 lg:pr-8 lg:pt-9">
                      {/* The rail stops at the last phase's node */}
                      {idx === playbook.length - 1 && (
                        <span aria-hidden="true" className="absolute bottom-0 left-0 top-10 w-10 bg-white lg:hidden" />
                      )}
                      {/* Node: a numbered disc on the rail, a dot on the desktop timeline */}
                      <span
                        className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full font-display text-sm font-bold text-white ring-4 ring-white lg:hidden ${
                          warm ? "bg-brand-orange" : "bg-accent"
                        }`}
                      >
                        {num}
                      </span>
                      <span
                        className={`absolute -top-[5px] left-0 hidden h-[9px] w-[9px] rounded-full ring-4 ring-white lg:block ${
                          warm ? "bg-brand-orange" : "bg-accent"
                        }`}
                      />

                      <div className="min-w-0 pt-0.5 lg:pt-0">
                        <span
                          className={`hidden lg:block font-display text-6xl font-bold leading-none tracking-tight ${
                            warm ? "text-brand-orange" : "text-accent"
                          }`}
                        >
                          {num}
                        </span>

                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 lg:mt-6">
                          <span className="font-display text-xs font-bold uppercase tracking-widest text-accent">
                            {p.phase}
                          </span>
                          <span className="rounded-full bg-paper px-2.5 py-0.5 text-[10px] font-semibold text-stone-600 ring-1 ring-black/[0.05]">
                            {p.timeline}
                          </span>
                        </div>

                        <h3 className="mt-2 font-display text-[15px] sm:text-lg lg:text-base font-bold text-ink leading-snug">
                          {p.title}
                        </h3>

                        <ul className="mt-3 space-y-2">
                          {p.points.map((pt) => (
                            <li key={pt} className="flex items-start gap-2 text-xs sm:text-[13px] text-stone-600 font-normal leading-relaxed">
                              <CheckCircle2 className="h-3.5 w-3.5 text-accent shrink-0 mt-0.5" />
                              <span>{pt}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </Reveal>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* 5. Air-Gapped Confidentiality Guarantee */}
      <section className="relative bg-[#090D15] py-14 sm:py-20 text-white">
        <div className="container-site">
          <Reveal>
            <div className="max-w-4xl mx-auto rounded-3xl border border-white/10 bg-white/[0.03] p-6 sm:p-12">
              <div className="flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-6 pb-6 border-b border-white/10">
                <div className="flex h-12 w-12 sm:h-14 sm:w-14 items-center justify-center rounded-2xl bg-accent/20 text-accent border border-accent/30 shrink-0">
                  <Lock className="h-6 w-6" />
                </div>
                <div>
                  <h3 className="font-display text-xl sm:text-3xl font-bold text-white">
                    Strict Non-Disclosure &amp; Constituency Exclusivity
                  </h3>
                  <p className="mt-1 text-xs sm:text-sm text-stone-400 font-normal">
                    We only represent one primary candidate per constituency to prevent conflict of interest.
                  </p>
                </div>
              </div>

              <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6 text-xs sm:text-sm text-stone-300 font-normal">
                <div className="flex items-start gap-2.5">
                  <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>Legally binding NDAs signed with core leadership prior to any strategic audit.</span>
                </div>
                <div className="flex items-start gap-2.5">
                  <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>Air-gapped data architecture with encrypted access logs and zero third-party leakage.</span>
                </div>
                <div className="flex items-start gap-2.5">
                  <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>Dedicated in-house campaign director embedded directly with your team.</span>
                </div>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* 6. Political FAQs */}
      <PoliticalFaq />

      {/* 7. Final Consultation CTA & Complementary Practice Areas */}
      <section className="relative bg-paper py-16 sm:py-24 border-t border-stone-200">
        <div className="container-site">
          <div className="text-center max-w-3xl mx-auto">
            <Reveal>
              <span className="text-xs font-bold uppercase tracking-[0.2em] text-accent">
                Confidential Intake
              </span>
              <h2 className="mt-3 font-display text-2xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-ink">
                Ready to Command Your Constituency?
              </h2>
              <p className="mt-3 text-xs sm:text-base leading-relaxed text-ink/80 font-normal">
                Book a private briefing with our Senior Political Directors to review your constituency data, current digital footprint, and deployment timeline.
              </p>
              <div className="mt-8 flex justify-center">
                <PoliticalHeroButtons center={true} />
              </div>
            </Reveal>
          </div>

          {/* Complementary Practice Areas */}
          <div className="mt-16 sm:mt-24">
            <Reveal>
              <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 sm:gap-4 border-b border-stone-200 pb-4 sm:pb-6 mb-6 sm:mb-10">
                <div>
                  <p className="text-[11px] sm:text-xs font-bold uppercase tracking-[0.2em] sm:tracking-[0.22em] text-accent">
                    Complementary Practice Areas
                  </p>
                  <h3 className="mt-1.5 sm:mt-2 font-display text-lg sm:text-3xl font-bold tracking-tight text-ink">
                    Explore other specialized capabilities
                  </h3>
                </div>
                <Link
                  href="/services"
                  prefetch={true}
                  className="group inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-ink hover:text-accent transition-colors shrink-0"
                >
                  <span>View all services</span>
                  <ArrowRight className="h-3.5 w-3.5 sm:h-4 sm:w-4 transition-transform group-hover:translate-x-1" />
                </Link>
              </div>
            </Reveal>

            <Stagger className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 gap-2.5 sm:gap-6" delayChildren={0.08}>
              {related.map((r, idx) => (
                <StaggerItem key={r.slug} className={`h-full ${idx === 2 ? "col-span-2 sm:col-span-1" : ""}`}>
                  <Link
                    href={`/services/${r.slug}`}
                    prefetch={true}
                    className="group flex h-full flex-col justify-between rounded-xl sm:rounded-2xl border border-stone-200 bg-white p-3.5 sm:p-7 shadow-card transition-all duration-300 hover:-translate-y-1 hover:border-accent hover:shadow-lift text-left"
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="inline-flex rounded-full bg-paper px-2 py-0.5 sm:px-3 sm:py-1 text-[9.5px] sm:text-[11px] font-bold text-accent border border-stone-200 truncate max-w-[100px] sm:max-w-none">
                          {r.category}
                        </span>
                        <span className="flex h-6 w-6 sm:h-8 sm:w-8 items-center justify-center rounded-full bg-paper text-ink/70 transition-colors group-hover:bg-accent group-hover:text-white">
                          <ArrowUpRight className="h-3 w-3 sm:h-4 sm:w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                        </span>
                      </div>

                      <h4 className="mt-2.5 sm:mt-5 font-display text-xs sm:text-lg font-bold text-ink transition-colors group-hover:text-accent leading-snug line-clamp-2">
                        {r.name}
                      </h4>

                      <p className="mt-1 sm:mt-2.5 text-[10.5px] sm:text-sm leading-relaxed text-ink/75 font-normal line-clamp-2">
                        {r.tagline}
                      </p>
                    </div>

                    <div className="mt-3 sm:mt-6 pt-2.5 sm:pt-4 border-t border-stone-100 flex items-center text-[10px] sm:text-xs font-bold text-accent">
                      <span>Explore practice</span>
                      <ArrowRight className="ml-1 h-3 w-3 sm:h-3.5 sm:w-3.5 transition-transform group-hover:translate-x-1" />
                    </div>
                  </Link>
                </StaggerItem>
              ))}
            </Stagger>
          </div>
        </div>
      </section>
    </>
  );
}
