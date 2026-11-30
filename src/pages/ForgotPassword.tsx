import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { useAuth } from '../hooks/useAuth';
import { AuthLayout } from '../components/AuthLayout';
import { Button, Field, Input, buttonClass } from '../components/ui';
import { ArrowLeft, Mail, CheckCircle } from '../components/ui/icons';

export function ForgotPassword() {
  const { resetPassword } = useAuth();
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      await resetPassword(email);
      setSubmitted(true);
      toast.success('Password reset instructions sent to your email');
    } catch (err) {
      console.error('Error sending reset email:', err);
      toast.error('Failed to send reset instructions');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      title={submitted ? 'Check your inbox' : 'Forgot password?'}
      subtitle={
        submitted
          ? `We sent a password reset link to ${email}.`
          : "No worries — enter your email and we'll send you reset instructions."
      }
      footer={
        <Link to="/auth" className={buttonClass('ghost', 'md', 'text-gray-600')}>
          <ArrowLeft className="h-4 w-4" />
          Back to sign in
        </Link>
      }
    >
      {submitted ? (
        <div className="space-y-5">
          <div className="flex items-start gap-3 rounded-2xl border border-emerald-100 bg-emerald-50 p-4">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-emerald-600 ring-1 ring-emerald-100">
              <CheckCircle className="h-5 w-5" />
            </span>
            <div>
              <h3 className="text-sm font-semibold text-emerald-900">Email sent successfully</h3>
              <p className="mt-1 text-sm text-emerald-800">
                Check your email for the password reset link. The link will expire in 24 hours.
              </p>
            </div>
          </div>
          <Button variant="secondary" fullWidth size="lg" onClick={() => setSubmitted(false)}>
            Didn&apos;t get it? Try again
          </Button>
        </div>
      ) : (
        <form className="space-y-5" onSubmit={handleSubmit}>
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

          <Button type="submit" size="lg" fullWidth loading={loading}>
            {loading ? 'Sending…' : 'Send reset link'}
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
