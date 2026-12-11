import React, { useEffect, useState } from "react";
import {
  X,
  PhoneCall,
  ShieldAlert,
  HeartHandshake,
  Globe2,
  ExternalLink,
} from "lucide-react";

interface CrisisModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type RegionTab =
  | "all"
  | "india"
  | "north_america"
  | "uk_europe"
  | "asia_pacific"
  | "more";

interface CountryHelpline {
  country: string;
  region: Exclude<RegionTab, "all" | "india" | "north_america">;
  service: string;
  contactLabel: string;
  telHref?: string;
  details: string;
}

const INDIA_HELPLINES = [
  {
    name: "Tele-MANAS (Govt. of India National Helpline)",
    contactLabel: "Call 14416",
    secondaryLabel: "or 1-800-891-4416",
    telHref: "tel:14416",
    details:
      "Free, confidential 24/7 mental health support in 20+ Indian languages including Hindi, Telugu, Tamil, Kannada, Malayalam, Bengali, Marathi, and English.",
  },
  {
    name: "KIRAN Mental Health Helpline (Govt. of India)",
    contactLabel: "Call 1800-599-0019",
    telHref: "tel:18005990019",
    details:
      "24/7 toll-free crisis counseling and rehabilitation support across 13 Indian languages.",
  },
  {
    name: "Vandrevala Foundation Helpline",
    contactLabel: "+91 9999 666 555",
    telHref: "tel:+919999666555",
    details:
      "Free 24/7 multilingual mental health counseling available via phone call or WhatsApp.",
  },
  {
    name: "iCall (TISS) & AASRA Support",
    contactLabel: "9152987821",
    secondaryLabel: "AASRA: +91 98204 66726",
    telHref: "tel:9152987821",
    details:
      "iCall offers confidential psychosocial support (Mon–Sat, 10 AM–8 PM IST); AASRA operates 24/7. Dial 112 for immediate emergency response in India.",
  },
];

const GLOBAL_COUNTRY_HELPLINES: CountryHelpline[] = [
  {
    country: "United Kingdom",
    region: "uk_europe",
    service: "Samaritans & NHS Mental Health",
    contactLabel: "Call 116 123 or 111",
    telHref: "tel:116123",
    details: "24/7 free support. Text SHOUT to 85258. Emergency: 999.",
  },
  {
    country: "Ireland",
    region: "uk_europe",
    service: "Samaritans Ireland",
    contactLabel: "Call 116 123",
    telHref: "tel:116123",
    details: "24/7 listening support, or text HELLO to 50808. Emergency: 112 / 999.",
  },
  {
    country: "Germany",
    region: "uk_europe",
    service: "TelefonSeelsorge",
    contactLabel: "0800 111 0 111",
    telHref: "tel:08001110111",
    details: "Free 24/7 confidential helpline (also 0800 111 0 222). Emergency: 112.",
  },
  {
    country: "France",
    region: "uk_europe",
    service: "Numéro National Prévention Suicide",
    contactLabel: "Call 3114",
    telHref: "tel:3114",
    details: "Free 24/7 national crisis line staffed by trained professionals. Emergency: 112.",
  },
  {
    country: "Spain",
    region: "uk_europe",
    service: "Línea 024",
    contactLabel: "Call 024",
    telHref: "tel:024",
    details: "Free 24/7 national suicide prevention & emotional crisis line. Emergency: 112.",
  },
  {
    country: "Netherlands",
    region: "uk_europe",
    service: "113 Zelfmoordpreventie",
    contactLabel: "Call 113 / 0800-0113",
    telHref: "tel:08000113",
    details: "Free 24/7 crisis support by phone or chat at 113.nl. Emergency: 112.",
  },
  {
    country: "Australia",
    region: "asia_pacific",
    service: "Lifeline Australia",
    contactLabel: "Call 13 11 14",
    telHref: "tel:131114",
    details: "24/7 crisis support (Beyond Blue: 1300 22 4636). Emergency: 000.",
  },
  {
    country: "New Zealand",
    region: "asia_pacific",
    service: "Need to Talk?",
    contactLabel: "Call or Text 1737",
    telHref: "tel:1737",
    details: "Free 24/7 trained counselor support (Lifeline: 0800 543 354). Emergency: 111.",
  },
  {
    country: "Singapore",
    region: "asia_pacific",
    service: "Samaritans of Singapore (SOS)",
    contactLabel: "Call 1-767",
    telHref: "tel:1767",
    details: "24/7 confidential crisis line (IMH Helpline: 6389-2222). Emergency: 995.",
  },
  {
    country: "Japan",
    region: "asia_pacific",
    service: "Yorisoi Hotline & TELL",
    contactLabel: "0120-279-338",
    telHref: "tel:0120279338",
    details: "24/7 multilingual support; TELL Lifeline (English): 03-5774-0992. Emergency: 119.",
  },
  {
    country: "South Korea",
    region: "asia_pacific",
    service: "Suicide Prevention Hotline",
    contactLabel: "Call 109",
    telHref: "tel:109",
    details: "Free 24/7 national crisis counseling hotline. Emergency: 119.",
  },
  {
    country: "Philippines",
    region: "asia_pacific",
    service: "NCMH Crisis Hotline",
    contactLabel: "Call 1553",
    telHref: "tel:1553",
    details: "24/7 national crisis line (mobile: 0917-899-8727). Emergency: 911.",
  },
  {
    country: "United Arab Emirates",
    region: "more",
    service: "National Mental Support Line",
    contactLabel: "Call 800-4673",
    telHref: "tel:8004673",
    details: "Free confidential counseling (800-HOPE) in Arabic and English. Emergency: 999.",
  },
  {
    country: "South Africa",
    region: "more",
    service: "SADAG Suicide Crisis Helpline",
    contactLabel: "Call 0800 567 567",
    telHref: "tel:0800567567",
    details: "Free 24/7 mental health crisis support (SMS 31393). Emergency: 10111.",
  },
  {
    country: "Brazil",
    region: "more",
    service: "CVV – Centro de Valorização da Vida",
    contactLabel: "Call 188",
    telHref: "tel:188",
    details: "Free 24/7 confidential emotional support across Brazil. Emergency: 192.",
  },
  {
    country: "Mexico",
    region: "more",
    service: "Línea de la Vida",
    contactLabel: "800 911 2000",
    telHref: "tel:8009112000",
    details: "Free 24/7 emotional crisis and mental health support. Emergency: 911.",
  },
];

const REGION_TABS: Array<{ id: RegionTab; label: string }> = [
  { id: "all", label: "All Regions" },
  { id: "india", label: "India" },
  { id: "north_america", label: "US & Canada" },
  { id: "uk_europe", label: "UK & Europe" },
  { id: "asia_pacific", label: "Asia-Pacific" },
  { id: "more", label: "More Countries" },
];

export const CrisisModal: React.FC<CrisisModalProps> = ({ isOpen, onClose }) => {
  const [phase, setPhase] = useState<"Inhale slowly (4s)" | "Exhale softly (6s)">(
    "Inhale slowly (4s)"
  );
  const [regionTab, setRegionTab] = useState<RegionTab>("all");

  useEffect(() => {
    if (!isOpen) return;
    let isInhale = true;
    setPhase("Inhale slowly (4s)");
    let timer = window.setTimeout(function toggle() {
      isInhale = !isInhale;
      setPhase(isInhale ? "Inhale slowly (4s)" : "Exhale softly (6s)");
      timer = window.setTimeout(toggle, isInhale ? 4000 : 6000);
    }, 4000);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const showNorthAmerica = regionTab === "all" || regionTab === "north_america";
  const showIndia = regionTab === "all" || regionTab === "india";
  const filteredGlobal =
    regionTab === "all"
      ? GLOBAL_COUNTRY_HELPLINES
      : regionTab === "india" || regionTab === "north_america"
        ? []
        : GLOBAL_COUNTRY_HELPLINES.filter((item) => item.region === regionTab);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="crisis-modal-title"
      onClick={onClose}
    >
      <div
        className="glass-panel flex max-h-[90dvh] w-full max-w-2xl flex-col rounded-2xl bg-white/97 dark:bg-slate-900/97 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Sticky Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200/70 dark:border-slate-700/70 px-5 py-4 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 dark:bg-rose-500/20 text-rose-600 dark:text-rose-400">
              <ShieldAlert className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id="crisis-modal-title"
                className="text-base sm:text-lg font-bold text-slate-900 dark:text-white"
              >
                Immediate Grounding &amp; Crisis Support
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                You are not alone. Free, confidential human help is available 24/7 in India, North America, and worldwide.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close crisis support modal"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="app-scroll flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {/* Instant Paced Calmer */}
          <div className="rounded-2xl bg-indigo-50/85 dark:bg-indigo-500/15 border border-indigo-100 dark:border-indigo-500/30 p-4 flex items-center gap-4">
            <div
              className="h-12 w-12 shrink-0 rounded-full bg-indigo-600/90 transition-transform duration-[4000ms]"
              style={{
                transform: phase.startsWith("Inhale") ? "scale(1.18)" : "scale(0.82)",
              }}
            />
            <div>
              <p className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                Anchor Your Breath Right Now
              </p>
              <p className="mt-0.5 text-base font-bold text-slate-900 dark:text-white">
                {phase}
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Unclench your jaw, drop your shoulders, and feel both feet on the floor.
              </p>
            </div>
          </div>

          {/* Region Filter Bar */}
          <div
            role="tablist"
            aria-label="Filter crisis helplines by country or region"
            className="flex items-center gap-1.5 overflow-x-auto pb-1"
          >
            {REGION_TABS.map((tab) => {
              const active = regionTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setRegionTab(tab.id)}
                  className={`min-h-[40px] shrink-0 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? "border-indigo-600 bg-indigo-600 text-white"
                      : "border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 hover:border-indigo-300 dark:hover:border-indigo-500"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* US & Canada Core Helplines */}
          {showNorthAmerica && (
            <div className="space-y-3 text-sm">
              <div className="rounded-xl border border-slate-200/90 dark:border-slate-700/80 bg-white dark:bg-slate-800/80 p-4 space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-slate-900 dark:text-white">
                    988 Suicide &amp; Crisis Lifeline (US &amp; Canada)
                  </span>
                  <a
                    href="tel:988"
                    className="font-mono text-xs font-bold text-rose-700 dark:text-rose-300 hover:underline underline-offset-2 shrink-0"
                  >
                    Call or Text 988
                  </a>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Free, confidential support from trained crisis counselors available 24/7 in
                  English and Spanish.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200/90 dark:border-slate-700/80 bg-white dark:bg-slate-800/80 p-4 space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-slate-900 dark:text-white">
                    Crisis Text Line
                  </span>
                  <span className="font-mono text-xs font-bold text-indigo-700 dark:text-indigo-300 shrink-0">
                    Text HOME to 741741
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  24/7 text-based crisis counseling in the US, UK (85258), and Canada (686868).
                </p>
              </div>
            </div>
          )}

          {/* India Dedicated 24/7 Helplines */}
          {showIndia && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2 pt-1">
                <h3 className="text-xs font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                  India · Free 24/7 Mental Health &amp; Crisis Helplines
                </h3>
                <span className="font-mono text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  Emergency: 112
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {INDIA_HELPLINES.map((line) => (
                  <div
                    key={line.name}
                    className="rounded-xl border border-indigo-200/80 dark:border-indigo-500/30 bg-indigo-50/40 dark:bg-slate-800/85 p-3.5 space-y-1.5"
                  >
                    <p className="text-xs font-bold text-slate-900 dark:text-white leading-snug">
                      {line.name}
                    </p>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-xs font-bold text-rose-700 dark:text-rose-300">
                      <a
                        href={line.telHref}
                        className="hover:underline underline-offset-2"
                      >
                        {line.contactLabel}
                      </a>
                      {line.secondaryLabel && (
                        <span className="text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
                          · {line.secondaryLabel}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                      {line.details}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Other Countries Worldwide */}
          {filteredGlobal.length > 0 && (
            <div className="space-y-2.5">
              <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 pt-1">
                <Globe2 className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                Other Countries · Verified Free Helplines
              </h3>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {filteredGlobal.map((item) => (
                  <div
                    key={item.country}
                    className="rounded-xl border border-slate-200/90 dark:border-slate-700/80 bg-white dark:bg-slate-800/80 p-3.5 space-y-1"
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900 dark:text-white">
                        {item.country}
                      </span>
                      {item.telHref ? (
                        <a
                          href={item.telHref}
                          className="font-mono text-xs font-bold text-indigo-700 dark:text-indigo-300 hover:underline underline-offset-2 shrink-0"
                        >
                          {item.contactLabel}
                        </a>
                      ) : (
                        <span className="font-mono text-xs font-bold text-indigo-700 dark:text-indigo-300 shrink-0">
                          {item.contactLabel}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                      {item.service}
                    </p>
                    <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                      {item.details}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* International & Local Emergency Support (Always Visible) */}
          <div className="rounded-xl border border-slate-200/90 dark:border-slate-700/80 bg-white dark:bg-slate-800/80 p-4 space-y-1.5">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <HeartHandshake className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" aria-hidden="true" />
              International &amp; Local Emergency Support
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Outside North America or don&apos;t see your country listed? Visit{" "}
              <a
                href="https://findahelpline.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-indigo-700 dark:text-indigo-300 underline underline-offset-2 hover:text-indigo-900 dark:hover:text-indigo-200"
              >
                findahelpline.com
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>{" "}
              for free local helplines worldwide, or call your local emergency number
              (such as 112, 999, 911, or 000) if you are in immediate danger.
            </p>
          </div>
        </div>

        {/* Sticky Footer */}
        <div className="flex justify-end border-t border-slate-200/70 dark:border-slate-700/70 px-5 py-3.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer"
          >
            <PhoneCall className="h-3.5 w-3.5" aria-hidden="true" />
            Return to Moodverse
          </button>
        </div>
      </div>
    </div>
  );
};
