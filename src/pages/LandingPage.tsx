import { useState, useEffect } from "react";
import { useNavigate, Link } from "react-router-dom";
import {
  Shield, MapPin, Camera, CheckCircle2, ChevronRight, Zap,
  Sun, Clock, Wallet, Key, LayoutDashboard, AlertTriangle,
  BarChartHorizontal, ArrowRight, Lock, Share2, Smartphone,
  FileText, TrendingUp, Users, CheckCheck, Menu, X, FileCheck,
  Download, Stamp
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import logoHorizontal from '@/assets/brand/logo-horizontal.svg';
import logoHorizontalDark from '@/assets/brand/logo-horizontal-dark.svg';

type Audience = "worker" | "org";

const currentYear = new Date().getFullYear();


/**
 * The delivered wordmark rather than a lucide Shield in a coloured box.
 * Two <img> tags with dark: classes because the SVGs are separate files per
 * BRAND.md -- forest on light surfaces, white on dark -- and the mark must not
 * be recoloured with CSS filters.
 */
const Wordmark = ({ className = 'h-7' }: { className?: string }) => (
  <>
    <img src={logoHorizontal} alt="FieldProof" className={`${className} w-auto dark:hidden`} />
    <img src={logoHorizontalDark} alt="FieldProof" className={`${className} w-auto hidden dark:block`} />
  </>
);

const LandingPage = () => {
  const navigate = useNavigate();
  const [audience, setAudience] = useState<Audience>("worker");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [claimStep, setClaimStep] = useState(0);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20);
    window.addEventListener("scroll", onScroll);
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const interval = setInterval(() => setClaimStep((s) => (s + 1) % 4), 2400);
    return () => clearInterval(interval);
  }, []);

  const scrollTo = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-background text-foreground font-sans antialiased">

      {/* ── NAV ── */}
      <nav className={`sticky top-0 z-50 border-b transition-all duration-200 ${scrolled ? "bg-background/95 backdrop-blur-sm" : "bg-background"}`}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center shrink-0">
            <Wordmark className="h-8" />
          </div>

          {/* Audience toggle — desktop */}
          <div className="hidden sm:flex items-center border border-border overflow-hidden">
            {(["worker", "org"] as Audience[]).map((a) => (
              <button key={a} onClick={() => setAudience(a)}
                className={`px-4 py-2 text-xs font-mono uppercase tracking-widest transition-all ${
                  audience === a ? "bg-primary text-primary-foreground" : "bg-background text-muted-foreground hover:bg-muted"
                }`}>
                {a === "worker" ? "I'm a Field Worker" : "I'm a Manager / Org"}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <Button variant="ghost" onClick={() => navigate("/login")} className="hidden sm:inline-flex text-xs font-mono uppercase tracking-widest">Sign In</Button>
            <Button onClick={() => navigate("/login")} className="text-xs font-mono uppercase tracking-widest rounded-none shadow-none">Get Started →</Button>
            <button className="sm:hidden p-2" onClick={() => setMobileMenuOpen(!mobileMenuOpen)}>
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="sm:hidden border-t bg-background px-4 py-4 space-y-3">
            <div className="flex border border-border overflow-hidden">
              {(["worker", "org"] as Audience[]).map((a) => (
                <button key={a} onClick={() => { setAudience(a); setMobileMenuOpen(false); }}
                  className={`flex-1 py-3 text-sm font-mono uppercase tracking-wider ${audience === a ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}>
                  {a === "worker" ? "Field Worker" : "Manager / Org"}
                </button>
              ))}
            </div>
          </div>
        )}
      </nav>

      {/* ── HERO ── */}
      <header className="relative border-b overflow-hidden">
        <div className="absolute inset-0 -z-10 bg-[linear-gradient(to_right,#80808010_1px,transparent_1px),linear-gradient(to_bottom,#80808010_1px,transparent_1px)] bg-[size:48px_48px]" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-16 sm:py-24 lg:py-32">
          <div className="grid lg:grid-cols-2 gap-12 lg:gap-16 items-center">
            <div>
              <div className="inline-flex items-center gap-2 border border-border px-3 py-1.5 mb-6">
                <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
                <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">
                  {audience === "worker" ? "Free for Field Workers" : "Enterprise Field Verification"}
                </span>
              </div>

              {audience === "worker" ? (
                <>
                  <h1 className="text-5xl sm:text-6xl lg:text-7xl font-bold tracking-tight uppercase leading-[1.0] mb-6">
                    Your Work.<br />
                    <span className="text-muted-foreground font-light">Proven.</span><br />
                    Paid Faster.
                  </h1>
                  <p className="text-lg sm:text-xl text-muted-foreground leading-relaxed mb-8 max-w-lg">
                    Stop losing money to disputes. Take GPS-verified before and after photos, generate professional reports in one tap, and prove your work — even offline.
                  </p>
                  <ul className="space-y-3 mb-8">
                    {[
                      "GPS photo proof — no one can dispute your work",
                      "Weekly reports auto-generated — no WhatsApp chaos",
                      "Works offline — syncs when you find signal",
                    ].map((item) => (
                      <li key={item} className="flex items-start gap-3 text-base text-muted-foreground">
                        <CheckCircle2 className="w-5 h-5 mt-0.5 shrink-0 text-foreground" />
                        {item}
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <>
                  <h1 className="text-5xl sm:text-6xl lg:text-7xl font-bold tracking-tight uppercase leading-[1.0] mb-6">
                    Verify Every<br />
                    <span className="text-muted-foreground font-light">Job. Instantly.</span>
                  </h1>
                  <p className="text-lg sm:text-xl text-muted-foreground leading-relaxed mb-8 max-w-lg">
                    Your workers may already be generating GPS-verified reports on FieldProof. Enter their claim code to instantly see their full verified history — then roll out to your whole team.
                  </p>
                  <ul className="space-y-3 mb-8">
                    {[
                      "Live GPS feed from every active worker",
                      "Fraud detection — duplicate photos, inflated dimensions caught automatically",
                      "Immutable Supervisor + Manager approval chain — payment-proof documentation",
                    ].map((item) => (
                      <li key={item} className="flex items-start gap-3 text-base text-muted-foreground">
                        <CheckCircle2 className="w-5 h-5 mt-0.5 shrink-0 text-foreground" />
                        {item}
                      </li>
                    ))}
                  </ul>
                </>
              )}

              <div className="flex flex-col sm:flex-row gap-3">
                <Button size="lg" className="rounded-none h-14 px-8 font-mono uppercase tracking-widest text-base" onClick={() => navigate("/login")}>
                  {audience === "worker" ? "Start Free — No Boss Required" : "Enter Claim Code or Sign Up"}
                  <ChevronRight className="w-5 h-5 ml-1" />
                </Button>
                <Button size="lg" variant="outline" className="rounded-none h-14 px-8 font-mono uppercase tracking-widest text-base border-2" onClick={() => scrollTo("how-it-works")}>
                  See How It Works
                </Button>
              </div>
            </div>

            <div className="relative flex justify-center lg:justify-end">
              {audience === "worker" ? <WorkerPhoneMockup /> : <OrgDashboardMockup />}
            </div>
          </div>
        </div>
      </header>

      {/* ── STATS BAR ── */}
      <div className="border-b bg-primary text-primary-foreground">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
          <div className="grid grid-cols-2 sm:grid-cols-4 divide-x divide-primary-foreground/20">
            {[
              { value: "3 min", label: "avg submission time" },
              { value: "0", label: "WhatsApp groups needed" },
              { value: "100%", label: "GPS-verified entries" },
              { value: "2×", label: "faster supervisor approvals" },
            ].map((stat) => (
              <div key={stat.label} className="px-4 sm:px-8 py-2 first:pl-0">
                <div className="text-3xl sm:text-4xl font-bold font-mono">{stat.value}</div>
                <div className="text-sm font-mono uppercase tracking-widest opacity-60 mt-1">{stat.label}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ── HOW IT WORKS ── */}
      <section id="how-it-works" className="py-20 sm:py-28 border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="mb-12">
            <p className="text-sm font-mono uppercase tracking-widest text-muted-foreground mb-2">How it works</p>
            <h2 className="text-4xl sm:text-5xl font-bold uppercase tracking-tight">
              {audience === "worker" ? "Three Steps. Done." : "Set Up in Minutes."}
            </h2>
          </div>

          {audience === "worker" ? (
            <div className="grid sm:grid-cols-3 gap-0 border border-border">
              {[
                { n: "01", icon: <Camera className="w-6 h-6" />, title: "Capture On-Site", body: "Open the app at the location. Take a Before photo, then an After photo. GPS coordinates and timestamp lock automatically." },
                { n: "02", icon: <FileText className="w-6 h-6" />, title: "Fill Two Fields", body: "Enter the shop name and wall dimensions. The app calculates square footage for you — no manual maths, no disputes." },
                { n: "03", icon: <Download className="w-6 h-6" />, title: "Report Generated", body: "At the end of the week, your verified report — with all before/after photos — is auto-generated as a PDF ready to share." },
              ].map((step, i) => (
                <div key={i} className={`p-8 sm:p-10 ${i < 2 ? "sm:border-r border-r-0 border-b sm:border-b-0 border-border" : ""}`}>
                  <div className="flex items-center gap-3 mb-6">
                    <div className="w-12 h-12 bg-primary text-primary-foreground flex items-center justify-center shrink-0">{step.icon}</div>
                    <span className="text-5xl font-black font-mono opacity-10">{step.n}</span>
                  </div>
                  <h3 className="font-bold uppercase tracking-widest text-base mb-3">{step.title}</h3>
                  <p className="text-base text-muted-foreground leading-relaxed">{step.body}</p>
                </div>
              ))}
            </div>
          ) : (
            <div className="grid sm:grid-cols-3 gap-0 border border-border">
              {[
                { n: "01", icon: <Key className="w-6 h-6" />, title: "Get the Claim Code", body: "Ask a worker already on FieldProof for their 6-digit project code. You don't need to set up the workers — they're already using it." },
                { n: "02", icon: <LayoutDashboard className="w-6 h-6" />, title: "Claim Their Data", body: "Enter the code into your org dashboard. The project links instantly — you see GPS-tagged before/after photos, sq footage, and timestamps." },
                { n: "03", icon: <CheckCheck className="w-6 h-6" />, title: "Approve & Bill", body: "Supervisor and Manager approve reports digitally. The Manager-locked record is your immutable payment proof. No more chasing signatures." },
              ].map((step, i) => (
                <div key={i} className={`p-8 sm:p-10 ${i < 2 ? "sm:border-r border-r-0 border-b sm:border-b-0 border-border" : ""}`}>
                  <div className="flex items-center gap-3 mb-6">
                    <div className="w-12 h-12 bg-primary text-primary-foreground flex items-center justify-center shrink-0">{step.icon}</div>
                    <span className="text-5xl font-black font-mono opacity-10">{step.n}</span>
                  </div>
                  <h3 className="font-bold uppercase tracking-widest text-base mb-3">{step.title}</h3>
                  <p className="text-base text-muted-foreground leading-relaxed">{step.body}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* ── REPORT MOCKUP (worker view) / ORG DASHBOARD DETAIL (org view) ── */}
      <section className="py-20 sm:py-28 border-b bg-muted/20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="grid lg:grid-cols-2 gap-12 lg:gap-20 items-center">
            <div>
              <p className="text-sm font-mono uppercase tracking-widest text-muted-foreground mb-2">
                {audience === "worker" ? "Your Weekly Report" : "Fraud & Performance Tools"}
              </p>
              <h2 className="text-4xl sm:text-5xl font-bold uppercase tracking-tight mb-6">
                {audience === "worker" ? "Professional Reports. Zero Effort." : "See Everything. Instantly."}
              </h2>
              {audience === "worker" ? (
                <>
                  <p className="text-lg text-muted-foreground leading-relaxed mb-6">
                    Every week, FieldProof compiles all your verified entries into a clean, professional report — before/after photos side by side, sq footage totals, Supervisor and Manager signature blocks included.
                  </p>
                  <ul className="space-y-3 mb-6">
                    {[
                      "Auto-generated PDF — nothing to design or type",
                      "Before & after photos paired per shop",
                      "GPS coordinates printed on every photo",
                      "Supervisor and Manager can sign digitally — no printing needed",
                      "Signed report = your payment claim document",
                    ].map((item) => (
                      <li key={item} className="flex items-start gap-3 text-base text-muted-foreground">
                        <CheckCircle2 className="w-5 h-5 mt-0.5 shrink-0 text-foreground" />
                        {item}
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <>
                  <p className="text-lg text-muted-foreground leading-relaxed mb-6">
                    Your admin dashboard flags suspicious entries before you even look at them — duplicate photos, GPS mismatches, and dimension outliers are caught automatically.
                  </p>
                  <ul className="space-y-3 mb-6">
                    {[
                      "Duplicate image hashing — reused photos flagged instantly",
                      "GPS mismatch — photo location vs assigned region",
                      "Statistical outlier detection on sq footage",
                      "One-click weekly report generation per painter",
                      "Exports to PDF, Excel, and PowerPoint automatically",
                    ].map((item) => (
                      <li key={item} className="flex items-start gap-3 text-base text-muted-foreground">
                        <CheckCircle2 className="w-5 h-5 mt-0.5 shrink-0 text-foreground" />
                        {item}
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>

            <div className="flex justify-center lg:justify-end">
              {audience === "worker" ? <ReportMockup /> : <FraudDashboardMockup />}
            </div>
          </div>
        </div>
      </section>

      {/* ── CLAIM CODE — subtle framing, no explicit "trojan horse" ── */}
      <section id="claim-code" className="py-20 sm:py-28 border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="grid lg:grid-cols-2 gap-12 lg:gap-20 items-center">
            <div>
              <p className="text-sm font-mono uppercase tracking-widest text-muted-foreground mb-2">For Organisations</p>
              <h2 className="text-4xl sm:text-5xl font-bold uppercase tracking-tight mb-6">
                Your Workers Are<br />Already Verified.
              </h2>
              <p className="text-lg text-muted-foreground leading-relaxed mb-6">
                Any worker can sign up and use FieldProof independently — no organisation account needed. When you're ready to consolidate your team's data into one dashboard, a single 6-digit code links their existing work to your account.
              </p>
              <p className="text-lg text-muted-foreground leading-relaxed mb-8">
                Ask a worker for their project code. Enter it once. Their verified history, GPS records, and reports are immediately visible in your dashboard.
              </p>
              <div className="space-y-3">
                {[
                  { icon: <Smartphone className="w-5 h-5" />, text: "Workers sign up and start independently — free" },
                  { icon: <Share2 className="w-5 h-5" />, text: "Worker shares their project code: FP-XXXX" },
                  { icon: <Key className="w-5 h-5" />, text: "You enter the code — project links to your org account" },
                  { icon: <TrendingUp className="w-5 h-5" />, text: "Full history, live feed, and reports now in your dashboard" },
                ].map((item, i) => (
                  <div key={i} className="flex items-center gap-3 text-base">
                    <div className="w-10 h-10 border border-border flex items-center justify-center shrink-0 text-muted-foreground">{item.icon}</div>
                    <span className="text-muted-foreground">{item.text}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="relative">
              <ClaimCodeFlow step={claimStep} />
            </div>
          </div>
        </div>
      </section>

      {/* ── BEFORE / AFTER — BIGGER FONTS ── */}
      <section className="py-20 sm:py-28 border-b bg-primary text-primary-foreground">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="text-center mb-12">
            <h2 className="text-4xl sm:text-5xl font-bold uppercase tracking-tight mb-3">Replace the Old Way</h2>
            <p className="opacity-60 font-mono text-base uppercase tracking-widest">What you're doing now vs FieldProof</p>
          </div>
          <div className="grid sm:grid-cols-2 gap-0 border border-primary-foreground/20 max-w-4xl mx-auto">
            <div className="p-8 sm:p-12 border-b sm:border-b-0 sm:border-r border-primary-foreground/20">
              <p className="text-sm font-mono uppercase tracking-widest opacity-50 mb-8">The Old Way</p>
              {[
                "WhatsApp groups (1 per painter)",
                "Manual Excel data entry daily",
                "PowerPoint compiled by hand",
                "Physical signature collection",
                "Photos reused — undetectable",
                "Square footage self-reported",
                "Payment delayed by signature chase",
              ].map((item) => (
                <div key={item} className="flex items-center gap-3 py-3 border-b border-primary-foreground/10 last:border-0">
                  <X className="w-4 h-4 shrink-0 opacity-40" />
                  <span className="text-base opacity-70">{item}</span>
                </div>
              ))}
            </div>
            <div className="p-8 sm:p-12">
              <p className="text-sm font-mono uppercase tracking-widest opacity-50 mb-8">With FieldProof</p>
              {[
                "One app, zero groups",
                "Auto-populated from submissions",
                "Auto-generated in one click",
                "Digital signature, instant",
                "SHA-256 hash detects duplicates",
                "Length × Height enforced by app",
                "Digital chain: hours not days",
              ].map((item) => (
                <div key={item} className="flex items-center gap-3 py-3 border-b border-primary-foreground/10 last:border-0">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span className="text-base">{item}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ── FEATURES ── */}
      <section id="features" className="py-20 sm:py-28 border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="mb-12">
            <p className="text-sm font-mono uppercase tracking-widest text-muted-foreground mb-2">Features</p>
            <h2 className="text-4xl sm:text-5xl font-bold uppercase tracking-tight">
              {audience === "worker" ? "Built for the Field" : "Built for Real Oversight"}
            </h2>
          </div>

          {audience === "worker" ? (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {[
                { icon: <Sun className="w-6 h-6" />, title: "Readable in Sunlight", body: "High-contrast black-and-white UI. Designed to be readable under direct East African sun with no squinting." },
                { icon: <Zap className="w-6 h-6" />, title: "No Signal? No Problem", body: "Every submission saves to your phone first. Syncs automatically the moment you get any data connection." },
                { icon: <MapPin className="w-6 h-6" />, title: "GPS on Every Photo", body: "Location and timestamp lock onto every photo. Proof you were there — nobody can dispute it." },
                { icon: <Wallet className="w-6 h-6" />, title: "Track Your Earnings", body: "See your total sq footage, estimated earnings, and weekly progress all in one place." },
                { icon: <Clock className="w-6 h-6" />, title: "Get Paid Faster", body: "Digital Supervisor and Manager approvals replace paper chasing. Shorter approval chain means faster payment to you." },
                { icon: <Lock className="w-6 h-6" />, title: "Your Record is Yours", body: "Once submitted, your entry is immutable. Nobody — not even the admin — can change what you submitted." },
              ].map((f, i) => (
                <div key={i} className="p-8 border border-border hover:border-foreground transition-colors group">
                  <div className="w-12 h-12 border border-border group-hover:bg-primary group-hover:text-primary-foreground group-hover:border-primary transition-all flex items-center justify-center mb-6">{f.icon}</div>
                  <h4 className="font-bold uppercase tracking-widest text-sm mb-3">{f.title}</h4>
                  <p className="text-base text-muted-foreground leading-relaxed">{f.body}</p>
                </div>
              ))}
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {[
                { icon: <LayoutDashboard className="w-6 h-6" />, title: "Live Submission Feed", body: "Every before/after photo appears the moment it uploads. GPS and timestamps visible per entry in real time." },
                { icon: <AlertTriangle className="w-6 h-6" />, title: "Automatic Fraud Flags", body: "Duplicate image hashing, GPS region mismatch, and statistical outlier detection — zero manual review needed." },
                { icon: <BarChartHorizontal className="w-6 h-6" />, title: "Painter Performance", body: "Weekly sq footage, daily rates, flag ratios. Spot top performers and underperformers at a glance." },
                { icon: <FileText className="w-6 h-6" />, title: "One-Click Reports", body: "PDF, Excel, and PowerPoint weekly reports per painter. Before/after pairs auto-arranged. No admin hours." },
                { icon: <CheckCheck className="w-6 h-6" />, title: "Digital Approval Chain", body: "Supervisor approves. Manager signs final. Locked records are your immutable billing proof for the client." },
                { icon: <Users className="w-6 h-6" />, title: "Multi-Tender Support", body: "Manage multiple concurrent tenders across regions. Each tender, region, and painter tracked separately." },
              ].map((f, i) => (
                <div key={i} className="p-8 border border-border hover:border-foreground transition-colors group">
                  <div className="w-12 h-12 border border-border group-hover:bg-primary group-hover:text-primary-foreground group-hover:border-primary transition-all flex items-center justify-center mb-6">{f.icon}</div>
                  <h4 className="font-bold uppercase tracking-widest text-sm mb-3">{f.title}</h4>
                  <p className="text-base text-muted-foreground leading-relaxed">{f.body}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* ── DUAL CTA ── */}
      <section className="py-20 sm:py-28 border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="grid sm:grid-cols-2 gap-0 border border-border">
            <div className="p-8 sm:p-12 border-b sm:border-b-0 sm:border-r border-border">
              <div className="w-12 h-12 bg-primary text-primary-foreground flex items-center justify-center mb-6"><Smartphone className="w-6 h-6" /></div>
              <h3 className="text-2xl sm:text-3xl font-bold uppercase tracking-tight mb-3">For Field Workers</h3>
              <p className="text-base text-muted-foreground leading-relaxed mb-6">Free to use. No boss approval needed. Sign up in 30 seconds and start submitting verified work today.</p>
              <div className="text-4xl font-bold font-mono mb-1">Free</div>
              <p className="text-sm font-mono uppercase tracking-widest text-muted-foreground mb-8">Forever, for individual workers</p>
              <Button className="w-full rounded-none h-14 font-mono uppercase tracking-widest text-base" onClick={() => navigate("/login")}>
                Create Free Account <ArrowRight className="w-5 h-5 ml-1" />
              </Button>
            </div>
            <div className="p-8 sm:p-12">
              <div className="w-12 h-12 bg-primary text-primary-foreground flex items-center justify-center mb-6"><LayoutDashboard className="w-6 h-6" /></div>
              <h3 className="text-2xl sm:text-3xl font-bold uppercase tracking-tight mb-3">For Organisations</h3>
              <p className="text-base text-muted-foreground leading-relaxed mb-6">Your workers are already using FieldProof independently. Enter a claim code to link their work to your org dashboard.</p>
              <div className="text-4xl font-bold font-mono mb-1">Claim Code</div>
              <p className="text-sm font-mono uppercase tracking-widest text-muted-foreground mb-8">Enter a worker's FP-XXXX code to start</p>
              <Button variant="outline" className="w-full rounded-none h-14 font-mono uppercase tracking-widest text-base border-2" onClick={() => navigate("/login")}>
                Enter Claim Code <ArrowRight className="w-5 h-5 ml-1" />
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* ── FOOTER ── */}
      <footer className="py-10 border-t">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
          <div className="flex items-center">
            <Wordmark className="h-7" />
          </div>
          <div className="flex flex-wrap gap-x-8 gap-y-3 text-sm font-mono uppercase tracking-widest text-muted-foreground">
            <a href="mailto:support@fieldproof.com" className="hover:text-foreground transition-colors">Support</a>
            <a href="/login" className="hover:text-foreground transition-colors">Admin Login</a>
            <a href="https://status.supabase.com/" target="_blank" rel="noreferrer" className="hover:text-foreground transition-colors">System Status</a>
            <Link to="/privacy" className="hover:text-foreground transition-colors">Privacy Policy</Link>
            <Link to="/delete-account" className="hover:text-foreground transition-colors">Delete Account</Link>
          </div>
          <p className="text-sm font-mono uppercase tracking-widest text-muted-foreground">© {currentYear} FieldProof</p>
        </div>
      </footer>
    </div>
  );
};

/* ── WORKER PHONE MOCKUP ── */
const WorkerPhoneMockup = () => {
  const [step, setStep] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setStep((s) => (s + 1) % 3), 2600);
    return () => clearInterval(t);
  }, []);

  return (
    <div className="relative w-[280px] sm:w-[300px]">
      <div className="border-2 border-foreground bg-background shadow-2xl" style={{ borderRadius: "24px", padding: "12px" }}>
        <div className="flex justify-between items-center px-2 py-1 mb-3">
          <span className="text-xs font-mono opacity-40">09:41</span>
          <div className="flex gap-1 items-end">
            {[3, 2, 3].map((h, i) => <div key={i} className="w-1 bg-foreground opacity-40" style={{ height: `${h * 3}px`, borderRadius: "1px" }} />)}
          </div>
        </div>
        <div className="bg-muted/30 overflow-hidden" style={{ borderRadius: "16px", minHeight: "480px" }}>
          <div className="bg-primary text-primary-foreground p-4">
            <div className="flex items-center gap-2 mb-1">
              <Shield className="w-3 h-3" />
              <span className="text-xs font-mono uppercase tracking-widest opacity-70">FieldProof</span>
            </div>
            <div className="text-sm font-bold uppercase tracking-tight">New Entry</div>
            <div className="flex gap-2 mt-3">
              {["Before", "Details", "After"].map((label, i) => (
                <div key={i} className={`flex-1 h-1.5 rounded-full transition-all duration-500 ${i <= step ? "bg-primary-foreground" : "bg-primary-foreground/30"}`} />
              ))}
            </div>
          </div>
          <div className="p-4">
            {step === 0 && (
              <div>
                <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-3">Step 1 — Before Photo</p>
                <div className="bg-muted border-2 border-dashed border-border flex items-center justify-center mb-3" style={{ height: "140px", borderRadius: "8px" }}>
                  <div className="text-center">
                    <Camera className="w-8 h-8 mx-auto mb-2 text-muted-foreground" />
                    <p className="text-xs font-mono text-muted-foreground">Camera active</p>
                  </div>
                </div>
                <div className="flex items-center gap-2 bg-green-50 border border-green-200 p-2.5 mb-2" style={{ borderRadius: "6px" }}>
                  <MapPin className="w-3.5 h-3.5 text-green-600 shrink-0" />
                  <span className="text-xs font-mono text-green-700">GPS locked: -1.2921, 36.8219</span>
                </div>
                <div className="flex items-center gap-2 bg-muted p-2.5" style={{ borderRadius: "6px" }}>
                  <Clock className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                  <span className="text-xs font-mono text-muted-foreground">22 Mar {currentYear}, 09:41</span>
                </div>
              </div>
            )}
            {step === 1 && (
              <div>
                <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-3">Step 2 — Shop Details</p>
                <div className="space-y-3">
                  {[{ label: "Shop Name", val: "Mama Njeri General" }, { label: "Owner Phone", val: "0712 345 678" }].map((f) => (
                    <div key={f.label}>
                      <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-1">{f.label}</p>
                      <div className="border border-border p-2.5 text-sm font-mono bg-background" style={{ borderRadius: "4px" }}>{f.val}</div>
                    </div>
                  ))}
                  <div className="grid grid-cols-2 gap-2">
                    {[{ l: "Length (ft)", v: "20" }, { l: "Height (ft)", v: "12" }].map((f) => (
                      <div key={f.l}>
                        <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-1">{f.l}</p>
                        <div className="border border-border p-2.5 text-sm font-mono text-center bg-background" style={{ borderRadius: "4px" }}>{f.v}</div>
                      </div>
                    ))}
                  </div>
                  <div className="bg-primary text-primary-foreground p-3 flex justify-between items-center" style={{ borderRadius: "6px" }}>
                    <span className="text-xs font-mono uppercase tracking-widest">Area</span>
                    <span className="text-xl font-bold font-mono">240 ft²</span>
                  </div>
                </div>
              </div>
            )}
            {step === 2 && (
              <div>
                <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-3">Step 3 — After Photo</p>
                <div className="bg-green-50 border border-green-200 flex items-center justify-center mb-3" style={{ height: "120px", borderRadius: "8px" }}>
                  <div className="text-center">
                    <CheckCircle2 className="w-8 h-8 mx-auto mb-1 text-green-600" />
                    <p className="text-xs font-mono text-green-700">Photo captured</p>
                  </div>
                </div>
                <div className="bg-muted p-3 mb-3" style={{ borderRadius: "6px" }}>
                  <p className="text-xs font-mono text-muted-foreground">Entry #7 — Mama Njeri General</p>
                  <p className="text-xs font-mono text-muted-foreground mt-1">240 ft² · GPS locked · 09:41</p>
                </div>
                <div className="bg-primary text-primary-foreground p-3 text-center text-sm font-bold font-mono uppercase tracking-widest" style={{ borderRadius: "6px" }}>
                  ✓ Submitted
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
      <div className="absolute -bottom-4 -right-4 bg-green-500 text-white px-3 py-1.5 text-xs font-mono uppercase tracking-widest shadow-lg" style={{ borderRadius: "20px" }}>
        GPS Verified
      </div>
    </div>
  );
};

/* ── REPORT MOCKUP ── */
const ReportMockup = () => (
  <div className="w-full max-w-md border-2 border-foreground bg-background shadow-2xl" style={{ borderRadius: "12px", overflow: "hidden" }}>
    {/* Report header */}
    <div className="bg-primary text-primary-foreground p-5">
      <div className="flex items-center justify-between mb-1">
        <div className="flex items-center gap-2">
          <Shield className="w-4 h-4" />
          <span className="text-xs font-mono uppercase tracking-widest opacity-80">FieldProof</span>
        </div>
        <span className="text-xs font-mono opacity-60">Week 12 · {currentYear}</span>
      </div>
      <div className="text-base font-bold uppercase tracking-tight">James Mwangi — Weekly Report</div>
      <div className="text-xs font-mono opacity-60 mt-1">Nairobi Central · 17–22 Mar {currentYear}</div>
    </div>

    {/* Totals row */}
    <div className="grid grid-cols-3 divide-x border-b border-border">
      {[{ v: "12", l: "Shops" }, { v: "2,340", l: "Sq Ft" }, { v: "KSh 42,120", l: "Claimable" }].map((s) => (
        <div key={s.l} className="p-3 text-center">
          <div className="text-lg font-bold font-mono">{s.v}</div>
          <div className="text-xs font-mono text-muted-foreground uppercase tracking-widest">{s.l}</div>
        </div>
      ))}
    </div>

    {/* Before / After pairs */}
    <div className="p-4">
      <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-3">Before / After — Entry #1</p>
      <div className="grid grid-cols-2 gap-2 mb-3">
        <div className="border border-border bg-muted flex items-center justify-center" style={{ height: "80px", borderRadius: "6px" }}>
          <div className="text-center">
            <Camera className="w-5 h-5 mx-auto mb-1 text-muted-foreground" />
            <p className="text-xs font-mono text-muted-foreground">Before</p>
          </div>
        </div>
        <div className="border border-green-300 bg-green-50 flex items-center justify-center" style={{ height: "80px", borderRadius: "6px" }}>
          <div className="text-center">
            <CheckCircle2 className="w-5 h-5 mx-auto mb-1 text-green-600" />
            <p className="text-xs font-mono text-green-700">After</p>
          </div>
        </div>
      </div>
      <div className="bg-muted p-2.5 mb-4" style={{ borderRadius: "6px" }}>
        <p className="text-xs font-mono text-muted-foreground">Mama Njeri General Store · 240 ft²</p>
        <p className="text-xs font-mono text-muted-foreground">-1.2921, 36.8219 · 09:41, 18 Mar</p>
      </div>

      {/* Approval blocks */}
      <div className="grid grid-cols-2 gap-2">
        <div className="border-2 border-primary p-3" style={{ borderRadius: "6px" }}>
          <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-1">Supervisor Approval</p>
          <div className="flex items-center gap-1.5">
            <Stamp className="w-4 h-4 text-primary" />
            <span className="text-xs font-bold font-mono">J. Kamau</span>
          </div>
          <p className="text-xs font-mono text-muted-foreground mt-1">19 Mar · Signed</p>
        </div>
        <div className="border border-border p-3 bg-muted/30" style={{ borderRadius: "6px" }}>
          <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-1">Manager Approval</p>
          <div className="flex items-center gap-1.5">
            <Clock className="w-4 h-4 text-muted-foreground" />
            <span className="text-xs font-mono text-muted-foreground">Pending</span>
          </div>
        </div>
      </div>
    </div>

    <div className="border-t border-border p-4">
      <div className="flex gap-2">
        {["PDF", "Excel", "PPTX"].map((fmt) => (
          <div key={fmt} className="flex-1 border border-border p-2 text-center text-xs font-mono uppercase tracking-widest text-muted-foreground hover:bg-muted cursor-pointer transition-colors" style={{ borderRadius: "4px" }}>
            {fmt}
          </div>
        ))}
      </div>
    </div>
  </div>
);

/* ── FRAUD DASHBOARD MOCKUP (org view) ── */
const FraudDashboardMockup = () => (
  <div className="w-full max-w-md border-2 border-foreground bg-background shadow-2xl" style={{ borderRadius: "12px", overflow: "hidden" }}>
    <div className="bg-primary text-primary-foreground p-4 flex items-center justify-between">
      <div className="flex items-center gap-2">
        <Shield className="w-4 h-4" />
        <span className="text-xs font-mono uppercase tracking-widest opacity-80">Fraud & Integrity</span>
      </div>
      <span className="text-xs font-mono opacity-60">3 flags today</span>
    </div>
    <div className="p-4 space-y-3">
      {[
        { type: "Duplicate Image", painter: "Mwangi K.", detail: "After photo hash matches Entry #34 from 14 Mar", color: "red" },
        { type: "Dimension Outlier", painter: "Achieng R.", detail: "427 ft² vs 185 ft² avg — 2.8 std deviations above mean", color: "amber" },
        { type: "GPS Mismatch", painter: "Njoroge P.", detail: "Photo taken in Machakos, assigned region is Mombasa", color: "amber" },
      ].map((flag, i) => (
        <div key={i} className={`border p-3.5 ${flag.color === "red" ? "border-red-200 bg-red-50" : "border-amber-200 bg-amber-50"}`} style={{ borderRadius: "8px" }}>
          <div className="flex items-start justify-between mb-1">
            <span className={`text-xs font-bold font-mono uppercase tracking-widest ${flag.color === "red" ? "text-red-700" : "text-amber-700"}`}>{flag.type}</span>
            <AlertTriangle className={`w-3.5 h-3.5 shrink-0 ${flag.color === "red" ? "text-red-500" : "text-amber-500"}`} />
          </div>
          <p className="text-sm font-bold mb-0.5">{flag.painter}</p>
          <p className={`text-xs font-mono ${flag.color === "red" ? "text-red-600" : "text-amber-600"}`}>{flag.detail}</p>
          <div className="flex gap-2 mt-2.5">
            <div className="px-2.5 py-1 bg-foreground text-background text-xs font-mono uppercase tracking-wider cursor-pointer" style={{ borderRadius: "4px" }}>Review</div>
            <div className="px-2.5 py-1 border border-border text-xs font-mono uppercase tracking-wider cursor-pointer text-muted-foreground" style={{ borderRadius: "4px" }}>Dismiss</div>
          </div>
        </div>
      ))}
    </div>
  </div>
);

/* ── ORG DASHBOARD MOCKUP (hero, org view) ── */
const OrgDashboardMockup = () => (
  <div className="w-full max-w-md border-2 border-foreground bg-background shadow-2xl" style={{ borderRadius: "12px", overflow: "hidden" }}>
    <div className="bg-primary text-primary-foreground p-4 flex items-center justify-between">
      <div className="flex items-center gap-2">
        <Shield className="w-4 h-4" />
        <span className="text-xs font-mono uppercase tracking-widest opacity-80">Org Dashboard</span>
      </div>
      <span className="text-xs font-mono opacity-60">Live</span>
    </div>
    <div className="grid grid-cols-3 divide-x border-b border-border">
      {[{ v: "847", l: "Sq Ft Today" }, { v: "12", l: "Submissions" }, { v: "2", l: "Flags" }].map((s) => (
        <div key={s.l} className="p-3 text-center">
          <div className="text-xl font-bold font-mono">{s.v}</div>
          <div className="text-xs font-mono text-muted-foreground uppercase tracking-widest">{s.l}</div>
        </div>
      ))}
    </div>
    <div className="p-4">
      <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-3">Active Painters Today</p>
      {[
        { name: "James M.", region: "Mombasa", sqft: 240, flag: false },
        { name: "Achieng R.", region: "Kisumu", sqft: 180, flag: false },
        { name: "Mwangi K.", region: "Nairobi", sqft: 427, flag: true },
      ].map((p) => (
        <div key={p.name} className={`flex items-center justify-between p-3 mb-2 border ${p.flag ? "border-amber-300 bg-amber-50" : "border-border bg-muted/20"}`} style={{ borderRadius: "6px" }}>
          <div>
            <p className="text-sm font-bold">{p.name}</p>
            <p className="text-xs font-mono text-muted-foreground">{p.region} · {p.sqft} ft²</p>
          </div>
          <div className={`text-xs font-mono px-2.5 py-1 uppercase tracking-widest ${p.flag ? "bg-amber-200 text-amber-800" : "bg-green-100 text-green-700"}`} style={{ borderRadius: "4px" }}>
            {p.flag ? "⚠ Flagged" : "✓ Synced"}
          </div>
        </div>
      ))}
    </div>
    <div className="border-t border-border mx-4 mb-4 pt-3">
      <div className="flex items-start gap-2 bg-amber-50 border border-amber-200 p-3" style={{ borderRadius: "6px" }}>
        <AlertTriangle className="w-3.5 h-3.5 text-amber-600 mt-0.5 shrink-0" />
        <div>
          <p className="text-xs font-bold text-amber-800">Outlier Detected</p>
          <p className="text-xs font-mono text-amber-700">Mwangi K. — 427 ft² vs 185 ft² avg. Review required.</p>
        </div>
      </div>
    </div>
  </div>
);

/* ── CLAIM CODE FLOW ── */
const ClaimCodeFlow = ({ step }: { step: number }) => {
  const steps = [
    {
      label: "Worker taps 'Share with Manager'",
      ui: (
        <div className="border-2 border-foreground bg-background p-5" style={{ borderRadius: "16px", width: "280px" }}>
          <div className="flex items-center gap-2 mb-5">
            <div className="w-6 h-6 bg-primary text-primary-foreground flex items-center justify-center" style={{ borderRadius: "6px" }}><Smartphone className="w-3 h-3" /></div>
            <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Worker App</span>
          </div>
          <div className="bg-muted p-4 mb-3" style={{ borderRadius: "8px" }}>
            <p className="text-sm font-bold mb-1">Airtel Nairobi Central</p>
            <p className="text-xs font-mono text-muted-foreground mb-3">12 entries · 2,340 ft²</p>
            <div className="bg-primary text-primary-foreground p-2.5 text-center text-xs font-mono uppercase tracking-widest" style={{ borderRadius: "6px" }}>
              Share with Manager →
            </div>
          </div>
          <p className="text-xs font-mono text-muted-foreground text-center">In the project menu — one tap</p>
        </div>
      )
    },
    {
      label: "Code generated",
      ui: (
        <div className="border-2 border-foreground bg-background p-5" style={{ borderRadius: "16px", width: "280px" }}>
          <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-4">Project Claim Code</p>
          <div className="border-4 border-primary p-6 text-center mb-4">
            <div className="text-5xl font-black font-mono tracking-widest">FP-7291</div>
          </div>
          <p className="text-xs font-mono text-muted-foreground text-center mb-4">Share this with your supervisor to link your verified work to their dashboard</p>
          <div className="flex gap-2">
            <div className="flex-1 border border-border p-2.5 text-center text-xs font-mono uppercase tracking-wider text-muted-foreground" style={{ borderRadius: "4px" }}>Copy</div>
            <div className="flex-1 bg-primary text-primary-foreground p-2.5 text-center text-xs font-mono uppercase tracking-wider" style={{ borderRadius: "4px" }}>WhatsApp</div>
          </div>
        </div>
      )
    },
    {
      label: "Manager enters the code",
      ui: (
        <div className="border-2 border-foreground bg-background p-5" style={{ borderRadius: "16px", width: "280px" }}>
          <div className="bg-green-50 border border-green-200 p-3 mb-4" style={{ borderRadius: "8px" }}>
            <p className="text-xs font-mono text-green-700">WhatsApp from James:</p>
            <p className="text-sm font-bold text-green-800 mt-1">"My code is FP-7291"</p>
          </div>
          <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-2">Enter Claim Code</p>
          <div className="border-2 border-primary p-3.5 text-center text-2xl font-bold font-mono tracking-widest mb-3">FP-7291</div>
          <div className="bg-primary text-primary-foreground p-3 text-center text-xs font-mono uppercase tracking-widest" style={{ borderRadius: "6px" }}>
            Link to My Dashboard →
          </div>
        </div>
      )
    },
    {
      label: "Project linked instantly",
      ui: (
        <div className="border-2 border-foreground bg-background p-5" style={{ borderRadius: "16px", width: "280px" }}>
          <div className="flex items-center gap-2 mb-5">
            <CheckCircle2 className="w-5 h-5 text-green-600" />
            <span className="text-sm font-bold">Project Linked</span>
          </div>
          <div className="border border-border p-3 mb-3" style={{ borderRadius: "8px" }}>
            <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-1">James Mwangi</p>
            <p className="text-sm font-bold mb-2">Airtel Nairobi Central</p>
            <div className="space-y-1">
              {["12 shops · 2,340 ft² verified", "GPS records: all clean", "Ready for supervisor approval"].map((l) => (
                <div key={l} className="flex items-center gap-1.5 text-xs font-mono text-muted-foreground">
                  <div className="w-1.5 h-1.5 bg-green-500 rounded-full shrink-0" />
                  {l}
                </div>
              ))}
            </div>
          </div>
          <div className="bg-primary text-primary-foreground p-2.5 text-center text-xs font-mono uppercase tracking-widest" style={{ borderRadius: "6px" }}>
            View Full Dashboard
          </div>
        </div>
      )
    }
  ];

  return (
    <div className="flex flex-col items-center">
      <div className="flex gap-2 mb-8">
        {steps.map((_, i) => (
          <div key={i} className={`h-1.5 transition-all duration-500 rounded-full ${i === step ? "w-8 bg-foreground" : "w-4 bg-border"}`} />
        ))}
      </div>
      <div>{steps[step].ui}</div>
      <p className="mt-5 text-sm font-mono uppercase tracking-widest text-muted-foreground text-center">
        Step {step + 1}/4 — {steps[step].label}
      </p>
    </div>
  );
};

export default LandingPage;
