import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { Helmet } from 'react-helmet';   // <-- ADDED
import Main from './pods/Main/Main';
import CategoryPage from './pods/Category/CategoryPage';
import Market from './pods/Market/Market';

import './App.css'

// Global preloader configuration
const PRELOAD_APIS = [
  'https://poly-trending-production.up.railway.app/api/events/featured',
  'https://poly-trending-production.up.railway.app/api/events/remaining?limit=100&offset=1',
  'https://poly-trending-production.up.railway.app/api/markets/paginated?offset=0&limit=200',
  'https://poly-crypto-production.up.railway.app/api/crypto/paginated?offset=0&limit=200',
  'https://poly-sport-production.up.railway.app/api/sport/paginated?offset=0&limit=200',
  'https://poly-politics-production.up.railway.app/api/politics/paginated?offset=0&limit=200',
  'https://poly-tech-production.up.railway.app/api/tech/paginated?offset=0&limit=200',
  'https://poly-finance-production.up.railway.app/api/finance/paginated?offset=0&limit=200',
  'https://poly-economy-production.up.railway.app/api/economy/paginated?offset=0&limit=200',
];

function App() {
  const [loading, setLoading] = useState(true);
  const [preloadComplete, setPreloadComplete] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setLoading(false);
    }, 1000);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!loading && !preloadComplete) {
      console.log('🚀 Starting background data preload...');
      
      const preloadData = async () => {
        const startTime = Date.now();
        let successCount = 0;
        let failCount = 0;

        const batchSize = 3;
        for (let i = 0; i < PRELOAD_APIS.length; i += batchSize) {
          const batch = PRELOAD_APIS.slice(i, i + batchSize);
          
          await Promise.allSettled(
            batch.map(async (url) => {
              try {
                const response = await fetch(url, {
                  method: 'GET',
                  headers: { 'Accept': 'application/json' },
                  priority: 'low' as any,
                });
                
                if (response.ok) {
                  await response.json();
                  successCount++;
                  console.log(`✅ Preloaded: ${url.split('/').pop()}`);
                } else {
                  failCount++;
                  console.warn(`⚠️ Failed to preload: ${url}`);
                }
              } catch (error) {
                failCount++;
                console.warn(`❌ Error preloading ${url}:`, error);
              }
            })
          );
          await new Promise(resolve => setTimeout(resolve, 100));
        }

        const elapsed = ((Date.now() - startTime) / 1000).toFixed(2);
        console.log(`🎉 Preload complete! ${successCount} succeeded, ${failCount} failed (${elapsed}s)`);
        setPreloadComplete(true);
      };

      if ('requestIdleCallback' in window) {
        requestIdleCallback(() => preloadData(), { timeout: 2000 });
      } else {
        setTimeout(preloadData, 100);
      }
    }
  }, [loading, preloadComplete]);

  if (loading) {
    return (
      <div className="main-loading-container" style={{
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        height: '100vh',
        backgroundColor: '#351e54'
      }}>
        <img 
          src="/logo/loading.jpg" 
          alt="Loading..." 
          className="loading-gif"
        />
      </div>
    );
  }

  return (
    <>
      {/* ✅ Favicon added */}
      <Helmet>
        <link rel="icon" type="image/png" href="/logo/logo-dark.jpg" />
        <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
        <link rel="icon" type="image/png" sizes="32x32" href="/favicon_io/favicon-32x32.png" />
        <link rel="icon" type="image/png" sizes="16x16" href="/favicon_io/favicon-16x16.png" />
      </Helmet>

      <Router>
        <Routes>
          <Route path="/" element={<Main />} />
          <Route path="/trending" element={<CategoryPage />} />
          <Route path="/crypto" element={<CategoryPage />} />
          <Route path="/sport" element={<CategoryPage />} />
          <Route path="/politics" element={<CategoryPage />} />
          <Route path="/tech" element={<CategoryPage />} />
          <Route path="/finance" element={<CategoryPage />} />
          <Route path="/economy" element={<CategoryPage />} />
          <Route path="/market/:slug" element={<Market />} />
        </Routes>
      </Router>
    </>
  );
}

export default App;
