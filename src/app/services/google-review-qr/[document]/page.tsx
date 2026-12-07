import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { site } from "@/lib/site";

const SERVICE = "/services/google-review-qr";
const policies = {
  privacy: {
    title: "Google review service privacy policy",
    sections: [
      ["Who provides the service", `${site.legalName} operates CreateVerse’s review QR and Google review reply service. Contact ${site.email} for questions or requests about your information.`],
      ["Google information we access", "When an owner or manager connects their Google account, CreateVerse uses the Business Profile permission to find locations that account can access. For the location selected during setup, CreateVerse uses the review rating, dates and reply status to find eligible reviews and submit approved replies. Template mode can complete these checks without fetching the review text."],
      ["Google Search Console", "If you also allow it on the same Google screen, CreateVerse uses read-only Search Console access to show your website’s Google Search numbers (searches, clicks, top pages) in your CreateVerse reports. This access cannot change anything in Search Console or on your website, and you can untick it and still use the review features."],
      ["AI replies", "If you expressly approve AI replies, CreateVerse may send the review text, rating, business name, reply language and writing instructions to the AI provider used to generate your reply. Ask CreateVerse which provider is configured before enabling AI. You can use templates without sending review text to an AI provider."],
      ["Storage and removal", "CreateVerse stores the selected location, reply settings, recent check status and an encrypted Google authorization token. The reply service processes review text for the current check and keeps the public review and reply in Google. Ask CreateVerse to disconnect your account, or remove CreateVerse from your Google Account’s third-party connections. Contact us to request removal of your service data."],
      ["Google data policy", "CreateVerse uses Google information to provide the review reply and reporting features described here, subject to the Google API Services User Data Policy, including its Limited Use requirements."],
    ],
  },
  terms: {
    title: "Google review service terms",
    sections: [
      ["Connecting a profile", "Connect an account that has authority over the Google Business Profile you want CreateVerse to work with. Select the correct listing with the CreateVerse team. You retain control of your business listing and can revoke CreateVerse’s access in Google."],
      ["Permission to reply", "Connecting Google gives CreateVerse access to the profile. Automatic posting starts after you separately approve the reply settings. Review the templates or AI settings before enabling replies. Replies appear publicly under the business listing. You can review or edit them in Google."],
      ["Availability and support", "The service depends on access granted by your Google account and on the availability of Google and any AI provider you approve. You can ask CreateVerse to pause replies or disconnect your profile at any time. Contact us for help with the service."],
    ],
  },
} as const;

type Props = { params: Promise<{ document: string }> };

function policyFor(document: string) {
  if (document !== "privacy" && document !== "terms") notFound();
  return policies[document];
}

export function generateStaticParams() {
  return Object.keys(policies).map((document) => ({ document }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { document } = await params;
  return { title: policyFor(document).title, alternates: { canonical: `${site.url}${SERVICE}/${document}` } };
}

export default async function ReviewPolicyPage({ params }: Props) {
  const { document } = await params;
  const policy = policyFor(document);
  return (
    <main className="container-site pb-20 pt-28 text-[#102A43]">
      <article className="max-w-2xl">
        <Link href={`${SERVICE}#review-replies`} className="text-sm font-semibold underline underline-offset-4">Google review service</Link>
        <h1 className="mt-4 font-display text-4xl font-bold tracking-tight">{policy.title}</h1>
        {policy.sections.map(([heading, text]) => (
          <section key={heading} className="mt-7">
            <h2 className="text-lg font-semibold">{heading}</h2>
            <p className="mt-2 leading-relaxed text-slate-600">{text}</p>
          </section>
        ))}
        <a href={`mailto:${site.email}`} className="mt-7 inline-block font-semibold underline underline-offset-4">Contact CreateVerse</a>
        {document === "privacy" && <a href="https://developers.google.com/terms/api-services-user-data-policy" className="mt-3 block text-sm underline underline-offset-4">Google API Services User Data Policy</a>}
      </article>
    </main>
  );
}
