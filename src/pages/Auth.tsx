import React, { useState } from 'react';
import { Navigate, useNavigate, Link } from 'react-router-dom';
import { toast } from 'sonner';
import { useAuth } from '../hooks/useAuth';
import { AuthLayout } from '../components/AuthLayout';
import { Button, Field, Input, PasswordInput, SegmentedControl } from '../components/ui';
import { AlertCircle, ArrowRight, Lock, Mail } from '../components/ui/icons';

type Mode = 'signin' | 'signup';

export function Auth() {
  const [mode, setMode] = useState<Mode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const { user, signIn, signUp } = useAuth();
  const navigate = useNavigate();
  const isSignUp = mode === 'signup';

  if (user) {
    return <Navigate to="/settings" />;
  }

  const switchMode = (next: Mode) => {
    setMode(next);
    setError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      if (isSignUp) {
        try {
          const user = await signUp(email, password);
          if (user) {
            toast.success('Account created successfully! Please set up your business profile.');
            navigate('/settings');
          }
        } catch (err) {
          if (err instanceof Error && err.message === 'User already registered') {
            setError('An account with this email already exists. Please sign in instead.');
            toast.error('Account already exists');
            setMode('signin');
            return;
          }
          throw err;
        }
      } else {
        const user = await signIn(email, password);
        if (user) {
          navigate('/');
        }
      }
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'An error occurred';
      setError(errorMessage);
      toast.error(errorMessage);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title={isSignUp ? 'Create your account' : 'Welcome back'}
      subtitle={
        isSignUp
          ? 'Start managing your business in minutes. No credit card required.'
          : 'Sign in to continue to your dashboard.'
      }
      footer={
        isSignUp ? (
          <>
            Already have an account?{' '}
            <button
              type="button"
              onClick={() => switchMode('signin')}
              className="h-auto p-0 font-semibold text-primary-600 shadow-none hover:text-primary-700"
            >
              Sign in
            </button>
          </>
        ) : (
          <>
            Don&apos;t have an account?{' '}
            <button
              type="button"
              onClick={() => switchMode('signup')}
              className="h-auto p-0 font-semibold text-primary-600 shadow-none hover:text-primary-700"
            >
              Create one
            </button>
          </>
        )
      }
    >
      <SegmentedControl<Mode>
        className="mb-6 grid w-full grid-cols-2"
        value={mode}
        onChange={switchMode}
        options={[
          { value: 'signin', label: 'Sign in' },
          { value: 'signup', label: 'Create account' },
        ]}
      />

      <form className="space-y-5" onSubmit={handleSubmit} noValidate={false}>
        {error && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-red-100 bg-red-50 px-3.5 py-3 text-sm text-red-700"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <Field label="Email address" htmlFor="email">
          <Input
            id="email"
            type="email"
            icon={Mail}
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@business.com"
          />
        </Field>

        <Field
          label={
            <span className="flex items-center justify-between">
              Password
              {!isSignUp && (
                <Link
                  to="/auth/forgot-password"
                  className="text-sm font-medium text-primary-600 hover:text-primary-700"
                >
                  Forgot password?
                </Link>
              )}
            </span>
          }
          htmlFor="password"
          hint={isSignUp ? 'Use at least 6 characters.' : undefined}
        >
          <PasswordInput
            id="password"
            icon={Lock}
            autoComplete={isSignUp ? 'new-password' : 'current-password'}
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={isSignUp ? 'Create a password' : 'Enter your password'}
          />
        </Field>

        {!isSignUp && (
          <div className="flex items-center gap-2">
            <input id="remember-me" name="remember-me" type="checkbox" defaultChecked />
            <label htmlFor="remember-me" className="mb-0 font-normal text-gray-600">
              Keep me signed in
            </label>
          </div>
        )}

        <Button type="submit" size="lg" fullWidth loading={submitting} iconRight={ArrowRight}>
          {isSignUp ? 'Create account' : 'Sign in'}
        </Button>

        {isSignUp && (
          <p className="text-center text-xs leading-relaxed text-gray-500">
            By creating an account you agree to tali&apos;s{' '}
            <a
              href="https://tali.ng/terms"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-primary-600 underline-offset-2 hover:text-primary-700 hover:underline"
            >
              terms of service
            </a>{' '}
            and{' '}
            <a
              href="https://tali.ng/privacy"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-primary-600 underline-offset-2 hover:text-primary-700 hover:underline"
            >
              privacy policy
            </a>
            .
          </p>
        )}
      </form>
    </AuthLayout>
  );
}
