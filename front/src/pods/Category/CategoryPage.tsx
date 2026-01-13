import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import Header from '../components/Header';
import LeftSidebarCategory from '../components/LeftSideBarCategory';
import BottomNavigation from '../components/BottomNavigation';
import SearchHistory, { addToSearchHistory } from '../components/SearchHistory';
import './Category.css';

interface MarketData {
  groupItemTitle: string;
  image: string;
  outcomePrices: string[];
  outcomes: string[];
  is_live: boolean;
  closed: boolean;
  active: boolean;
  ticker?: string;
  market_image?: string;
  subtitle?: string;
  yes_bid?: number;
  no_bid?: number;
  volume?: number;
}

interface Market {
  id: string;
  rank?: number;
  trending_rank?: number;
  title: string;
  slug: string;
  link: string;
  image: string;
  tags: Array<{ id: string; label: string; slug: string }>;
  tag_labels: string[];
  volume: number | string;
  volume_24hr?: number;
  total_volume_24h?: number;
  liquidity: number | string;
  outcome_prices?: string[];
  description?: string;
  markets: MarketData[];
  is_live: boolean;
  source?: string;
  event_ticker?: string;
}

interface CategoryData {
  markets: Market[];
  tags: Array<{label: string, count: number}>;
  offset: number;
  hasMore: boolean;
  loading: boolean;
  error: string | null;
  filteredMarkets: Market[];
  selectedTag: string;
  searchQuery: string;
  selectedSource: 'polymarket' | 'kalshi' | 'all';
}

const CATEGORY_CONFIG: Record<string, {
  route: string;
  apiUrl: string;
  kalshiUrl?: string;
  navId: string;
  displayName: string;
  icon: string;
  searchPlaceholder: string;
}> = {
  trending: {
    route: '/trending',
    apiUrl: 'https://poly-trending-production.up.railway.app/api/markets/paginated',
      // apiUrl: 'http://localhost:8100/api/markets/paginated',
    // kalshiUrl: 'http://localhost:8306/api/kalshi/trending',
    kalshiUrl: 'https://kal-trending-production.up.railway.app/api/kalshi/trending',

      navId: 'nav1',
      displayName: 'Trending',
      icon: '📊',
      searchPlaceholder: 'Search Trending markets...'
    },
    crypto: {
      route: '/crypto',
      apiUrl: 'https://poly-crypto-production.up.railway.app/api/crypto/paginated',
      // apiUrl: 'http://localhost:8201/api/crypto/paginated',
      // kalshiUrl: 'http://localhost:8310/api/kalshi/crypto',
      kalshiUrl: 'https://kal-crypto-production.up.railway.app/api/kalshi/crypto',

      

  
      navId: 'nav2',
      displayName: 'Crypto',
      icon: '₿',
      searchPlaceholder: 'Search crypto markets...'
    },
    sport: {
      route: '/sport',
      apiUrl: 'https://poly-sport-production.up.railway.app/api/sport/paginated',
      // apiUrl: 'http://localhost:8203/api/sport/paginated',
      // kalshiUrl: 'https://kal-sports-production.up.railway.app/api/kalshi/trending',
      // kalshiUrl: 'http://localhost:8307/api/kalshi/sports',
      kalshiUrl: 'https://kal-sport-production.up.railway.app/api/kalshi/sports',

  
      navId: 'nav3',
      displayName: 'Sport',
      icon: '⚽',
      searchPlaceholder: 'Search sports markets...'
    },
    politics: {
      route: '/politics',
      apiUrl: 'https://poly-politics-production.up.railway.app/api/politics/paginated',
      // apiUrl: 'http://localhost:8200/api/politics/paginated',
      // kalshiUrl: 'http://localhost:8309/api/kalshi/politics',

  
      navId: 'nav4',
      displayName: 'Politics',
      icon: '🏛️',
      searchPlaceholder: 'Search politics markets...'
    },
    tech: {
      route: '/tech',
      apiUrl: 'https://poly-tech-production.up.railway.app/api/tech/paginated',
      // apiUrl: 'http://localhost:8202/api/tech/paginated',
      // kalshiUrl: 'http://localhost:8311/api/kalshi/tech',
  

      navId: 'nav5',
      displayName: 'Tech',
      icon: '💻',
      searchPlaceholder: 'Search tech markets...'
    },
    finance: {
      route: '/finance',
      apiUrl: 'https://poly-finance-production.up.railway.app/api/finance/paginated',
      // apiUrl: 'http://localhost:8204/api/finance/paginated',
      kalshiUrl: 'http://localhost:8312/api/kalshi/finance',
      
  
      navId: 'nav6',
      displayName: 'Finance',
      icon: '💰',
      searchPlaceholder: 'Search finance markets...'
    },
    economy: {
      route: '/economy',
      apiUrl: 'https://poly-economy-production.up.railway.app/api/economy/paginated',
      // apiUrl: 'http://localhost:8205/api/economy/paginated',
      // kalshiUrl: 'http://localhost:8313/api/kalshi/economy',
      kalshiUrl: 'https://kal-economy-production.up.railway.app/api/kalshi/economy',

      

  
      navId: 'nav7',
      displayName: 'Economy',
      icon: '📈',
      searchPlaceholder: 'Search economy markets...'
    }
  };

const API_BASE_URL = 'https://poly-trending-production.up.railway.app/api';
const ITEMS_PER_BATCH = 200;
const MAX_ITEMS_PER_CATEGORY = 1000;
const CONCURRENT_REQUESTS = 6;

const pLimit = (concurrency: number) => {
  const queue: Array<() => void> = [];
  let activeCount = 0;

  const next = () => {
    activeCount--;
    if (queue.length > 0) {
      queue.shift()!();
    }
  };

  const run = async <T,>(fn: () => Promise<T>): Promise<T> => {
    return new Promise<T>((resolve, reject) => {
      const attemptRun = async () => {
        activeCount++;
        try {
          const result = await fn();
          resolve(result);
        } catch (error) {
          reject(error);
        } finally {
          next();
        }
      };

      if (activeCount < concurrency) {
        attemptRun();
      } else {
        queue.push(attemptRun);
      }
    });
  };

  return run;
};

const CategoryPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [isMobile, setIsMobile] = useState(window.innerWidth <= 900);
  const [searchMode, setSearchMode] = useState(false);
  
  const [categoryCache, setCategoryCache] = useState<Record<string, CategoryData>>({});
  
  const [visibleItems, setVisibleItems] = useState(ITEMS_PER_BATCH);
  const observerTarget = useRef<HTMLDivElement>(null);
  
  const currentCategory = location.pathname.split('/')[1] || 'trending';
  const config = CATEGORY_CONFIG[currentCategory] || CATEGORY_CONFIG.trending;

  useEffect(() => {
    Object.values(CATEGORY_CONFIG).forEach(cat => {
      const activeImg = new Image();
      const inactiveImg = new Image();
      activeImg.src = `/icons/${cat.displayName.toLowerCase()}/${cat.displayName.toLowerCase()}-active.jpg`;
      inactiveImg.src = `/icons/${cat.displayName.toLowerCase()}/${cat.displayName.toLowerCase()}-inactive.jpg`;
    });
  }, []);

  useEffect(() => {
    const handleResize = () => {
      const newIsMobile = window.innerWidth <= 900;
      setIsMobile(newIsMobile);
      
      if (!newIsMobile) {
        setSearchMode(false);
        const mainLayout = document.querySelector('.main-layout-sub') as HTMLElement;
        if (mainLayout) mainLayout.style.display = 'flex';
        const searchContainer = document.querySelector('.search-container') as HTMLElement;
        if (searchContainer) searchContainer.style.display = 'flex';
        const searchHistoryContainer = document.querySelector('.search-history-view') as HTMLElement;
        if (searchHistoryContainer) searchHistoryContainer.style.display = 'none';
      }
    };
    
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    const mainLayout = document.querySelector('.main-layout-sub') as HTMLElement;
    const searchContainer = document.querySelector('.search-container') as HTMLElement;
    const searchHistoryContainer = document.querySelector('.search-history-view') as HTMLElement;
    
    if (isMobile) {
      if (searchMode) {
        // Show search, hide main content
        if (mainLayout) mainLayout.style.display = 'none';
        if (searchContainer) searchContainer.style.display = 'flex';
        if (searchHistoryContainer) searchHistoryContainer.style.display = 'block';
      } else {
        // Show main content, hide search
        if (mainLayout) mainLayout.style.display = 'flex';
        if (searchContainer) searchContainer.style.display = 'none';
        if (searchHistoryContainer) searchHistoryContainer.style.display = 'none';
      }
    } else {
      // Desktop: always show main layout and search, hide history
      if (mainLayout) mainLayout.style.display = 'flex';
      if (searchContainer) searchContainer.style.display = 'flex';
      if (searchHistoryContainer) searchHistoryContainer.style.display = 'none';
    }
  }, [searchMode, isMobile]);

  const handleSearchToggle = (show: boolean) => {
    setSearchMode(show);
  };

// Replace the handleHistoryItemClick function in your Category.tsx with this:

const handleHistoryItemClick = async (itemSlug: string) => {
  console.log('🔍 History item clicked:', itemSlug);
  
  // Close search mode immediately
  setSearchMode(false);
  
  try {
    // First, try to find the market in the current category cache
    const currentData = categoryCache[currentCategory];
    const cachedMarket = currentData?.markets.find(m => m.slug === itemSlug);
    
    if (cachedMarket) {
      console.log('✅ Found market in cache:', cachedMarket.title);
      
      // Add to search history
      await addToSearchHistory({
        id: cachedMarket.id,
        title: cachedMarket.title,
        slug: cachedMarket.slug,
        image: cachedMarket.image,
        volume: typeof cachedMarket.volume === 'number' ? cachedMarket.volume.toString() : (cachedMarket.volume?.toString() || '0'),
        liquidity: typeof cachedMarket.liquidity === 'number' ? cachedMarket.liquidity.toString() : (cachedMarket.liquidity?.toString() || '0'),
        platform: cachedMarket.source === 'kalshi' ? 'kalshi' : 'polymarket'
      });
      
      // Navigate based on source
      if (cachedMarket.source === 'kalshi') {
        window.open(`https://kalshi.com/markets/${cachedMarket.slug}`, '_blank');
      } else {
        navigate(`/market/${cachedMarket.slug}`);
      }
      return;
    }
    
    // If not in cache, fetch from API
    console.log('⚠️ Market not in cache, fetching from API...');
    const response = await fetch(`${API_BASE_URL}/market/${itemSlug}`);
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
      
      // Navigate to market page
      navigate(`/market/${itemSlug}`);
    } else {
      console.error('❌ Failed to fetch market from API');
      // Still try to navigate even if fetch failed
      navigate(`/market/${itemSlug}`);
    }
  } catch (err) {
    console.error('❌ Error handling history item click:', err);
    // Fallback: just navigate to the market page
    navigate(`/market/${itemSlug}`);
  }
};

  const handleBottomNavClick = (path: string) => {
    navigate(path);
  };

  const convertKalshiToMarket = (kalshiEvent: any, rank: number): Market => {
    const marketDataArray: MarketData[] = (kalshiEvent.markets || []).map((market: any) => {
      const yesBid = market.yes_bid || 0;
      const noBid = market.no_bid || 0;
      
      return {
        groupItemTitle: market.subtitle || market.yes_sub_title || market.no_sub_title || 'Yes/No',
        image: market.market_image || './logo/kalshi.jpg',
        outcomePrices: [(yesBid / 100).toFixed(2), (noBid / 100).toFixed(2)],
        outcomes: ['Yes', 'No'],
        is_live: market.status === 'active',
        closed: market.status === 'closed',
        active: market.status === 'active',
        ticker: market.ticker,
        market_image: market.market_image,
        subtitle: market.subtitle,
        yes_bid: market.yes_bid,
        no_bid: market.no_bid,
        volume: market.volume
      };
    });

    return {
      id: `kalshi-${kalshiEvent.event_ticker}-${rank}`,
      rank: rank,
      trending_rank: kalshiEvent.trending_rank,
      title: kalshiEvent.title || kalshiEvent.event_title || 'Untitled Event',
      slug: kalshiEvent.event_slug || kalshiEvent.event_ticker,
      link: `https://kalshi.com/markets/${kalshiEvent.event_ticker}`,
      image: kalshiEvent.event_image || './logo/kalshi.jpg',
      tags: [{ 
        id: kalshiEvent.category || 'Sports', 
        label: kalshiEvent.category || 'Sports', 
        slug: (kalshiEvent.category || 'sports').toLowerCase() 
      }],
      tag_labels: [kalshiEvent.category || 'Sports'],
      volume: kalshiEvent.total_volume || 0,
      volume_24hr: kalshiEvent.total_volume_24h,
      total_volume_24h: kalshiEvent.total_volume_24h,
      liquidity: kalshiEvent.total_volume || kalshiEvent.total_open_interest || 0,
      markets: marketDataArray,
      is_live: kalshiEvent.status !== 'closed',
      source: 'kalshi',
      event_ticker: kalshiEvent.event_ticker
    };
  };

  const fetchKalshiMarkets = async (kalshiUrl: string, categoryName: string): Promise<Market[]> => {
    try {
      const response = await fetch(kalshiUrl, {
        method: 'GET',
        headers: { 'Accept': 'application/json' },
      });
      
      if (!response.ok) return [];
      
      const data = await response.json();
      
      if (!data.success || !data.data || !Array.isArray(data.data) || data.data.length === 0) {
        return [];
      }
      
      return data.data.map((event: any, index: number) => 
        convertKalshiToMarket(event, index + 1)
      );
      
    } catch (err) {
      console.error(`❌ Kalshi ${categoryName} fetch error:`, err);
      return [];
    }
  };

  const fetchAllMarketsForCategory = async (key: string, config: typeof CATEGORY_CONFIG[string]) => {
    const startTime = performance.now();
    const limit = pLimit(CONCURRENT_REQUESTS);
    
    const fetchBatch = async (offset: number, batchLimit: number, url: string) => {
      try {
        const response = await fetch(`${url}?offset=${offset}&limit=${batchLimit}`);
        if (!response.ok) return [];
        const data = await response.json();
        return data.success && data.data ? data.data : [];
      } catch (err: any) {
        console.error(`❌ Batch fetch error (offset ${offset}):`, err);
        return [];
      }
    };

    if (config.kalshiUrl) {
      const numBatches = Math.min(Math.ceil(MAX_ITEMS_PER_CATEGORY / 200), 5);
      const batchFunctions = [];
      
      for (let i = 0; i < numBatches; i++) {
        batchFunctions.push(() => fetchBatch(i * 200, 200, config.apiUrl));
      }

      const [kalshiMarkets, ...polyBatches] = await Promise.all([
        fetchKalshiMarkets(config.kalshiUrl, config.displayName),
        ...batchFunctions.map(fn => limit(fn))
      ]);

      const polyMarkets = polyBatches
        .flat()
        .filter(m => m)
        .map((m: Market) => ({ ...m, source: 'polymarket' }));

      const fetchTime = ((performance.now() - startTime) / 1000).toFixed(2);
      console.log(`✅ ${key}: ${polyMarkets.length} Poly + ${kalshiMarkets.length} Kalshi in ${fetchTime}s (PARALLEL)`);
      
      return [...polyMarkets, ...kalshiMarkets];
    } else {
      const numBatches = Math.min(Math.ceil(MAX_ITEMS_PER_CATEGORY / 200), 5);
      const batchFunctions = [];
      
      for (let i = 0; i < numBatches; i++) {
        batchFunctions.push(() => fetchBatch(i * 200, 200, config.apiUrl));
      }

      const allBatches = await Promise.all(batchFunctions.map(fn => limit(fn)));
      const allMarkets = allBatches.flat().filter(m => m);

      const fetchTime = ((performance.now() - startTime) / 1000).toFixed(2);
      console.log(`✅ ${key}: ${allMarkets.length} markets in ${fetchTime}s`);
      
      return allMarkets;
    }
  };

  const hasLoadedRef = useRef<Record<string, boolean>>({});

  useEffect(() => {
    if (hasLoadedRef.current[currentCategory]) {
      console.log(`✅ ${currentCategory} already loaded, skipping`);
      return;
    }

    hasLoadedRef.current[currentCategory] = true;

    const globalStart = performance.now();
    console.log(`🚀 STEP 1: Loading ${currentCategory} ONLY...`);
    
    const loadCurrentCategoryFirst = async () => {
      const currentConfig = CATEGORY_CONFIG[currentCategory];
      
      try {
        const allMarkets = await fetchAllMarketsForCategory(currentCategory, currentConfig);
        
        const tagMap = new Map<string, number>();
        allMarkets.forEach((market: Market) => {
          market.tag_labels.forEach(tag => {
            if (tag) tagMap.set(tag, (tagMap.get(tag) || 0) + 1);
          });
        });
        
        const tagsArray = Array.from(tagMap.entries())
          .map(([label, count]) => ({ label, count }))
          .sort((a, b) => b.count - a.count);

        const supportsKalshi = !!currentConfig.kalshiUrl;

        const categoryData: CategoryData = {
          markets: allMarkets,
          tags: tagsArray,
          offset: allMarkets.length,
          hasMore: false,
          loading: false,
          error: null,
          filteredMarkets: supportsKalshi ? allMarkets.filter(m => m.source === 'polymarket') : allMarkets,
          selectedTag: 'All',
          searchQuery: '',
          selectedSource: 'polymarket'
        };

        setCategoryCache(prev => ({ ...prev, [currentCategory]: categoryData }));
        
        const time = ((performance.now() - globalStart) / 1000).toFixed(2);
        console.log(`✅ ${currentCategory} READY and DISPLAYED in ${time}s`);
        
      } catch (err) {
        console.error(`❌ Failed to load ${currentCategory}:`, err);
        setCategoryCache(prev => ({
          ...prev,
          [currentCategory]: {
            markets: [],
            tags: [],
            offset: 0,
            hasMore: false,
            loading: false,
            error: 'Failed to load markets',
            filteredMarkets: [],
            selectedTag: 'All',
            searchQuery: '',
            selectedSource: 'polymarket'
          }
        }));
      }
    };

    loadCurrentCategoryFirst();

  }, [currentCategory]);

  useEffect(() => {
    window.scrollTo(0, 0);
    setVisibleItems(ITEMS_PER_BATCH);
  }, [currentCategory]);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          setVisibleItems(prev => prev + ITEMS_PER_BATCH);
        }
      },
      { threshold: 0.1 }
    );

    const currentTarget = observerTarget.current;
    if (currentTarget) observer.observe(currentTarget);

    return () => {
      if (currentTarget) observer.unobserve(currentTarget);
    };
  }, [visibleItems, currentCategory]);

  const handleTagFilter = useCallback((categoryKey: string, tagLabel: string) => {
    setCategoryCache(prev => {
      const categoryData = prev[categoryKey];
      if (!categoryData) return prev;

      let baseMarkets = categoryData.markets;
      
      const supportsKalshi = !!CATEGORY_CONFIG[categoryKey].kalshiUrl;
      
      if (supportsKalshi) {
        if (categoryData.selectedSource === 'polymarket') {
          baseMarkets = categoryData.markets.filter(m => m.source === 'polymarket');
        } else if (categoryData.selectedSource === 'kalshi') {
          baseMarkets = categoryData.markets.filter(m => m.source === 'kalshi');
        }
      }

      const newFilteredMarkets = tagLabel === 'All' 
        ? baseMarkets 
        : baseMarkets.filter(m => m.tag_labels.includes(tagLabel));

      return {
        ...prev,
        [categoryKey]: {
          ...categoryData,
          filteredMarkets: newFilteredMarkets,
          selectedTag: tagLabel,
          searchQuery: ''
        }
      };
    });
    setVisibleItems(ITEMS_PER_BATCH);
  }, []);

  const handleSearch = useCallback((categoryKey: string, query: string) => {
    setCategoryCache(prev => {
      const categoryData = prev[categoryKey];
      if (!categoryData) return prev;

      let baseMarkets = categoryData.markets;
      
      const supportsKalshi = !!CATEGORY_CONFIG[categoryKey].kalshiUrl;
      
      if (supportsKalshi) {
        if (categoryData.selectedSource === 'polymarket') {
          baseMarkets = categoryData.markets.filter(m => m.source === 'polymarket');
        } else if (categoryData.selectedSource === 'kalshi') {
          baseMarkets = categoryData.markets.filter(m => m.source === 'kalshi');
        }
      }

      let newFilteredMarkets = baseMarkets;
      
      if (query.trim()) {
        const searchLower = query.toLowerCase().trim();
        newFilteredMarkets = baseMarkets.filter(m => 
          m.title.toLowerCase().includes(searchLower) ||
          m.description?.toLowerCase().includes(searchLower) ||
          m.tag_labels.some(tag => tag.toLowerCase().includes(searchLower))
        );
      } else if (categoryData.selectedTag !== 'All') {
        newFilteredMarkets = baseMarkets.filter(m => 
          m.tag_labels.includes(categoryData.selectedTag)
        );
      }

      return {
        ...prev,
        [categoryKey]: {
          ...categoryData,
          filteredMarkets: newFilteredMarkets,
          searchQuery: query,
          selectedTag: query.trim() ? 'All' : categoryData.selectedTag
        }
      };
    });
    setVisibleItems(ITEMS_PER_BATCH);
  }, []);

  const handleNavClick = useCallback((label: string) => {
    const categoryKey = label.toLowerCase();
    const targetConfig = CATEGORY_CONFIG[categoryKey];
    if (targetConfig) navigate(targetConfig.route);
  }, [navigate]);

  const handleMarketClick = useCallback(async (market: Market) => {
    await addToSearchHistory({
      id: market.id,
      title: market.title,
      slug: market.slug,
      image: market.image,
      volume: typeof market.volume === 'number' ? market.volume.toString() : (market.volume?.toString() || '0'),
      liquidity: typeof market.liquidity === 'number' ? market.liquidity.toString() : (market.liquidity?.toString() || '0'),
      platform: market.source === 'kalshi' ? 'kalshi' : 'polymarket'
    });
    
    if (market.source === 'kalshi') {
      window.open(`https://kalshi.com/markets/${market.slug}`, '_blank');
    } else {
      navigate(`/market/${market.slug}`);
    }
  }, [navigate]);

  const handleScrollTags = useCallback((categoryKey: string, direction: 'left' | 'right') => {
    const container = document.querySelector(`#tags-${categoryKey}`);
    if (container) container.scrollBy({ left: direction === 'left' ? -320 : 320, behavior: 'smooth' });
  }, []);

  const handleSourceFilter = useCallback((categoryKey: string, source: 'polymarket' | 'kalshi') => {
    setCategoryCache(prev => {
      const categoryData = prev[categoryKey];
      if (!categoryData || categoryData.selectedSource === source) return prev;

      const filteredBySource = categoryData.markets.filter(m => m.source === source);
      
      let newFilteredMarkets = filteredBySource;
      if (categoryData.selectedTag !== 'All') {
        newFilteredMarkets = filteredBySource.filter(m => 
          m.tag_labels.includes(categoryData.selectedTag)
        );
      }

      return {
        ...prev,
        [categoryKey]: {
          ...categoryData,
          filteredMarkets: newFilteredMarkets,
          selectedSource: source,
          searchQuery: ''
        }
      };
    });
    setVisibleItems(ITEMS_PER_BATCH);
  }, []);

  const formatLiquidity = (liquidity: number | string): string => {
    const num = typeof liquidity === 'string' ? parseFloat(liquidity) : liquidity;
    
    if (num >= 1000000) return `${(num / 1000000).toFixed(1)}M`;
    if (num >= 1000) return `${(num / 1000).toFixed(1)}K`;
    return num.toFixed(0);
  };

  const renderCategoryContent = (categoryKey: string, categoryConfig: typeof CATEGORY_CONFIG[string]) => {
    const categoryData = categoryCache[categoryKey];
    
    if (!categoryData) {
      return (
        <div style={{ textAlign: 'center', padding: '40px', color: '#351e54' }}>
          <div className="loading-container">
            <div className="loading-dots">
              <div className="loading-dot"></div>
              <div className="loading-dot"></div>
              <div className="loading-dot"></div>
            </div>
            <span className="loading-text">Loading {categoryConfig.displayName}...</span>
          </div>
        </div>
      );
    }

    if (categoryData.error) {
      return (
        <div style={{ textAlign: 'center', padding: '40px', color: '#ef4444' }}>
          <p>{categoryData.error}</p>
          <button 
            onClick={() => window.location.reload()} 
            style={{ marginTop: '20px', padding: '10px 20px', backgroundColor: '#351e54', color: '#fff', border: 'none', borderRadius: '8px', cursor: 'pointer' }}
          >
            Retry
          </button>
        </div>
      );
    }

    const visibleMarkets = categoryData.filteredMarkets.slice(0, visibleItems);
    const hasMoreToShow = visibleItems < categoryData.filteredMarkets.length;
    const supportsKalshi = !!categoryConfig.kalshiUrl;

    return (
      <div>
        <div className="search-tags-container">
          <div className="market-search-container">
            <svg className="market-search-icon" width="20" height="20" viewBox="0 0 24 24" fill="none">
              <circle cx="11" cy="11" r="8" stroke="currentColor" strokeWidth="2" />
              <path d="M21 21l-4.35-4.35" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
            <input 
              type="text" 
              placeholder={categoryConfig.searchPlaceholder} 
              className="market-search-input" 
              value={categoryData.searchQuery} 
              onChange={(e) => handleSearch(categoryKey, e.target.value)} 
            />
            {categoryData.searchQuery && (
              <button 
                className="market-search-clear" 
                onClick={() => handleSearch(categoryKey, '')}
              >
                ×
              </button>
            )}
          </div>

          <div className="tags-scroll-container" id={`tags-${categoryKey}`}>
            <button 
              onClick={() => handleTagFilter(categoryKey, 'All')} 
              className={`tag-button ${categoryData.selectedTag === 'All' ? 'tag-button-active' : ''}`}
            >
              {categoryData.selectedTag === 'All' && <span className="check-mark-market">✓</span>}
              All
            </button>
            {categoryData.tags.map((tag, index) => (
              <button 
                key={index} 
                onClick={() => handleTagFilter(categoryKey, tag.label)} 
                className={`tag-button ${categoryData.selectedTag === tag.label ? 'tag-button-active' : ''}`}
              >
                {categoryData.selectedTag === tag.label && <span className="check-mark-market">✓</span>}
                {tag.label}
              </button>
            ))}
          </div>
          <img 
            className="scroll-button-category scroll-right option-content-icon" 
            onClick={() => handleScrollTags(categoryKey, 'right')} 
            src="./logo/next.jpg" 
            alt="Next" 
          />
        </div>

        {supportsKalshi && (
          <div className="source-filter-container">
            <div className={`source-filter-slider ${categoryData.selectedSource === 'kalshi' ? 'slider-kalshi' : 'slider-polymarket'}`}></div>
            <button
              className={`source-filter-btn ${categoryData.selectedSource === 'polymarket' ? 'source-filter-active-poly' : 'source-filter-inactive'}`}
              onClick={() => handleSourceFilter(categoryKey, 'polymarket')}
            >
              <img src="./logo/polymarket.jpg" alt="Polymarket" className="source-filter-logo" />
              <span className='market-text'>Polymarket</span>
            </button>
            <button
              className={`source-filter-btn ${categoryData.selectedSource === 'kalshi' ? 'source-filter-active-kalshi' : 'source-filter-inactive'}`}
              onClick={() => handleSourceFilter(categoryKey, 'kalshi')}
            >
              <img src="./logo/kalshi.jpg" alt="Kalshi" className="source-filter-logo" />
              <span className='market-text'>Kalshi</span>
            </button>
          </div>
        )}

        <div className="prediction-markets-section">
          {categoryData.filteredMarkets.length === 0 && categoryData.markets.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', textAlign: 'center', padding: '60px 20px', margin: 'auto', color: '#9ca3af', height: '40vh' }}>
              <p style={{ fontSize: '18px', fontWeight: '500', margin: 0 }}>
                {categoryData.searchQuery ? `No markets found for "${categoryData.searchQuery}"` : `No markets found for "${categoryData.selectedTag}"`}
              </p>
              <p style={{ fontSize: '14px', marginTop: '10px' }}>
                {categoryData.searchQuery ? 'Try a different search term' : 'Try selecting a different tag'}
              </p>
            </div>
          ) : (
            <>
              <div className="markets-grid-container">
              {visibleMarkets.map((market) => {
                const isKalshi = market.source === 'kalshi';
                const logoSrc = isKalshi ? "./logo/kalshi.jpg" : "./logo/polymarket.jpg";
                const logoAlt = isKalshi ? "Kalshi" : "Polymarket";
                const logoBgColor = isKalshi ? '#03d495' : '#3159ff';
                
                return (
                  <div key={market.id} className="market-card">
                    <div className="market-header">
                      <div className="market-icon">
                        <img 
                          src={market.image} 
                          alt={market.title}
                          loading="lazy"
                          style={{ width: '40px', height: '40px', borderRadius: '8px', objectFit: 'cover' }}
                          onError={(e) => { (e.target as HTMLImageElement).src = 'https://via.placeholder.com/40'; }}
                        />
                      </div>
                      <div 
                        className="market-title" 
                        onClick={() => handleMarketClick(market)}  // Changed from handleMarketClick(market.slug, market.source)
                        style={{ cursor: 'pointer', textDecoration: 'underline' }}
                      >
                        {market.title}
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '25px', marginBottom: '-22px', marginRight: '5px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '2px', backgroundColor: logoBgColor, borderRadius: '8px', marginBottom: '12px', width: 'fit-content', padding: '2px' }}>
                        <img 
                          src={logoSrc} 
                          alt={logoAlt}
                          style={{ width: '20px', height: '20px', borderRadius: '4px', objectFit: 'cover' }}
                        />
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '2px', backgroundColor: '#000', borderRadius: '8px', marginBottom: '12px', width: 'fit-content', padding: '2px' }}>
                        <img 
                          src={"./logo/x.jpg"} 
                          alt={"X"}
                          style={{ width: '20px', height: '20px', borderRadius: '4px', objectFit: 'cover' }}
                        />
                      </div>
                    </div>
                    
                    <div className="voting-section" style={{ minHeight: '100px', maxHeight: '100px', overflowY: 'auto', overflowX: 'hidden', paddingRight: '4px' }}>
                      {market.markets && market.markets.length > 0 ? (
                        market.markets.slice(0, 5).map((marketData, idx) => {
                          const yesPrice = parseFloat(marketData.outcomePrices[0] || '0');
                          const yesPercent = Math.round(yesPrice * 100);
                          const noPercent = 100 - yesPercent;
                          
                          const displayTitle = marketData.groupItemTitle.trim() === '' ? 'Yes/No' : marketData.groupItemTitle;
                          
                          return (
                            <div key={idx} style={{display: 'flex', marginBottom: '-15px', alignItems: "center", justifyContent: "space-between"}}>
                              <div className="option-header" style={{backgroundColor: '#fff', minWidth: '120px'}}>
                                <img 
                                  src={marketData.image} 
                                  alt={displayTitle}
                                  loading="lazy"
                                  className="option-icon"
                                  onError={(e) => { (e.target as HTMLImageElement).src = logoSrc; }}
                                />
                                <span className="option-text" style={{fontSize: '11px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: '#000'}}>
                                  {displayTitle}
                                </span>
                              </div>
                              <div className="vote-bars-container" style={{gap: "25px"}}>
                                <span style={{fontWeight: "bold", color: "#16a34a", fontSize: "12px"}}>{yesPercent}%</span>
                                <span style={{fontWeight: "bold", color: "#dc2626", fontSize: "12px"}}>{noPercent}%</span>
                              </div>
                            </div>
                          );
                        })
                      ) : (
                        <div style={{display: 'flex', marginBottom: '-15px'}}>
                          <div className="option-header" style={{backgroundColor: logoBgColor}}>
                            <img src={logoSrc} alt={logoAlt} className="option-icon" />
                            <span className="option-text">{logoAlt}</span>
                          </div>
                          <div className="vote-bars-container" style={{flex: 1}}>
                            <div className="vote-side"><span className="vote-label-left" style={{fontWeight: 'bold', color: '#9ca3af'}}>NIL</span></div>
                            <div className="vote-bar-left" style={{ width: '50%', background: '#e5e7eb' }}></div>
                            <div className="vote-bar-right" style={{ width: '50%', background: '#e5e7eb' }}></div>
                            <div className="vote-side"><span className="vote-label-right" style={{fontWeight: 'bold', color: '#9ca3af'}}>NIL</span></div>
                          </div>
                        </div>
                      )}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginTop: '12px', paddingTop: '12px', borderTop: '1px solid rgba(53, 30, 84, 0.1)', fontSize: '12px', color: '#666' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <span style={{fontWeight: "700"}}>${formatLiquidity(market.liquidity)} Vol</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {hasMoreToShow && (
              <div ref={observerTarget} style={{ height: '20px', margin: '20px 0' }}>
                <div style={{ textAlign: 'center', color: '#9ca3af' }}>
                  Loading more...
                </div>
              </div>
            )}

            {!hasMoreToShow && categoryData.filteredMarkets.length > 0 && categoryData.selectedTag === 'All' && !categoryData.searchQuery && (
              <div style={{ textAlign: 'center', padding: '40px', color: '#9ca3af', backgroundColor: 'rgba(156, 163, 175, 0.1)', borderRadius: '12px', margin: '20px 0' }}>
                <p style={{ fontSize: '16px', fontWeight: '500', margin: 0 }}>
                  🎉 All {categoryData.filteredMarkets.length.toLocaleString()} {categoryConfig.displayName.toLowerCase()} markets loaded!
                </p>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

return (
  <div className="app-container">
    <Header>
      {isMobile && <LeftSidebarCategory activeTopNav={config.navId} onNavClick={handleNavClick} />}
    </Header>

    <div className="search-history-view" style={{ display: 'none' }}>
      <SearchHistory 
        onItemClick={handleHistoryItemClick} 
        isVisible={searchMode}
      />
    </div>

    <div className="main-layout-sub">
      {!isMobile && <LeftSidebarCategory activeTopNav={config.navId} onNavClick={handleNavClick} className="left-sidebar-category" />}

      <div className="main-content-category">
        {renderCategoryContent(currentCategory, config)}
      </div>
    </div>

    {isMobile && (
      <BottomNavigation 
        currentPath={searchMode ? '/search' : location.pathname}
        onNavigate={handleBottomNavClick}
        onSearchToggle={handleSearchToggle}
        breakpoint={900}
      />
    )}
  </div>
);
};

export default CategoryPage;