// components/Header.tsx
import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search } from 'lucide-react';
import { addToSearchHistory } from './SearchHistory';

interface SearchResult {
  source: 'polymarket' | 'kalshi';
  event_title: string;
  event_slug?: string;
  event_ticker?: string;
  event_image?: string;
  title?: string;
  volume?: number;
  liquidity?: number;
  market_count?: number;
}

interface HeaderProps {
  children?: React.ReactNode;
}

const POLYMARKET_API_URL = 'https://poly-market-production.up.railway.app/api';
const KALSHI_API_URL = 'https://kal-market-production.up.railway.app/api';

const Header: React.FC<HeaderProps> = React.memo(({ children }) => {
  const navigate = useNavigate();
  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchDropdownRef = useRef<HTMLDivElement>(null);
  const searchCacheRef = useRef<Map<string, SearchResult[]>>(new Map());
  const searchTimerRef = useRef<number | null>(null);
  
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [showSearchDropdown, setShowSearchDropdown] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (showSearchDropdown && 
          searchDropdownRef.current && 
          searchInputRef.current &&
          !searchDropdownRef.current.contains(event.target as Node) &&
          !searchInputRef.current.contains(event.target as Node)) {
        setShowSearchDropdown(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside, { passive: true });
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showSearchDropdown]);

  useEffect(() => {
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);

    if (searchQuery.trim().length >= 2) {
      searchTimerRef.current = window.setTimeout(() => {
        performSearch(searchQuery);
      }, 400);
    } else {
      setSearchResults([]);
      setShowSearchDropdown(false);
    }

    return () => {
      if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    };
  }, [searchQuery]);

  const performSearch = async (query: string) => {
    const normalizedQuery = query.trim().toLowerCase();
    
    if (searchCacheRef.current.has(normalizedQuery)) {
      const cachedResults = searchCacheRef.current.get(normalizedQuery) || [];
      setSearchResults(cachedResults);
      setShowSearchDropdown(true);
      return;
    }
    
    try {
      setSearchLoading(true);
      
      const [polymarketResponse, kalshiResponse] = await Promise.allSettled([
        fetch(`${POLYMARKET_API_URL}/markets/search?q=${encodeURIComponent(normalizedQuery)}&limit=5`),
        fetch(`${KALSHI_API_URL}/kalshi/search?q=${encodeURIComponent(normalizedQuery)}&limit=5`)
      ]);
      
      const allResults: SearchResult[] = [];
      
      if (polymarketResponse.status === 'fulfilled') {
        try {
          const polyData = await polymarketResponse.value.json();
          if (polyData.success && polyData.data) {
            allResults.push(...polyData.data.map((item: any) => ({
              ...item,
              source: 'polymarket' as const
            })));
          }
        } catch (err) {
          console.error('Error parsing Polymarket results:', err);
        }
      }
      
      if (kalshiResponse.status === 'fulfilled') {
        try {
          const kalshiData = await kalshiResponse.value.json();
          
          if (kalshiData.success && kalshiData.data && Array.isArray(kalshiData.data)) {
            allResults.push(...kalshiData.data.map((item: any) => ({
              source: 'kalshi' as const,
              event_title: item.title || item.event_title || 'Untitled Event',
              event_slug: item.event_ticker || item.event_slug,
              event_ticker: item.event_ticker,
              event_image: item.event_image,
              title: item.title,
              market_count: item.market_count || 0,
              volume: item.volume || 0,
              liquidity: item.liquidity || 0
            })));
          }
        } catch (err) {
          console.error('Error parsing Kalshi results:', err);
        }
      }
      
      allResults.sort((a, b) => {
        const aMetric = (a.volume || 0) + (a.liquidity || 0);
        const bMetric = (b.volume || 0) + (b.liquidity || 0);
        return bMetric - aMetric;
      });
      
      const limitedResults = allResults.slice(0, 10);
      
      searchCacheRef.current.set(normalizedQuery, limitedResults);
      setSearchResults(limitedResults);
      setShowSearchDropdown(true);
      
    } catch (err) {
      console.error('Error searching markets:', err);
      setSearchResults([]);
    } finally {
      setSearchLoading(false);
    }
  };

  const handleSearchResultClick = useCallback(async (result: SearchResult) => {
    // Add to search history before navigating
    await addToSearchHistory({
      id: `${result.source}-${result.event_slug || result.event_ticker}`,
      title: result.event_title,
      slug: result.event_slug || result.event_ticker || '',
      image: result.event_image || 'https://via.placeholder.com/48',
      volume: (result.volume || 0).toString(),
      liquidity: (result.liquidity || 0).toString(),
      platform: result.source
    });
    
    // Navigate
    if (result.source === 'polymarket') {
      navigate(`/market/${result.event_slug}`);
    } else if (result.source === 'kalshi') {
      navigate(`/kalshi/event/${result.event_ticker || result.event_slug}`);
    }
    
    // Clean up UI
    setSearchQuery('');
    setShowSearchDropdown(false);
    setSearchResults([]);
  }, [navigate]);
  const handleClear = useCallback(() => {
    setSearchQuery('');
    setSearchResults([]);
    setShowSearchDropdown(false);
  }, []);

  const handleLogoClick = useCallback(() => {
    navigate('/');
  }, [navigate]);

  return (
    <header className="header">
      <div className="header-content">
        <div className="header-left">
          <div className="logo" onClick={handleLogoClick}>
            <img 
              src="../logo/christmas-hat.jpg" 
              style={{ cursor: "pointer" }} 
              alt="Logo" 
              className="content-logo" 
            />
            <span>Polykoe</span>
          </div>
        </div>
        
        <div className="search-container" style={{ position: 'relative' }}>
          <div className="search-icon">
            <Search size={20} />
          </div>

          <input
            ref={searchInputRef}
            type="text"
            placeholder="Search across Prediction markets..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onFocus={() => {
              if (searchResults.length > 0) {
                setShowSearchDropdown(true);
              }
            }}
            className="search-input"
          />

          {searchQuery && (
            <button onClick={handleClear} className="clear-btn">
              Clear
            </button>
          )}

          {showSearchDropdown && (
            <div ref={searchDropdownRef} className="search-dropdown" style={{
              position: 'absolute', top: '100%', left: 0, right: 0, marginTop: '8px',
              background: 'white', border: '1px solid #e5e7eb', borderRadius: '12px',
              boxShadow: '0 4px 12px rgba(0, 0, 0, 0.1)', maxHeight: '400px',
              overflowY: 'auto', zIndex: 1000
            }}>
              {searchLoading ? (
                <div style={{ padding: '20px', textAlign: 'center', color: '#6b7280' }}>
                  <div className="loading-dots">
                    <div className="loading-dot"></div>
                    <div className="loading-dot"></div>
                    <div className="loading-dot"></div>
                  </div>
                  <span>Searching both platforms...</span>
                </div>
              ) : searchResults.length === 0 ? (
                <div style={{ padding: '20px', textAlign: 'center', color: '#6b7280' }}>
                  No markets found for "{searchQuery}"
                </div>
              ) : (
                <div>
                  {searchResults.map((result, index) => (
                    <SearchResultItem 
                      key={`${result.source}-${result.event_slug || result.event_ticker}-${index}`}
                      result={result}
                      isLast={index === searchResults.length - 1}
                      onClick={() => handleSearchResultClick(result)}
                    />
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
        
        <div className="header-right">
          <img src="../logo/light-mode.png" style={{ cursor: "pointer" }} alt="Logo" className="option-content-icon" />
          <button className="login-button">Login</button>
        </div>
        
        {children}
      </div>
    </header>
  );
});

const SearchResultItem = React.memo<{
  result: SearchResult;
  isLast: boolean;
  onClick: () => void;
}>(({ result, isLast, onClick }) => {
  const [hovered, setHovered] = useState(false);
  
  const getExternalLink = () => {
    if (result.source === 'polymarket') {
      return `https://polymarket.com/event/${result.event_slug}`;
    } else {
      return `https://kalshi.com/markets/${result.event_ticker || result.event_slug}`;
    }
  };
  
  const getSourceLogo = () => {
    if (result.source === 'polymarket') {
      return "../logo/polymarket.jpg";
    } else {
      return "../logo/kalshi.jpg";
    }
  };
  
  const getSourceName = () => {
    return result.source === 'polymarket' ? 'Polymarket' : 'Kalshi';
  };

  const formatNumber = (num: number | undefined) => {
    if (!num || num === 0) return '0';
    if (num >= 1000000) return `$${(num / 1000000).toFixed(1)}M`;
    if (num >= 1000) return `$${(num / 1000).toFixed(1)}k`;
    return `$${num.toFixed(0)}`;
  };

  return (
    <div
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        padding: '12px 16px', cursor: 'pointer',
        borderBottom: isLast ? 'none' : '1px solid #f3f4f6',
        display: 'flex', alignItems: 'center', gap: '12px',
        backgroundColor: hovered ? '#f9fafb' : 'white',
        transition: 'background-color 0.2s'
      }}
    >
      <img
        src={result.event_image || 'https://via.placeholder.com/48'}
        alt={result.event_title}
        style={{
          width: '48px', height: '48px', borderRadius: '8px',
          objectFit: 'cover', flexShrink: 0
        }}
        loading="lazy"
        onError={(e) => {
          (e.target as HTMLImageElement).src = 'https://via.placeholder.com/48';
        }}
      />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{
          fontWeight: 600, fontSize: '14px', color: '#111827',
          marginBottom: '4px', overflow: 'hidden',
          textOverflow: 'ellipsis', whiteSpace: 'nowrap'
        }}>
          {result.event_title}
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ fontSize: '12px', color: '#6b7280', display: 'flex', gap: '12px' }}>
            {result.volume !== undefined && result.volume > 0 && (
              <span>Vol: {formatNumber(result.volume)}</span>
            )}
            {result.liquidity !== undefined && result.liquidity > 0 && (
              <span>Liq: {formatNumber(result.liquidity)}</span>
            )}
          </div>
          
          <a 
            href={getExternalLink()}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '4px 10px',
              background: result.source === 'polymarket' ? '#f3f4f6' : '#f3f4f6',
              borderRadius: '8px',
              textDecoration: 'none',
              transition: 'all 0.2s',
              fontSize: '11px',
              fontWeight: 600,
              color: result.source === 'polymarket' ? '#000' : '#000'
            }}
            onMouseEnter={(e) => {
              if (result.source === 'polymarket') {
                e.currentTarget.style.background = '#3158ff';
                e.currentTarget.style.color = 'white';
              } else {
                e.currentTarget.style.background = '#03d495';
                e.currentTarget.style.color = 'black';
              }
            }}
            onMouseLeave={(e) => {
              if (result.source === 'polymarket') {
                e.currentTarget.style.background = '#f3f4f6';
                e.currentTarget.style.color = '#000';
              } else {
                e.currentTarget.style.background = '#f3f4f6';
                e.currentTarget.style.color = '#000';
              }
            }}
          >
            <img 
              src={getSourceLogo()} 
              alt={getSourceName()} 
              style={{
                width: '16px',
                height: '16px',
                borderRadius: '4px',
                objectFit: 'cover'
              }}
            />
            <span>{getSourceName()}</span>
          </a>
        </div>
      </div>
    </div>
  );
});

export default Header;