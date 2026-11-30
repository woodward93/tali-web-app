import React, { useState } from 'react';
import { Lightbulb, Sparkles, TrendingUp, Volume2, VolumeX } from './ui/icons';
import { Button, EmptyState, Modal } from './ui';
import { toast } from 'sonner';

interface AIInsightsProps {
  metrics: {
    totalSales: number;
    totalExpenses: number;
    totalProfit: number;
    salesGrowth: number;
    profitMargin: number;
    averageOrderValue: number;
    repeatCustomerRate: number;
    totalOrders: number;
  };
  topProducts: {
    name: string;
    revenue: number;
  }[];
  topCustomers: {
    name: string;
    revenue: number;
  }[];
}

export function AIInsights({ metrics, topProducts, topCustomers }: AIInsightsProps) {
  const [loading, setLoading] = useState(false);
  const [insights, setInsights] = useState<string[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentUtterance, setCurrentUtterance] = useState<SpeechSynthesisUtterance | null>(null);

  const generateInsights = async () => {
    try {
      setLoading(true);
      setShowModal(true);

      // Call the edge function with proper error handling
      const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/analyze-business`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          metrics,
          topProducts,
          topCustomers
        })
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: 'Unknown error occurred' }));
        throw new Error(errorData.error || `HTTP error! status: ${response.status}`);
      }

      const data = await response.json();
      
      if (!data.insights || !Array.isArray(data.insights)) {
        throw new Error('Invalid response format from AI service');
      }

      setInsights(data.insights);
    } catch (err) {
      console.error('Error generating insights:', err);
      toast.error(err instanceof Error ? err.message : 'Failed to generate AI insights');
      // Close the modal on error after a short delay
      setTimeout(() => setShowModal(false), 3000);
    } finally {
      setLoading(false);
    }
  };

  const handleTextToSpeech = () => {
    // Check if speech synthesis is supported
    if (!('speechSynthesis' in window)) {
      toast.error('Text-to-speech is not supported in your browser');
      return;
    }

    if (isPlaying && currentUtterance) {
      // Stop current speech
      speechSynthesis.cancel();
      setIsPlaying(false);
      setCurrentUtterance(null);
      return;
    }

    if (insights.length === 0) {
      toast.error('No insights available to read');
      return;
    }

    // Prepare text to speak
    const textToSpeak = insights.join('. ');
    
    // Create speech synthesis utterance
    const utterance = new SpeechSynthesisUtterance(textToSpeak);
    
    // Configure speech settings
    utterance.rate = 0.9; // Slightly slower for better comprehension
    utterance.pitch = 1;
    utterance.volume = 1;
    
    // Set up event handlers
    utterance.onstart = () => {
      setIsPlaying(true);
    };
    
    utterance.onend = () => {
      setIsPlaying(false);
      setCurrentUtterance(null);
    };
    
    utterance.onerror = (event) => {
      // Only show error for actual errors, not user-initiated cancellations
      if (event.error !== 'canceled' && event.error !== 'interrupted') {
        console.error('Speech synthesis error:', event);
        toast.error('Failed to play audio');
      }
      setIsPlaying(false);
      setCurrentUtterance(null);
    };

    // Store the utterance reference
    setCurrentUtterance(utterance);
    
    // Start speaking
    speechSynthesis.speak(utterance);
  };

  // Clean up speech synthesis when component unmounts or modal closes
  React.useEffect(() => {
    return () => {
      if (currentUtterance) {
        speechSynthesis.cancel();
      }
    };
  }, [currentUtterance]);

  React.useEffect(() => {
    if (!showModal && currentUtterance) {
      speechSynthesis.cancel();
      setIsPlaying(false);
      setCurrentUtterance(null);
    }
  }, [showModal, currentUtterance]);

  return (
    <>
      <Button variant="soft" icon={Sparkles} onClick={generateInsights} loading={loading}>
        {loading ? 'Analyzing…' : 'AI insights'}
      </Button>

      <Modal
        open={showModal}
        onClose={() => setShowModal(false)}
        size="lg"
        title={
          <span className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary-50 text-primary-600">
              <Sparkles className="h-[18px] w-[18px]" />
            </span>
            AI business insights
          </span>
        }
        footer={
          <>
            {insights.length > 0 && !loading && (
              <Button
                variant={isPlaying ? 'danger-soft' : 'secondary'}
                icon={isPlaying ? VolumeX : Volume2}
                onClick={handleTextToSpeech}
                className="sm:mr-auto"
              >
                {isPlaying ? 'Stop reading' : 'Listen'}
              </Button>
            )}
            <Button variant="secondary" onClick={() => setShowModal(false)}>Close</Button>
          </>
        }
      >
        {loading ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <span className="relative flex h-14 w-14 items-center justify-center">
              <span className="absolute inset-0 animate-ping rounded-full bg-primary-100" />
              <span className="relative flex h-14 w-14 items-center justify-center rounded-full bg-primary-50 text-primary-600">
                <Sparkles className="h-7 w-7" />
              </span>
            </span>
            <h3 className="mt-5 text-base font-semibold text-gray-900">Analyzing your business data</h3>
            <p className="mt-1 text-sm text-gray-500">Generating personalized insights…</p>
          </div>
        ) : insights.length > 0 ? (
          <div className="space-y-4">
            {insights.map((insight, index) => {
              const [title, ...content] = insight.split('\n\n');
              return (
                <div key={index} className="rounded-2xl border border-gray-100 p-4 sm:p-5">
                  <div className="flex items-start gap-2.5">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
                      <Lightbulb className="h-4 w-4" />
                    </span>
                    <h3 className="pt-0.5 text-sm font-semibold text-gray-900 sm:text-base">{title}</h3>
                  </div>
                  <div className="mt-3 space-y-3 text-sm leading-relaxed text-gray-700">
                    {content.map((section, sectionIndex) => {
                      if (section.startsWith('Recommendations:')) {
                        const [recTitle, ...recItems] = section.split('\n');
                        return (
                          <div key={sectionIndex} className="rounded-xl bg-emerald-50/60 p-3">
                            <p className="flex items-center gap-1.5 font-medium text-emerald-800">
                              <TrendingUp className="h-4 w-4" />
                              {recTitle}
                            </p>
                            <ul className="mt-2 space-y-1.5">
                              {recItems.map((item, itemIndex) => (
                                <li key={itemIndex} className="flex gap-2 text-gray-700">
                                  <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-emerald-500" />
                                  {item.replace(/^\s*-\s*/, '')}
                                </li>
                              ))}
                            </ul>
                          </div>
                        );
                      }
                      return <p key={sectionIndex}>{section.replace('Insight:', '').trim()}</p>;
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <EmptyState icon={Sparkles} title="No insights available" description="Please try again in a moment." />
        )}
      </Modal>
    </>
  );
}
