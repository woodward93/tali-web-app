import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AuthLayout } from '../components/AuthLayout';
import { Button, buttonClass } from '../components/ui';
import { callPublicFunction } from '../lib/functions';

export function Unsubscribe() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') ?? '';
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');

  // Waits for a click: email link scanners open this page too
  const handleUnsubscribe = async () => {
    setLoading(true);
    setError('');
    try {
      await callPublicFunction(`unsubscribe-reminders?token=${encodeURIComponent(token)}`, {});
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      title={done ? 'Reminders stopped' : 'Stop daily reminders?'}
      subtitle={
        done
          ? "We won't email you about missing transactions again. To turn reminders back on, write to hello@tali.ng."
          : "You'll no longer get an email on days you haven't added a transaction. You'll still get emails about your orders and account."
      }
      footer={
        <Link to="/" className={buttonClass('ghost', 'md', 'text-gray-600')}>
          Go to Tali
        </Link>
      }
    >
      {!done && (
        <div className="space-y-4">
          <Button size="lg" fullWidth loading={loading} onClick={handleUnsubscribe}>
            {loading ? 'Stopping…' : 'Stop reminders'}
          </Button>
          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        </div>
      )}
    </AuthLayout>
  );
}
