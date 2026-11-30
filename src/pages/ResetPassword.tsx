import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import clsx from 'clsx';
import { useAuth } from '../hooks/useAuth';
import { AuthLayout } from '../components/AuthLayout';
import { Button, Field, PasswordInput } from '../components/ui';
import { Lock } from '../components/ui/icons';

function passwordStrength(pw: string) {
  let score = 0;
  if (pw.length >= 6) score++;
  if (pw.length >= 10) score++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++;
  if (/\d/.test(pw) || /[^A-Za-z0-9]/.test(pw)) score++;
  return score; // 0..4
}

export function ResetPassword() {
  const { updatePassword } = useAuth();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    const handleHashParams = () => {
      // Check for error parameters in the URL hash
      const hashParams = new URLSearchParams(window.location.hash.substring(1));
      const error = hashParams.get('error');
      const errorDescription = hashParams.get('error_description');

      if (error) {
        console.error('Reset password error:', errorDescription);
        toast.error(errorDescription || 'Password reset link is invalid or has expired');
        navigate('/auth');
        return;
      }

      // Check if we have the necessary parameters
      const type = hashParams.get('type');
      if (type !== 'recovery') {
        navigate('/auth');
      }
    };

    handleHashParams();
  }, [navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (password !== confirmPassword) {
      toast.error('Passwords do not match');
      return;
    }

    if (password.length < 6) {
      toast.error('Password must be at least 6 characters');
      return;
    }

    setLoading(true);

    try {
      await updatePassword(password);
      toast.success('Password updated successfully');
      navigate('/auth');
    } catch (err) {
      console.error('Error resetting password:', err);
      toast.error('Failed to reset password');
    } finally {
      setLoading(false);
    }
  };

  const strength = passwordStrength(password);
  const strengthLabel = ['Too short', 'Weak', 'Fair', 'Good', 'Strong'][strength];
  const mismatch = confirmPassword.length > 0 && confirmPassword !== password;

  return (
    <AuthLayout
      title="Set a new password"
      subtitle="Choose a strong password to protect your account."
    >
      <form className="space-y-5" onSubmit={handleSubmit}>
        <Field label="New password" htmlFor="password">
          <PasswordInput
            id="password"
            icon={Lock}
            autoComplete="new-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter new password"
          />
          {password && (
            <div className="mt-2.5">
              <div className="grid grid-cols-4 gap-1.5">
                {[1, 2, 3, 4].map((i) => (
                  <div
                    key={i}
                    className={clsx(
                      'h-1 rounded-full transition-colors',
                      i <= strength
                        ? strength <= 1
                          ? 'bg-red-500'
                          : strength === 2
                          ? 'bg-amber-500'
                          : 'bg-emerald-500'
                        : 'bg-gray-100'
                    )}
                  />
                ))}
              </div>
              <p className="mt-1.5 text-xs text-gray-500">{strengthLabel}</p>
            </div>
          )}
        </Field>

        <Field
          label="Confirm new password"
          htmlFor="confirm-password"
          error={mismatch ? 'Passwords do not match' : undefined}
        >
          <PasswordInput
            id="confirm-password"
            icon={Lock}
            autoComplete="new-password"
            required
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Confirm new password"
          />
        </Field>

        <Button type="submit" size="lg" fullWidth loading={loading}>
          {loading ? 'Updating…' : 'Update password'}
        </Button>
      </form>
    </AuthLayout>
  );
}
