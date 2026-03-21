import { useNavigate } from "react-router-dom";
import { Shield, MapPin, FileText, Zap, ChevronRight, CheckCircle2, Lock, Smartphone, BarChart3 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";

const LandingPage = () => {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-background font-sans selection:bg-primary selection:text-primary-foreground">
      {/* Navigation */}
      <nav className="border-b bg-background/80 backdrop-blur-md sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-primary flex items-center justify-center rounded-lg">
              <Shield className="w-5 h-5 text-primary-foreground" />
            </div>
            <span className="font-bold text-xl tracking-tight uppercase">Field-Proof</span>
          </div>
          <div className="flex items-center gap-4">
            <Button variant="ghost" onClick={() => navigate("/login")} className="hidden sm:inline-flex">
              Sign In
            </Button>
            <Button onClick={() => navigate("/login")}>
              Get Started
            </Button>
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <header className="relative overflow-hidden pt-16 pb-24 sm:pt-24 sm:pb-32 border-b">
        {/* Background Grid Pattern */}
        <div className="absolute inset-0 -z-10 bg-[linear-gradient(to_right,#80808012_1px,transparent_1px),linear-gradient(to_bottom,#80808012_1px,transparent_1px)] bg-[size:40px_40px]"></div>
        
        <div className="max-w-7xl mx-auto px-4">
          <div className="max-w-3xl">
            <Badge variant="outline" className="mb-6 border-primary/20 bg-primary/5 text-primary py-1 px-3 rounded-full font-mono">
              v1.0 - Trust-as-a-Service
            </Badge>
            <h1 className="text-5xl sm:text-7xl font-bold tracking-tight mb-8 uppercase leading-[0.9]">
              Immutable <br />
              <span className="text-muted-foreground">Proof-of-Work</span>
            </h1>
            <p className="text-xl text-muted-foreground mb-10 max-w-2xl leading-relaxed">
              Field-Proof bridges the trust gap between off-site management and on-site operations through mandatory GPS-verified evidence and automated governance.
            </p>
            <div className="flex flex-col sm:flex-row gap-4">
              <Button size="lg" className="h-14 px-8 text-lg rounded-none" onClick={() => navigate("/login")}>
                Initialize Platform <ChevronRight className="ml-2 w-5 h-5" />
              </Button>
              <Button size="lg" variant="outline" className="h-14 px-8 text-lg rounded-none bg-transparent" onClick={() => navigate("/login")}>
                View Technical Specs
              </Button>
            </div>
          </div>
        </div>
      </header>

      {/* Trust Pillars */}
      <section className="py-24 border-b">
        <div className="max-w-7xl mx-auto px-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-12">
            <div className="space-y-4">
              <div className="w-12 h-12 border-2 border-primary flex items-center justify-center mb-6">
                <MapPin className="w-6 h-6" />
              </div>
              <h3 className="text-xl font-bold uppercase tracking-tight">GPS Integrity</h3>
              <p className="text-muted-foreground font-mono text-sm uppercase leading-relaxed">
                Mandatory coordinate tagging for all photo submissions. Built-in geofencing ensures work is performed exactly where it was authorized.
              </p>
            </div>
            <div className="space-y-4">
              <div className="w-12 h-12 border-2 border-primary flex items-center justify-center mb-6">
                <Shield className="w-6 h-6" />
              </div>
              <h3 className="text-xl font-bold uppercase tracking-tight">Fraud Detection</h3>
              <p className="text-muted-foreground font-mono text-sm uppercase leading-relaxed">
                Automated flagging engine detects suspicious entries, EXIF manipulation, and time-stamping discrepancies in real-time.
              </p>
            </div>
            <div className="space-y-4">
              <div className="w-12 h-12 border-2 border-primary flex items-center justify-center mb-6">
                <FileText className="w-6 h-6" />
              </div>
              <h3 className="text-xl font-bold uppercase tracking-tight">Instant Audits</h3>
              <p className="text-muted-foreground font-mono text-sm uppercase leading-relaxed">
                One-click report generation. Professional PDF, PPTX, and DOCX summaries delivered instantly to regional stakeholders.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Technical Capabilities */}
      <section className="py-24 bg-primary text-primary-foreground">
        <div className="max-w-7xl mx-auto px-4">
          <div className="flex flex-col lg:flex-row gap-16 items-center">
            <div className="flex-1 space-y-8">
              <h2 className="text-4xl font-bold uppercase tracking-tighter leading-none">
                Built for the <br />
                <span className="opacity-50">Field Environment</span>
              </h2>
              <p className="text-lg opacity-80 leading-relaxed max-w-xl">
                Standard management tools fail in the field. Field-Proof is engineered for reliability under real-world constraints.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                {[
                  { icon: <Zap className="w-5 h-5" />, title: "Offline-First", desc: "Background sync handles 3G/EDGE drops." },
                  { icon: <Smartphone className="w-5 h-5" />, title: "Native Mobile", desc: "Optimized for Android deployment." },
                  { icon: <Lock className="w-5 h-5" />, title: "Hardened RLS", desc: "Row-Level Security for enterprise data." },
                  { icon: <BarChart3 className="w-5 h-5" />, title: "Admin Insights", desc: "Deep hierarchy for Manager and Supervisor roles." },
                ].map((item, i) => (
                  <div key={i} className="flex gap-4 p-4 border border-primary-foreground/20">
                    <div className="mt-1">{item.icon}</div>
                    <div>
                      <h4 className="font-bold uppercase text-sm tracking-wide">{item.title}</h4>
                      <p className="text-xs opacity-60 font-mono mt-1 uppercase">{item.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div className="flex-1 w-full max-w-md">
              <Card className="bg-background text-foreground rounded-none border-0 shadow-2xl">
                <CardContent className="p-8 space-y-6">
                  <div className="flex items-center gap-3 mb-4">
                    <CheckCircle2 className="w-6 h-6 text-green-600" />
                    <span className="font-bold uppercase tracking-widest text-sm">Submission Protocol</span>
                  </div>
                  <div className="space-y-4">
                    <div className="h-2 bg-muted w-full rounded-full overflow-hidden">
                      <div className="h-full bg-primary w-2/3"></div>
                    </div>
                    {[
                      "Initialize GPS Geofence",
                      "Capture Before Photo (EXIF Logged)",
                      "Execute Site Branding",
                      "Capture After Photo (GPS Match)",
                      "Generate Daily DOCX Log"
                    ].map((step, i) => (
                      <div key={i} className="flex items-center gap-3 text-sm">
                        <div className={`w-2 h-2 rounded-full ${i < 3 ? 'bg-primary' : 'bg-muted'}`}></div>
                        <span className={i < 3 ? 'font-medium' : 'text-muted-foreground'}>{step}</span>
                      </div>
                    ))}
                  </div>
                  <Button className="w-full h-12 rounded-none mt-4" onClick={() => navigate("/login")}>
                    Enter Control Panel
                  </Button>
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="py-12 border-t">
        <div className="max-w-7xl mx-auto px-4 flex flex-col md:flex-row justify-between items-center gap-8">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 bg-primary flex items-center justify-center rounded">
              <Shield className="w-4 h-4 text-primary-foreground" />
            </div>
            <span className="font-bold tracking-tight uppercase text-sm">Field-Proof 🛡️</span>
          </div>
          <div className="flex gap-8 text-xs font-mono uppercase text-muted-foreground">
            <a href="#" className="hover:text-primary transition-colors">Documentation</a>
            <a href="#" className="hover:text-primary transition-colors">Infrastructure</a>
            <a href="#" className="hover:text-primary transition-colors">Audit Logs</a>
            <a href="#" className="hover:text-primary transition-colors">Privacy</a>
          </div>
          <p className="text-[10px] font-mono uppercase text-muted-foreground">
            © 2026 FIELD-PROOF AUDIT SYSTEMS. ALL RIGHTS RESERVED.
          </p>
        </div>
      </footer>
    </div>
  );
};

export default LandingPage;
