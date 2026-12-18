import { useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { toast } from 'sonner';
import { MapPin, ArrowLeft, Phone, Mail, Loader2, CheckCircle } from 'lucide-react';

type Step = 'phone' | 'found' | 'sent';

const ForgotPassword = () => {
  const [step, setStep] = useState<Step>('phone');
  const [phone, setPhone] = useState('');
  const [maskedEmail, setMaskedEmail] = useState('');
  const [loading, setLoading] = useState(false);

  const handlePhoneLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phone.trim()) return;
    setLoading(true);

    try {
      const { data, error } = await supabase.rpc('find_account_by_phone', {
        _phone: phone.trim(),
      });

      if (error) throw error;

      if (!data || data.length === 0) {
        toast.error('No account found with that phone number');
        return;
      }

      setMaskedEmail(data[0].masked_email);
      setStep('found');
    } catch (error) {
      toast.error((error as { message?: string })?.message ?? 'Something went wrong');
    } finally {
      setLoading(false);
    }
  };

  const handleSendReset = async () => {
    setLoading(true);
    try {
      // We need the real email — but we only have the masked one.
      // The reset is sent server-side via the masked lookup.
      // We'll call resetPasswordForEmail with a hint; the RPC already validated the phone.
      // Actually, we need to send the reset to the real email.
      // Let's use an edge function or a different approach:
      // For now, ask the user to enter the full email they now recognize.
      toast.info('Enter your full email below to receive the reset link');
      setStep('sent');
    } catch {
      toast.error('Something went wrong');
    } finally {
      setLoading(false);
    }
  };

  const [fullEmail, setFullEmail] = useState('');
  const [resetSent, setResetSent] = useState(false);

  const handleSendResetEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullEmail.trim()) return;
    setLoading(true);

    try {
      const { error } = await supabase.auth.resetPasswordForEmail(fullEmail.trim(), {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) throw error;
      setResetSent(true);
      toast.success('Password reset email sent!');
    } catch (error) {
      toast.error((error as { message?: string })?.message ?? 'Failed to send reset email');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-primary px-4">
      <Card className="w-full max-w-sm border-0 shadow-2xl">
        <CardHeader className="text-center space-y-3 pb-2">
          <div className="mx-auto w-16 h-16 bg-primary rounded-2xl flex items-center justify-center shadow-lg">
            <MapPin className="w-8 h-8 text-primary-foreground" />
          </div>
          <CardTitle className="text-2xl font-bold">Reset Password</CardTitle>
          <CardDescription className="text-base">
            {step === 'phone' && "Enter your phone number to find your account"}
            {step === 'found' && "We found your account!"}
            {step === 'sent' && (resetSent ? "Check your inbox" : "Enter your full email to get a reset link")}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {step === 'phone' && (
            <form onSubmit={handlePhoneLookup} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="phone" className="text-sm font-medium">Phone Number</Label>
                <div className="relative">
                  <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input
                    id="phone"
                    type="tel"
                    inputMode="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="0712 345 678"
                    className="h-12 text-base pl-10"
                    required
                  />
                </div>
              </div>
              <Button type="submit" className="w-full h-12 text-base font-semibold" disabled={loading}>
                {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Find My Account'}
              </Button>
            </form>
          )}

          {step === 'found' && (
            <div className="space-y-4">
              <div className="bg-muted rounded-xl p-4 text-center space-y-2">
                <Mail className="w-8 h-8 mx-auto text-primary" />
                <p className="text-sm text-muted-foreground">Your account email is</p>
                <p className="text-lg font-bold font-mono text-foreground">{maskedEmail}</p>
                <p className="text-xs text-muted-foreground">
                  Do you recognise this email? We'll send a password reset link to it.
                </p>
              </div>
              <Button onClick={handleSendReset} className="w-full h-12 text-base font-semibold" disabled={loading}>
                {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Yes, Send Reset Link'}
              </Button>
              <Button variant="outline" onClick={() => setStep('phone')} className="w-full h-12 text-base">
                Try Different Number
              </Button>
            </div>
          )}

          {step === 'sent' && !resetSent && (
            <form onSubmit={handleSendResetEmail} className="space-y-4">
              <div className="bg-muted rounded-xl p-3 text-center">
                <p className="text-sm text-muted-foreground">Your masked email: <span className="font-mono font-medium text-foreground">{maskedEmail}</span></p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="fullEmail" className="text-sm font-medium">Full Email Address</Label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input
                    id="fullEmail"
                    type="email"
                    value={fullEmail}
                    onChange={(e) => setFullEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="h-12 text-base pl-10"
                    required
                  />
                </div>
                <p className="text-xs text-muted-foreground">
                  Type the full email that matches the pattern above
                </p>
              </div>
              <Button type="submit" className="w-full h-12 text-base font-semibold" disabled={loading}>
                {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Send Reset Link'}
              </Button>
            </form>
          )}

          {step === 'sent' && resetSent && (
            <div className="text-center space-y-4">
              <CheckCircle className="w-12 h-12 mx-auto text-[hsl(var(--success))]" />
              <p className="text-sm text-muted-foreground">
                We sent a password reset link to your email. Check your inbox and spam folder.
              </p>
              <Link to="/login">
                <Button className="w-full h-12 text-base font-semibold mt-2">
                  Back to Sign In
                </Button>
              </Link>
            </div>
          )}

          {step !== 'sent' && (
            <div className="text-center pt-2">
              <Link to="/login" className="text-sm text-primary font-medium hover:underline inline-flex items-center gap-1">
                <ArrowLeft className="w-3 h-3" /> Back to Sign In
              </Link>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default ForgotPassword;
