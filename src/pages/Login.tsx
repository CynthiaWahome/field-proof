import { useState, useEffect } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/lib/auth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { toast } from 'sonner';
import { MapPin, CheckCircle } from 'lucide-react';
import { logger } from '@/lib/logger';

const Login = () => {
  const { session, isVerified } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSignUp, setIsSignUp] = useState(false);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [emailVerified, setEmailVerified] = useState(false);
  const [verifying, setVerifying] = useState(false);

  // Handle email verification from URL hash
  useEffect(() => {
    const handleVerification = async () => {
      const hashParams = new URLSearchParams(window.location.hash.substring(1));
      const accessToken = hashParams.get('access_token');
      const refreshToken = hashParams.get('refresh_token');

      if (accessToken && refreshToken) {
        logger.info('auth.email_verification_started');
        setVerifying(true);
        window.location.hash = '';
        
        const { error } = await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        });

        if (error) {
          logger.error('auth.email_verification_failed', { error });
          // Surface the real reason. A generic string here is what made this
          // failure undiagnosable from the outside -- see issue #60.
          toast.error(error.message || 'Email verification failed');
          setVerifying(false);
        } else {
          logger.info('auth.email_verification_succeeded');
          setEmailVerified(true);
        }
      }
    };

    handleVerification();
  }, []);

  // Show verifying state
  if (verifying) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-primary px-4">
        <Card className="w-full max-w-sm border-0 shadow-2xl">
          <CardHeader className="text-center">
            <CardTitle>Verifying your email...</CardTitle>
          </CardHeader>
        </Card>
      </div>
    );
  }

  // Show success after verification
  if (emailVerified) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-primary px-4">
        <Card className="w-full max-w-sm border-0 shadow-2xl animate-in fade-in zoom-in duration-300">
          <CardHeader className="text-center space-y-3 pb-2">
            <div className="mx-auto w-16 h-16 bg-green-50 text-green-600 rounded-full flex items-center justify-center shadow-inner">
              <CheckCircle className="w-8 h-8" />
            </div>
            <CardTitle className="text-2xl font-bold text-slate-900">Email Verified!</CardTitle>
            <CardDescription className="text-base text-slate-600">
              Your email has been confirmed. You can now log in.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button 
              className="w-full h-12"
              onClick={() => {
                setEmailVerified(false);
                navigate('/login');
              }}
            >
              Go to Login
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Redirect if logged in and verified
  if (session && isVerified) {
    return <Navigate to="/" replace />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    // Deliberately no email address in any of these. An address identifies a
    // person, and diagnostics are read by people who do not need to know who.
    logger.info(isSignUp ? 'auth.sign_up_started' : 'auth.sign_in_started');

    try {
      if (isSignUp) {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { full_name: fullName, fullName, phone },
            emailRedirectTo: window.location.origin,
          },
        });
        if (error) throw error;
        logger.info('auth.sign_up_succeeded');
        navigate(`/check-email?email=${encodeURIComponent(email)}`);
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        logger.info('auth.sign_in_succeeded');
        toast.success('Signed in successfully');
      }
    } catch (error) {
      // Previously this was a toast and nothing else: a failed sign-in left no
      // record anywhere, which is the single thing most worth being able to
      // look up afterwards.
      logger.error(isSignUp ? 'auth.sign_up_failed' : 'auth.sign_in_failed', { error });
      toast.error(error instanceof Error ? error.message : 'Sign-in failed');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setGoogleLoading(true);
    logger.info('auth.oauth_started', { provider: 'google' });
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: window.location.origin,
        },
      });
      if (error) throw error;
    } catch (error) {
      logger.error('auth.oauth_failed', { provider: 'google', error });
      toast.error(error instanceof Error ? error.message || 'Google sign-in failed' : 'Google sign-in failed');
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-primary px-4">
      <Card className="w-full max-w-sm border-0 shadow-2xl">
        <CardHeader className="text-center space-y-3 pb-2">
          <div className="mx-auto w-16 h-16 bg-primary rounded-2xl flex items-center justify-center shadow-lg">
            <MapPin className="w-8 h-8 text-primary-foreground" />
          </div>
          <CardTitle className="text-2xl font-bold">FieldProof</CardTitle>
          <CardDescription className="text-base">
            {isSignUp ? 'Create your free account' : 'Sign in to continue'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button
            variant="outline"
            className="w-full h-12 text-base font-medium mb-4"
            onClick={handleGoogleSignIn}
            disabled={googleLoading}
          >
            <svg className="w-5 h-5 mr-2" viewBox="0 0 24 24">
              <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4" />
              <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
              <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
              <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
            </svg>
            {googleLoading ? 'Signing in…' : 'Continue with Google'}
          </Button>

          <div className="relative mb-4">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-card px-2 text-muted-foreground">or</span>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {isSignUp && (
              <>
                <div className="space-y-2">
                  <Label htmlFor="fullName" className="text-sm font-medium">Full Name *</Label>
                  <Input
                    id="fullName"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. John Kamau"
                    className="h-12 text-base"
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="phone" className="text-sm font-medium">Phone Number</Label>
                  <Input
                    id="phone"
                    type="tel"
                    inputMode="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="0712 345 678"
                    className="h-12 text-base"
                  />
                </div>
              </>
            )}
            <div className="space-y-2">
              <Label htmlFor="email" className="text-sm font-medium">Email *</Label>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="h-12 text-base"
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password" className="text-sm font-medium">Password *</Label>
              <Input
                id="password"
                type="password"
                // Chrome asks for this, and a password manager needs it to offer
                // the right entry. The value differs by intent: proposing a new
                // credential is not the same as recalling an existing one.
                autoComplete={isSignUp ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="h-12 text-base"
                minLength={6}
                required
              />
            </div>
            <Button type="submit" className="w-full h-12 text-base font-semibold" disabled={loading}>
              {loading ? 'Please wait...' : isSignUp ? 'Create Free Account' : 'Sign In'}
            </Button>
            {!isSignUp && (
              <div className="text-right pt-1">
                <a href="/forgot-password" className="text-xs text-muted-foreground hover:text-primary hover:underline">
                  Forgot password?
                </a>
              </div>
            )}
          </form>
          <div className="mt-6 text-center">
            <button
              type="button"
              onClick={() => setIsSignUp(!isSignUp)}
              className="text-sm text-primary font-medium hover:underline"
            >
              {isSignUp ? 'Already have an account? Sign in' : "Don't have an account? Sign up free"}
            </button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default Login;