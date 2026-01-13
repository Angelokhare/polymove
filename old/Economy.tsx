// Economy.tsx - Updated to use new unified backend
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import Header from '../components/Header';
import LeftSidebarCategory from '../components/LeftSideBarCategory';
import './Category.css';

interface Market {
  id: string;
  rank: number;
  title: string;
  slug: string;
  link: string;
  image: string;
  tags: Array<{ id: string; label: string; slug: string }>;
  tag_labels: string[];
  volume: number;
  volume_24hr: number;
  liquidity: number;
  description?: string;
}

// Updated API endpoint - no more /paginated suffix
// const API_URL = 'http://localhost:8100/api/economy';
const API_URL = 'http://poly-components-production.up.railway.app/api/economy';

// const API_URL = 'http://localhost:8205/api/economy/paginated';
// const API_URL = 'https://poly-economy-production.up.railway.app//api/economy/paginated';

const Economy: React.FC = () => {
  const navigate = useNavigate();
  const [isMobile, setIsMobile] = useState(window.innerWidth <= 900);
  const [allMarkets, setAllMarkets] = useState<Market[]>([]);
  const [filteredMarkets, setFilteredMarkets] = useState<Market[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadingMore, setLoadingMore] = useState<boolean>(false);
  const [filterLoading, setFilterLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState<boolean>(true);
  const [offset, setOffset] = useState<number>(0);
  const [allTags, setAllTags] = useState<Array<{label: string, count: number}>>([]);
  const [selectedTag, setSelectedTag] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const observerTarget = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth <= 900);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    fetchMarkets(true);
  }, []);

  useEffect(() => {
    if (allMarkets.length > 0) {
      const tagMap = new Map<string, number>();
      allMarkets.forEach(market => {
        market.tag_labels.forEach(tag => {
          if (tag) tagMap.set(tag, (tagMap.get(tag) || 0) + 1);
        });
      });
      const tagsArray = Array.from(tagMap.entries())
        .map(([label, count]) => ({ label, count }))
        .sort((a, b) => b.count - a.count);
      setAllTags(tagsArray);
    }
  }, [allMarkets]);

  const handleTagFilter = useCallback((tagLabel: string) => {
    setFilterLoading(true);
    setSelectedTag(tagLabel);
    setSearchQuery('');
    setTimeout(() => {
      if (tagLabel === 'All') {
        setFilteredMarkets(allMarkets);
      } else {
        setFilteredMarkets(allMarkets.filter(m => m.tag_labels.includes(tagLabel)));
      }
      setFilterLoading(false);
    }, 300);
  }, [allMarkets]);

  const handleSearch = useCallback((query: string) => {
    setSearchQuery(query);
    setFilterLoading(true);
    setTimeout(() => {
      if (!query.trim()) {
        if (selectedTag === 'All') {
          setFilteredMarkets(allMarkets);
        } else {
          setFilteredMarkets(allMarkets.filter(m => m.tag_labels.includes(selectedTag)));
        }
      } else {
        const searchLower = query.toLowerCase().trim();
        const filtered = allMarkets.filter(m => 
          m.title.toLowerCase().includes(searchLower) ||
          m.description?.toLowerCase().includes(searchLower) ||
          m.tag_labels.some(tag => tag.toLowerCase().includes(searchLower))
        );
        setFilteredMarkets(filtered);
        setSelectedTag('All');
      }
      setFilterLoading(false);
    }, 300);
  }, [allMarkets, selectedTag]);

  const fetchMarkets = async (initial: boolean = false) => {
    try {
      if (initial) {
        setLoading(true);
        setOffset(0);
        setAllMarkets([]);
        setFilteredMarkets([]);
        setAllTags([]);
        setSelectedTag('All');
        setSearchQuery('');
      } else {
        setLoadingMore(true);
      }
      
      const currentOffset = initial ? 0 : offset;
      const url = `${API_URL}?offset=${currentOffset}&limit=200`;
      
      const response = await fetch(url);
      if (!response.ok) throw new Error('Failed to fetch markets');
      
      const data = await response.json();
      
      if (data.success) {
        if (initial) {
          setAllMarkets(data.data);
          setFilteredMarkets(data.data);
          setOffset(data.data.length);
        } else {
          setAllMarkets(prev => [...prev, ...data.data]);
          setFilteredMarkets(prev => [...prev, ...data.data]);
          setOffset(prev => prev + data.data.length);
        }
        setHasMore(data.has_more);
      } else {
        throw new Error(data.error || 'Failed to load markets');
      }
      
      setError(null);
    } catch (err) {
      console.error('Error fetching markets:', err);
      setError('Failed to load markets. Please try again later.');
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    const observer = new IntersectionObserver(
      entries => {
        if (entries[0].isIntersecting && !loadingMore && hasMore && !loading && selectedTag === 'All' && !searchQuery) {
          fetchMarkets(false);
        }
      },
      { threshold: 0, rootMargin: '500px' }
    );
    const currentTarget = observerTarget.current;
    if (currentTarget) observer.observe(currentTarget);
    return () => { if (currentTarget) observer.unobserve(currentTarget); };
  }, [loadingMore, hasMore, loading, offset, selectedTag, searchQuery]);

  const handleNavClick = useCallback((label: string) => {
    navigate(`/${label.toLowerCase()}`);
  }, [navigate]);

  const handleMarketClick = useCallback((marketSlug: string) => {
    navigate(`/market/${marketSlug}`);
  }, [navigate]);

  const handleScrollTags = useCallback((direction: 'left' | 'right') => {
    const container = document.querySelector('.tags-scroll-container');
    if (container) container.scrollBy({ left: direction === 'left' ? -320 : 320, behavior: 'smooth' });
  }, []);

  return (
    <div className="app-container">
      <Header>
        {isMobile && <LeftSidebarCategory activeTopNav="nav7" onNavClick={handleNavClick} />}
      </Header>

      <div className="main-layout-sub">
        {!isMobile && <LeftSidebarCategory activeTopNav="nav7" onNavClick={handleNavClick} className="left-sidebar-category" />}

        <div className="main-content-category">
          {loading ? (
            <div style={{ textAlign: 'center', padding: '40px', color: '#351e54' }}>
              <div className="loading-container">
                <div className="loading-dots">
                  <div className="loading-dot"></div>
                  <div className="loading-dot"></div>
                  <div className="loading-dot"></div>
                </div>
                <span className="loading-text">Loading economy markets...</span>
              </div>
            </div>
          ) : error ? (
            <div style={{ textAlign: 'center', padding: '40px', color: '#ef4444' }}>
              <p>{error}</p>
              <button onClick={() => fetchMarkets(true)} style={{ marginTop: '20px', padding: '10px 20px', backgroundColor: '#351e54', color: '#fff', border: 'none', borderRadius: '8px', cursor: 'pointer' }}>
                Retry
              </button>
            </div>
          ) : (
            <>
              <div className="search-tags-container">
                <div className="market-search-container">
                  <svg className="market-search-icon" width="20" height="20" viewBox="0 0 24 24" fill="none">
                    <circle cx="11" cy="11" r="8" stroke="currentColor" strokeWidth="2" />
                    <path d="M21 21l-4.35-4.35" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                  </svg>
                  <input type="text" placeholder="Search economy markets..." className="market-search-input" value={searchQuery} onChange={(e) => handleSearch(e.target.value)} />
                  {searchQuery && <button className="market-search-clear" onClick={() => handleSearch('')}>×</button>}
                </div>

                <div className="tags-scroll-container">
                  <button onClick={() => handleTagFilter('All')} className={`tag-button ${selectedTag === 'All' ? 'tag-button-active' : ''}`}>
                    {selectedTag === 'All' && <span className="check-mark-market">✓</span>}
                    All
                  </button>
                  {allTags.map((tag, index) => (
                    <button key={index} onClick={() => handleTagFilter(tag.label)} className={`tag-button ${selectedTag === tag.label ? 'tag-button-active' : ''}`}>
                      {selectedTag === tag.label && <span className="check-mark-market">✓</span>}
                      {tag.label}
                    </button>
                  ))}
                </div>
                <img className="scroll-button-category scroll-right option-content-icon" onClick={() => handleScrollTags('right')} src="./logo/next.jpg" alt="Next" />
              </div>

              {filterLoading ? (
                <div style={{ textAlign: 'center', padding: '40px', color: '#351e54' }}>
                  <div className="loading-container">
                    <div className="loading-dots">
                      <div className="loading-dot"></div>
                      <div className="loading-dot"></div>
                      <div className="loading-dot"></div>
                    </div>
                    <span className="loading-text">Filtering markets...</span>
                  </div>
                </div>
              ) : (
                <>
                  <div style={{ marginBottom: '20px', padding: '15px 20px', backgroundColor: 'rgba(74, 222, 128, 0.1)', borderRadius: '12px', border: '1px solid rgba(74, 222, 128, 0.2)' }}>
                    <h2 style={{ fontSize: '18px', fontWeight: '600', color: '#4ade80', margin: 0, display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <span>📊 {filteredMarkets.length.toLocaleString()} Economy Markets {searchQuery ? `matching "${searchQuery}"` : selectedTag !== 'All' ? `in "${selectedTag}"` : 'Loaded'}</span>
                      {hasMore && !loadingMore && selectedTag === 'All' && !searchQuery && <span style={{ fontSize: '14px', color: '#9ca3af', fontWeight: '400' }}>(Scroll for more...)</span>}
                      {loadingMore && <span style={{ fontSize: '14px', color: '#4ade80', fontWeight: '400' }}>⚡ Loading...</span>}
                    </h2>
                  </div>

                  <div className="prediction-markets-section">
                    {filteredMarkets.length === 0 ? (
                      <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', textAlign: 'center', padding: '60px 20px', margin: 'auto', color: '#9ca3af', height: '40vh' }}>
                        <p style={{ fontSize: '18px', fontWeight: '500', margin: 0 }}>{searchQuery ? `No markets found for "${searchQuery}"` : `No markets found for "${selectedTag}"`}</p>
                        <p style={{ fontSize: '14px', marginTop: '10px' }}>{searchQuery ? 'Try a different search term' : 'Try selecting a different tag'}</p>
                      </div>
                    ) : (
                      <>
                        <div className="markets-grid-container">
                          {filteredMarkets.map((market) => (
                            <div key={market.id} className="market-card">
                              <div className="market-header">
                                <div className="market-icon">
                                  <img src={market.image} alt={market.title} loading="lazy" style={{ width: '40px', height: '40px', borderRadius: '8px', objectFit: 'cover' }} onError={(e) => { (e.target as HTMLImageElement).src = 'https://via.placeholder.com/40'; }} />
                                </div>
                                <div className="market-title" onClick={() => handleMarketClick(market.slug)} style={{ cursor: 'pointer', textDecoration: 'underline' }}>{market.title}</div>
                              </div>
                              <div className="voting-section">
                                <div style={{display: 'flex', marginBottom: '8px'}}>
                                  <div className="option-header">
                                    <img src="./logo/polymarket.jpg" alt="PolyMarket Logo" className="option-icon" />
                                    <span className="option-text">PolyMarket</span>
                                  </div>
                                  <div className="vote-bars-container" style={{flex: 1}}>
                                    <div className="vote-side"><span className="vote-label-left">Yes</span></div>
                                    <div className="vote-bar-left" style={{ width: '73%', background: '#22c55e' }}></div>
                                    <div className="vote-bar-right" style={{ width: '27%', background: '#ef4444' }}></div>
                                    <div className="vote-side"><span className="vote-label-right">No</span></div>
                                  </div>
                                </div>
                                <div style={{display: 'flex', marginBottom: '8px'}}>
                                  <div className="option-header" style={{backgroundColor: '#000'}}>
                                    <img src="./logo/x.jpg" alt="X Logo" className="option-icon" />
                                    <span className="option-text">X(Twitter)</span>
                                  </div>
                                  <div className="vote-bars-container" style={{flex: 1}}>
                                    <div className="vote-side"><span className="vote-label-left">Yes</span></div>
                                    <div className="vote-bar-left" style={{ width: '65%', background: '#22c55e' }}></div>
                                    <div className="vote-bar-right" style={{ width: '35%', background: '#ef4444' }}></div>
                                    <div className="vote-side"><span className="vote-label-right">No</span></div>
                                  </div>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                        {loadingMore && selectedTag === 'All' && !searchQuery && (
                          <div className="loading-container" style={{ marginTop: '30px', marginBottom: '30px' }}>
                            <div className="loading-dots"><div className="loading-dot"></div><div className="loading-dot"></div><div className="loading-dot"></div></div>
                            <span className="loading-text">Loading more markets...</span>
                          </div>
                        )}
                        {!hasMore && filteredMarkets.length > 0 && selectedTag === 'All' && !searchQuery && (
                          <div style={{ textAlign: 'center', padding: '40px', color: '#9ca3af', backgroundColor: 'rgba(156, 163, 175, 0.1)', borderRadius: '12px', margin: '20px 0' }}>
                            <p style={{ fontSize: '16px', fontWeight: '500', margin: 0 }}>🎉 All {filteredMarkets.length.toLocaleString()} economy markets loaded!</p>
                          </div>
                        )}
                        {selectedTag === 'All' && !searchQuery && <div ref={observerTarget} style={{ height: '20px', width: '100%', marginTop: '20px' }}></div>}
                      </>
                    )}
                  </div>
                </>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default Economy;