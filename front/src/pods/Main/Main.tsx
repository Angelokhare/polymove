// Main.tsx - Home page (shows all markets)
import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import Header from '../components/Header';
import LeftSidebar from '../components/LeftSidebar';
import FeaturedMarket from '../components/FeaturedMarket';
import MarketList from '../components/MarketList';
import RightSidebar from '../components/RightSidebar';
import BottomNavigation from '../components/BottomNavigation';
import SearchHistory, { addToSearchHistory } from '../components/SearchHistory';
import './Main.css';

interface Market {
  id: string;
  rank: number;
  title: string;
  slug: string;
  link: string;
  image: string;
  tags: Array<{ id: string; label: string; slug: string }>;
  tag_labels: string[];
  volume: string;
  liquidity: string;
  outcome_prices: string[];
}

const API_BASE_URL = 'https://poly-trending-production.up.railway.app/api';

const Main: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  
  const [featuredMarket, setFeaturedMarket] = useState<Market | null>(null);
  const [remainingMarkets, setRemainingMarkets] = useState<Market[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [isMobile, setIsMobile] = useState(window.innerWidth <= 650);
  const [searchMode, setSearchMode] = useState(false);

  useEffect(() => {
    fetchMarkets();
    const interval = setInterval(fetchMarkets, 10 * 60 * 1000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const handleResize = () => {
      const newIsMobile = window.innerWidth <= 650;
      setIsMobile(newIsMobile);
      
      // When transitioning from mobile to desktop, reset everything
      if (!newIsMobile) {
        setSearchMode(false);
        const mainLayout = document.querySelector('.main-layout') as HTMLElement;
        if (mainLayout) {
          mainLayout.style.display = 'flex';
        }
        const searchContainer = document.querySelector('.search-container') as HTMLElement;
        if (searchContainer) {
          searchContainer.style.display = 'flex';
        }
        const searchHistoryContainer = document.querySelector('.search-history-view') as HTMLElement;
        if (searchHistoryContainer) {
          searchHistoryContainer.style.display = 'none';
        }
      }
    };
    
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Control search-container and search-history visibility
  useEffect(() => {
    const searchContainer = document.querySelector('.search-container') as HTMLElement;
    const searchHistoryContainer = document.querySelector('.search-history-view') as HTMLElement;
    
    if (isMobile) {
      if (searchContainer) {
        searchContainer.style.display = searchMode ? 'flex' : 'none';
      }
      if (searchHistoryContainer) {
        searchHistoryContainer.style.display = searchMode ? 'block' : 'none';
      }
    } else {
      if (searchContainer) {
        searchContainer.style.display = 'flex';
      }
      if (searchHistoryContainer) {
        searchHistoryContainer.style.display = 'none';
      }
    }
  }, [searchMode, isMobile]);

  const fetchMarkets = async () => {
    try {
      setLoading(true);
      const [featuredRes, remainingRes] = await Promise.all([
        fetch(`${API_BASE_URL}/events/featured`),
        fetch(`${API_BASE_URL}/markets/paginated?offset=1&limit=100`)
      ]);
      
      const [featuredData, remainingData] = await Promise.all([
        featuredRes.json(),
        remainingRes.json()
      ]);
      
      if (featuredData.success) setFeaturedMarket(featuredData.data);
      if (remainingData.success) setRemainingMarkets(remainingData.data);
      setError(null);
    } catch (err) {
      console.error('Error fetching markets:', err);
      setError('Failed to load markets. Please try again later.');
    } finally {
      setLoading(false);
    }
  };

  const handleNavClick = (label: string) => {
    navigate(`/${label.toLowerCase()}`);
  };

  const handleBottomNavClick = (path: string) => {
    navigate(path);
  };

  const handleSearchToggle = (show: boolean) => {
    setSearchMode(show);
    console.log('Search mode:', show);
  };

  const handleHistoryItemClick = async (slug: string) => {
    console.log('🔍 History item clicked:', slug);
    
    // Close search mode immediately to show the page content
    setSearchMode(false);
    
    try {
      // Find the market from remaining markets or featured
      const market = remainingMarkets.find(m => m.slug === slug) || 
                     (featuredMarket?.slug === slug ? featuredMarket : null);
      
      console.log('Found market:', market);
      
      if (market) {
        // Market found in current list
        console.log('✅ Market found in current list');
        
        // Add to search history
        await addToSearchHistory({
          id: market.id,
          title: market.title,
          slug: market.slug,
          image: market.image,
          volume: market.volume,
          liquidity: market.liquidity,
          platform: 'polymarket'
        });
        
        // Navigate to the market detail page
        navigate(`/market/${slug}`);
      } else {
        // If market not found in current list, try to fetch it from API
        console.log('⚠️ Market not in current list, fetching from API...');
        
        const response = await fetch(`${API_BASE_URL}/market/${slug}`);
        const data = await response.json();
        
        if (data.success && data.data) {
          console.log('✅ Fetched market from API:', data.data.title);
          const marketData = data.data;
          
          // Add to search history
          await addToSearchHistory({
            id: marketData.id,
            title: marketData.title,
            slug: marketData.slug,
            image: marketData.image,
            volume: marketData.volume?.toString() || '0',
            liquidity: marketData.liquidity?.toString() || '0',
            platform: 'polymarket'
          });
        }
        
        // Navigate to market page regardless
        navigate(`/market/${slug}`);
      }
    } catch (err) {
      console.error('❌ Error handling history item click:', err);
      // Fallback: just navigate to the market page
      navigate(`/market/${slug}`);
    }
  };

  return (
    <div className="app-container">
      <Header>
        {/* Mobile Navigation - Only shows on screens <= 650px */}
        {isMobile && (
          <LeftSidebar 
            activeTopNav="nav1" 
            onNavClick={handleNavClick}
          />
        )}
      </Header>
      
      {/* Search History View - Shows when search is active */}
      <div className="search-history-view" style={{ display: 'none' }}>
        <SearchHistory 
          onItemClick={handleHistoryItemClick} 
          isVisible={searchMode}
        />
      </div>
      
      <div className="main-layout">
        {/* Desktop Navigation - Hidden on screens <= 650px */}
        {!isMobile && (
          <LeftSidebar 
            activeTopNav="nav1" 
            onNavClick={handleNavClick}
          />
        )}

        <div className="main-content">
          {loading ? (
            <div style={{ textAlign: 'center', padding: '40px', color: '#4ade80' }}>
              <div className="loading-container">
                <div className="loading-dots">
                  <div className="loading-dot"></div>
                  <div className="loading-dot"></div>
                  <div className="loading-dot"></div>
                </div>
                <span className="loading-text">Loading markets...</span>
              </div>
            </div>
          ) : error ? (
            <div style={{ textAlign: 'center', padding: '40px', color: '#ef4444' }}>
              <p>{error}</p>
              <button 
                onClick={fetchMarkets} 
                style={{ 
                  marginTop: '20px', 
                  padding: '10px 20px',
                  background: '#2a1843',
                  border: 'none',
                  borderRadius: '8px',
                  color: '#FFF',
                  cursor: 'pointer',
                  fontWeight: 'bold'
                }}
              >
                Retry
              </button>
            </div>
          ) : (
            <>
              {featuredMarket && <FeaturedMarket market={featuredMarket} />}
              <MarketList markets={remainingMarkets} />
            </>
          )}
        </div>

        <RightSidebar />
      </div>

      {/* Bottom Navigation - Only visible on mobile (≤650px) */}
      <BottomNavigation 
        currentPath={searchMode ? '/search' : location.pathname}
        onNavigate={handleBottomNavClick}
        onSearchToggle={handleSearchToggle}
      />
    </div>
  );
};

export default Main;