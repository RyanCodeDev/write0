import React, { useEffect, useState } from 'react';
import { dropboxManager } from '../utils/dropboxUtils';
import { Loader, AlertCircle } from 'lucide-react';

interface DropboxAuthProps {
  onAuthComplete: () => void;
  onError: (error: string) => void;
}

export const DropboxAuth: React.FC<DropboxAuthProps> = ({ onAuthComplete, onError }) => {
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const handleCallback = async () => {
      try {
        const params = new URLSearchParams(window.location.search);
        const code = params.get('code');
        const errorParam = params.get('error');

        if (errorParam) {
          const errorDescription = params.get('error_description') || 'Unknown error';
          throw new Error(`Dropbox error: ${errorDescription}`);
        }

        if (!code) {
          throw new Error('No authorization code received');
        }

        await dropboxManager.exchangeCodeForToken(code);

        // Clear URL and redirect back
        window.history.replaceState({}, document.title, window.location.pathname);
        onAuthComplete();
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Authentication failed';
        setError(message);
        onError(message);
      } finally {
        setIsLoading(false);
      }
    };

    handleCallback();
  }, [onAuthComplete, onError]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
      <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-2xl p-8 w-full max-w-md">
        {isLoading && !error && (
          <>
            <Loader className="animate-spin mx-auto mb-4 text-blue-600" size={32} />
            <p className="text-center text-gray-600 dark:text-gray-400">
              Completing authentication...
            </p>
          </>
        )}
        {error && (
          <>
            <div className="flex items-center gap-3 mb-4">
              <AlertCircle className="text-red-600 dark:text-red-400" size={24} />
              <h2 className="text-lg font-bold text-red-600 dark:text-red-400">
                Authentication Failed
              </h2>
            </div>
            <p className="text-gray-600 dark:text-gray-400 mb-6">{error}</p>
            <button
              onClick={() => (window.location.href = '/')}
              className="w-full bg-gray-900 dark:bg-white text-white dark:text-gray-900 py-2 rounded-xl font-medium hover:opacity-90 transition-opacity"
            >
              Return to write0
            </button>
          </>
        )}
      </div>
    </div>
  );
};
