import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Mail, ArrowLeft, Loader2, CheckCircle } from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";

const CheckEmail = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const email = searchParams.get("email") || "";
  const [resending, setResending] = useState(false);
  const [resent, setResent] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [verified, setVerified] = useState(false);

  useEffect(() => {
    const checkVerified = async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      // email_confirmed_at is the correct Supabase field — email_verified does
      // not exist on the User type and always returns undefined.
      if (session?.user?.email_confirmed_at) {
        setVerified(true);
      }
    };
    checkVerified();
  }, []);

  const handleResend = async () => {
    if (!email) return;

    setResending(true);
    try {
      const { error } = await supabase.auth.resend({
        type: "signup",
        email: email,
      });

      if (error) throw error;
      setResent(true);
    } catch (error) {
      alert((error as { message?: string })?.message ?? "Failed to resend email");
    } finally {
      setResending(false);
    }
  };

  if (verified) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-primary px-4">
        <Card className="w-full max-w-sm border-0 shadow-2xl animate-in fade-in zoom-in duration-300">
          <CardHeader className="text-center space-y-3 pb-2">
            <div className="mx-auto w-16 h-16 bg-green-50 text-green-600 rounded-full flex items-center justify-center shadow-inner">
              <CheckCircle className="w-8 h-8" />
            </div>
            <CardTitle className="text-2xl font-bold text-slate-900">
              Email Verified!
            </CardTitle>
            <CardDescription className="text-base text-slate-600">
              Your email has been confirmed. You can now log in.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button className="w-full h-12" onClick={() => navigate("/login")}>
              Go to Login
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-primary px-4">
      <Card className="w-full max-w-sm border-0 shadow-2xl animate-in fade-in zoom-in duration-300">
        <CardHeader className="text-center space-y-3 pb-2">
          <div className="mx-auto w-16 h-16 bg-blue-50 text-primary rounded-full flex items-center justify-center shadow-inner">
            <Mail className="w-8 h-8" />
          </div>
          <CardTitle className="text-2xl font-bold text-slate-900">
            Check your email
          </CardTitle>
          <CardDescription className="text-base text-slate-600">
            We've sent a verification link to your email address. Please click
            it to activate your account.
          </CardDescription>
          {email && (
            <p className="text-sm text-slate-500 mt-2">
              Sent to: <span className="font-medium">{email}</span>
            </p>
          )}
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="bg-slate-50 p-4 rounded-xl text-sm text-slate-500 text-center leading-relaxed">
            Can't find it? Check your spam folder or try again in a few minutes.
          </div>

          {email && (
            <Button
              variant="outline"
              className="w-full h-12"
              onClick={handleResend}
              disabled={resending}
            >
              {resending ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Sending...
                </>
              ) : resent ? (
                <>
                  <CheckCircle className="w-4 h-4 mr-2" />
                  Email sent!
                </>
              ) : (
                "Resend verification email"
              )}
            </Button>
          )}

          <Button
            variant="ghost"
            className="w-full h-12 text-slate-600 hover:text-primary transition-colors"
            onClick={() => navigate("/login")}
          >
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back to login
          </Button>
        </CardContent>
      </Card>
    </div>
  );
};

export default CheckEmail;
