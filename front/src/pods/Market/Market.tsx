// Market.tsx - Updated with Search Functionality - PART 1
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import Header from '../components/Header';
import LeftSidebar from '../components/LeftSidebar';
import FeaturedMarket from '../components/FeaturedMarket';
import RightSidebar from '../components/RightSidebar';
import BottomNavigation from '../components/BottomNavigation';
import SearchHistory, { addToSearchHistory } from '../components/SearchHistory';
import './Market.css';

interface Market {
  id: string;
  title: string;
  slug: string;
  image: string;
  description: string;
  volume: number;
  volume_24hr: number;
  liquidity: number;
  end_date: string;
  category: string;
  tags: Array<{
    id: string;
    label: string;
    slug: string;
  }>;
  tag_labels: string[];
  markets: Array<{
    id: string;
    question: string;
    groupItemTitle?: string;
    outcomes: string[];
    outcomePrices: string[];
    active: boolean;
    closed: boolean;
    volume: string;
    liquidity: string;
    image?: string;
  }>;
}

interface MarketSentiment {
  marketQuestion: string;
  yesTotal: number;
  noTotal: number;
  totalScore: number;
  yesPercentage: number;
  noPercentage: number;
  yesCount: number;
  noCount: number;
  marketPercentage: number;
}

interface Comment {
  id: string;
  body: string;
  profile?: {
    name?: string;
    username?: string;
  };
  position?: string;
  position_question?: string;
  ai_grading?: {
    market: string;
    position: string;
    grade: number | null;
    score_valid: boolean;
  };
}

const API_BASE_URL = 'https://poly-trending-production.up.railway.app/api';
const COMMENTS_API_URL = 'https://poly-comment-production.up.railway.app/api';

const Market: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  
  const [market, setMarket] = useState<Market | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [isMobile, setIsMobile] = useState(window.innerWidth <= 650);
  const [marketSentiments, setMarketSentiments] = useState<Map<string, MarketSentiment>>(new Map());
  const [comments, setComments] = useState<Comment[]>([]);
  const [expandedMarket, setExpandedMarket] = useState<string | null>(null);
  const [previousOrder, setPreviousOrder] = useState<string[]>([]);
  const [isAnimating, setIsAnimating] = useState<boolean>(false);
  const [searchMode, setSearchMode] = useState(false);

  const getCurrentNavFromPath = useCallback(() => {
    const currentPath = location.pathname.split('/')[1] || 'trending';
    const navMapping: { [key: string]: string } = {
      'trending': 'nav1',
      'crypto': 'nav2',
      'sport': 'nav3',
      'politics': 'nav4',
      'tech': 'nav5',
      'finance': 'nav6',
      'economy': 'nav7',
      'market': 'nav1'
    };
    return navMapping[currentPath.toLowerCase()] || 'nav1';
  }, [location.pathname]);

  const activeTopNav = getCurrentNavFromPath();

  useEffect(() => {
    if (slug) {
      fetchMarketDetails(slug);
      fetchComments(slug);
      
      // Close search mode when navigating to a new market
      if (searchMode) {
        setSearchMode(false);
      }
    }
  }, [slug]);

  useEffect(() => {
    const handleResize = () => {
      const newIsMobile = window.innerWidth <= 650;
      setIsMobile(newIsMobile);
      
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

  useEffect(() => {
    const mainLayout = document.querySelector('.main-layout') as HTMLElement;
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

  const fetchComments = async (marketSlug: string) => {
    try {
      const url = `${COMMENTS_API_URL}/comments?slug=${marketSlug}`;
      const response = await fetch(url);
      const data = await response.json();
      
      if (data.success) {
        setComments(data.data);
        calculateSentiments(data.data);
      }
    } catch (err) {
      console.error('Error fetching comments:', err);
    }
  };

  const calculateSentiments = (commentsData: Comment[]) => {
    const sentimentMap = new Map<string, MarketSentiment>();
    
    const gradedComments = commentsData.filter(c => 
      c.ai_grading?.score_valid === true &&
      c.ai_grading?.grade !== null &&
      (c.ai_grading?.position === 'YES' || c.ai_grading?.position === 'NO')
    );

    const marketGroups = new Map<string, Comment[]>();
    gradedComments.forEach(comment => {
      const market = comment.ai_grading!.market;
      if (!marketGroups.has(market)) {
        marketGroups.set(market, []);
      }
      marketGroups.get(market)!.push(comment);
    });

    const marketTotals = new Map<string, { yesTotal: number; noTotal: number; totalScore: number; yesCount: number; noCount: number }>();
    let grandTotal = 0;

    marketGroups.forEach((marketComments, marketQuestion) => {
      let yesTotal = 0;
      let noTotal = 0;
      let yesCount = 0;
      let noCount = 0;

      marketComments.forEach(comment => {
        const grade = comment.ai_grading!.grade || 0;
        const position = comment.ai_grading!.position;

        if (position === 'YES') {
          yesTotal += grade;
          yesCount++;
        } else if (position === 'NO') {
          noTotal += grade;
          noCount++;
        }
      });

      const totalScore = yesTotal + noTotal;
      marketTotals.set(marketQuestion, { yesTotal, noTotal, totalScore, yesCount, noCount });
      grandTotal += totalScore;
    });

    const isMultipleMarkets = marketGroups.size > 1;

    marketTotals.forEach((totals, marketQuestion) => {
      const { yesTotal, noTotal, totalScore, yesCount, noCount } = totals;

      let yesPercentage: number;
      let noPercentage: number;
      let marketPercentage: number;

      if (isMultipleMarkets) {
        marketPercentage = grandTotal > 0 ? (totalScore / grandTotal) * 100 : 0;
        yesPercentage = totalScore > 0 ? (yesTotal / totalScore) * 100 : 0;
        noPercentage = totalScore > 0 ? (noTotal / totalScore) * 100 : 0;
      } else {
        yesPercentage = totalScore > 0 ? (yesTotal / totalScore) * 100 : 0;
        noPercentage = totalScore > 0 ? (noTotal / totalScore) * 100 : 0;
        marketPercentage = yesPercentage;
      }

      sentimentMap.set(marketQuestion, {
        marketQuestion,
        yesTotal,
        noTotal,
        totalScore,
        yesPercentage,
        noPercentage,
        yesCount,
        noCount,
        marketPercentage
      });
    });

    setMarketSentiments(sentimentMap);
  };

  useEffect(() => {
    if (!slug) return;
    
    const interval = setInterval(() => {
      fetchComments(slug);
    }, 10000);
    
    return () => clearInterval(interval);
  }, [slug]);

  const fetchMarketDetails = async (marketSlug: string) => {
    try {
      setLoading(true);
      setError(null);
      
      const response = await fetch(`${API_BASE_URL}/market/${marketSlug}`);
      
      if (!response.ok) {
        throw new Error('Market not found');
      }
      
      const data = await response.json();
      
      if (data.success) {
        setMarket(data.data);
      } else {
        throw new Error(data.error || 'Failed to load market');
      }
    } catch (err) {
      console.error('Error fetching market details:', err);
      setError(err instanceof Error ? err.message : 'Failed to load market details');
    } finally {
      setLoading(false);
    }
  };

  const handleNavClick = useCallback((label: string) => {
    navigate(`/${label.toLowerCase()}`);
  }, [navigate]);

  const handleBottomNavClick = (path: string) => {
    navigate(path);
  };

  const handleSearchToggle = (show: boolean) => {
    setSearchMode(show);
    console.log('Search mode:', show);
  };

  const handleHistoryItemClick = async (itemSlug: string) => {
    console.log('🔍 History item clicked:', itemSlug);
    
    // If clicking on the same market, just close search
    if (itemSlug === slug) {
      setSearchMode(false);
      return;
    }
    
    // Reset market data immediately to show loading state
    setMarket(null);
    setLoading(true);
    setComments([]);
    setMarketSentiments(new Map());
    
    // Close search mode immediately to show the page content
    setSearchMode(false);
    
    // Force main layout to show immediately
    const mainLayout = document.querySelector('.main-layout') as HTMLElement;
    if (mainLayout && isMobile) {
      mainLayout.style.display = 'flex';
    }
    
    try {
      // Fetch market details from API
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
      }
      
      // Navigate to the market detail page
      navigate(`/market/${itemSlug}`);
    } catch (err) {
      console.error('❌ Error handling history item click:', err);
      // Fallback: just navigate to the market page
      navigate(`/market/${itemSlug}`);
    }
  };

  const filteredMarkets = useMemo(() => {
    if (!market?.markets) return [];
    
    const filtered = market.markets.filter(submarket => {
      const volume = parseFloat(submarket.volume);
      const liquidity = parseFloat(submarket.liquidity);
      return volume > 0 || liquidity > 0;
    });

    const sorted = [...filtered].sort((a, b) => {
      const sentimentA = marketSentiments.get(a.question);
      const sentimentB = marketSentiments.get(b.question);
      
      const percentageA = sentimentA 
        ? (marketSentiments.size > 1 ? sentimentA.marketPercentage : sentimentA.yesPercentage) 
        : -1;
      const percentageB = sentimentB 
        ? (marketSentiments.size > 1 ? sentimentB.marketPercentage : sentimentB.yesPercentage) 
        : -1;
      
      return percentageB - percentageA;
    });

    const currentOrder = sorted.map(m => m.question);
    const orderChanged = previousOrder.length > 0 && 
      JSON.stringify(currentOrder) !== JSON.stringify(previousOrder);

    if (orderChanged) {
      setIsAnimating(true);
      setTimeout(() => setIsAnimating(false), 600);
    }

    if (previousOrder.length === 0 || orderChanged) {
      setPreviousOrder(currentOrder);
    }

    return sorted;
  }, [market?.markets, marketSentiments, previousOrder]);

  const isMultipleMarkets = marketSentiments.size > 1;

// Market.tsx - PART 2 - Render Logic and SubMarketRow Component
// This continues from Part 1

// Loading State
if (loading) {
  return (
    <div className="app-container">
      <Header>
        {isMobile && (
          <LeftSidebar 
            activeTopNav={activeTopNav}
            onNavClick={handleNavClick}
          />
        )}
      </Header>
      
      <div className="search-history-view" style={{ display: 'none' }}>
        <SearchHistory 
          onItemClick={handleHistoryItemClick} 
          isVisible={searchMode}
        />
      </div>
      
      <div className="main-layout">
        {!isMobile && (
          <LeftSidebar 
            activeTopNav={activeTopNav}
            onNavClick={handleNavClick}
          />
        )}
        <div className="main-content-market">
          <div style={{ textAlign: 'center', padding: '60px 20px', color: '#351e54' }}>
            <div className="loading-container">
              <div className="loading-dots">
                <div className="loading-dot"></div>
                <div className="loading-dot"></div>
                <div className="loading-dot"></div>
              </div>
              <span className="loading-text">Loading market details...</span>
            </div>
          </div>
        </div>
        <RightSidebar marketSlug={slug} />
      </div>
      <BottomNavigation 
        currentPath={searchMode ? '/search' : location.pathname}
        onNavigate={handleBottomNavClick}
        onSearchToggle={handleSearchToggle}
      />
    </div>
  );
}

// Error State
if (error || !market) {
  return (
    <div className="app-container">
      <Header>
        {isMobile && (
          <LeftSidebar 
            activeTopNav={activeTopNav}
            onNavClick={handleNavClick}
          />
        )}
      </Header>
      
      <div className="search-history-view" style={{ display: 'none' }}>
        <SearchHistory 
          onItemClick={handleHistoryItemClick} 
          isVisible={searchMode}
        />
      </div>
      
      <div className="main-layout">
        {!isMobile && (
          <LeftSidebar 
            activeTopNav={activeTopNav}
            onNavClick={handleNavClick}
          />
        )}
        <div className="main-content-market">
          <div style={{ textAlign: 'center', padding: '60px 20px' }}>
            <div style={{ 
              color: '#ef4444', 
              fontSize: '24px', 
              fontWeight: 'bold',
              marginBottom: '16px'
            }}>
              ⚠️ Market Not Found
            </div>
            <p style={{ color: '#6b7280', marginBottom: '24px' }}>
              {error || 'The market you are looking for does not exist.'}
            </p>
            <button 
              onClick={() => navigate('/')}
              style={{
                padding: '12px 24px',
                backgroundColor: '#351e54',
                color: 'white',
                border: 'none',
                borderRadius: '12px',
                fontSize: '16px',
                fontWeight: '600',
                cursor: 'pointer'
              }}
            >
              Back to Home
            </button>
          </div>
        </div>
        <RightSidebar marketSlug={slug} />
      </div>
      <BottomNavigation 
        currentPath={searchMode ? '/search' : location.pathname}
        onNavigate={handleBottomNavClick}
        onSearchToggle={handleSearchToggle}
      />
    </div>
  );
}

// Main Render
return (
  <div className="app-container">
    <Header>
      {isMobile && (
        <LeftSidebar 
          activeTopNav={activeTopNav}
          onNavClick={handleNavClick}
        />
      )}
    </Header>
    
    <div className="search-history-view" style={{ display: 'none' }}>
      <SearchHistory 
        onItemClick={handleHistoryItemClick} 
        isVisible={searchMode}
      />
    </div>
    
    <div className="main-layout">
      {!isMobile && (
        <LeftSidebar 
          activeTopNav={activeTopNav}
          onNavClick={handleNavClick}
        />
      )}

      <div className="main-content-market">
        <FeaturedMarket market={market} />

        {market.description && (
          <div>
            <div className="description-header">
              <img src="../logo/logo-dark.jpg" style={{cursor : "pointer"}} alt="Logo" className="submarkets-icon" />
              <h3 className="description-title">About it?</h3>
            </div>

            <div className="market-description-section">
              <div className="description-content">
                <p>{market.description}</p>
              </div>
            </div>
          </div>
        )}

        {filteredMarkets.length > 0 && (
          <div className="submarkets-section">
            <div className="submarkets-header">
              <img src="../logo/logo-dark.jpg" style={{cursor : "pointer"}} alt="Logo" className="submarkets-icon" />
              <h2 className="submarkets-title">
                 Available Markets ({filteredMarkets.length})
              </h2>
            </div>

            <div className="submarket-card">
              <div className="submarket-labels-row">
                <div className="label-outcome">OUTCOME</div>
                <div className="label-chance-group">
                  <div className="label-chance-item" style={{backgroundColor: 'blue'}}>
                    <img src="../logo/polymarket.jpg" style={{cursor : "pointer"}} alt="Logo" className="option-content-icon" />
                    <span style={{color : '#fff'}}>Comments</span>
                  </div>
                  <div className="label-chance-item" style={{backgroundColor: '#000'}}>
                    <img src="../logo/x.jpg" style={{cursor : "pointer"}} alt="Logo" className="option-content-icon" />
                    <span style={{color : '#fff'}}>X Info</span>
                  </div>
                </div>
              </div>

              <div className="submarket-outcomes-list">
                {filteredMarkets.map((submarket, index) => (
                  <SubMarketRow 
                    key={submarket.id || index} 
                    submarket={submarket}
                    sentiment={marketSentiments.get(submarket.question)}
                    comments={comments}
                    isExpanded={expandedMarket === submarket.question}
                    onToggle={() => setExpandedMarket(
                      expandedMarket === submarket.question ? null : submarket.question
                    )}
                    isMultipleMarkets={isMultipleMarkets}
                    isAnimating={isAnimating}
                  />
                ))}
              </div>
            </div>
          </div>
        )}

        <div className="market-external-link">
          <a 
            href={`https://polymarket.com/event/${market.slug}`}
            target="_blank"
            rel="noopener noreferrer"
            className="external-link-button"
          >
            View on Polymarket 🔗
          </a>
        </div>
      </div>

      <RightSidebar marketSlug={slug} />
    </div>

    <BottomNavigation 
      currentPath={searchMode ? '/search' : location.pathname}
      onNavigate={handleBottomNavClick}
      onSearchToggle={handleSearchToggle}
    />
  </div>
);
};

// SubMarketRow Component
const SubMarketRow: React.FC<{ 
submarket: any;
sentiment?: MarketSentiment;
comments: Comment[];
isExpanded: boolean;
onToggle: () => void;
isMultipleMarkets: boolean;
isAnimating: boolean;
}> = React.memo(({ submarket, sentiment, comments, isExpanded, onToggle, isMultipleMarkets, isAnimating }) => {
const [isMobile, setIsMobile] = useState(window.innerWidth <= 800);
const [sentimentLoaded, setSentimentLoaded] = useState(false);

useEffect(() => {
  const handleResize = () => {
    setIsMobile(window.innerWidth <= 800);
  };
  
  window.addEventListener('resize', handleResize);
  return () => window.removeEventListener('resize', handleResize);
}, []);

useEffect(() => {
  if (comments.length > 0) {
    setSentimentLoaded(true);
  }
}, [comments]);

const getPercentageColor = (percentage: number): string => {
  if (percentage < 40) return '#ef4444';
  if (percentage < 70) return '#f59e0b';
  return '#22c55e';
};

const marketImage = submarket.image || submarket.icon;

const getFallbackImage = () => {
  const displayText = submarket.groupItemTitle || submarket.question || 'Market';
  const firstWord = displayText.split(' ')[0];
  return `https://ui-avatars.com/api/?name=${encodeURIComponent(firstWord)}&background=667eea&color=fff&size=80&bold=true`;
};

const hasSentiment = sentiment && (sentiment.yesCount > 0 || sentiment.noCount > 0);

const displayPercentage = hasSentiment 
  ? (isMultipleMarkets ? sentiment.marketPercentage : sentiment.yesPercentage)
  : null;

const marketComments = comments.filter(c => 
  c.ai_grading?.market === submarket.question &&
  c.ai_grading?.score_valid === true &&
  c.ai_grading?.grade !== null &&
  (c.ai_grading?.position === 'YES' || c.ai_grading?.position === 'NO')
);

const yesComments = marketComments
  .filter(c => c.ai_grading?.position === 'YES')
  .sort((a, b) => (b.ai_grading!.grade || 0) - (a.ai_grading!.grade || 0));

const noComments = marketComments
  .filter(c => c.ai_grading?.position === 'NO')
  .sort((a, b) => (b.ai_grading!.grade || 0) - (a.ai_grading!.grade || 0));

const displayQuestion = submarket.groupItemTitle && submarket.groupItemTitle.trim() !== '' 
  ? submarket.groupItemTitle 
  : (submarket.groupItemTitle === '' ? 'Yes/No' : submarket.question);

return (
  <>
    <div 
      className={`outcome-row ${isAnimating ? 'animating' : ''}`}
      onClick={hasSentiment ? onToggle : undefined} 
      style={{ cursor: hasSentiment ? 'pointer' : 'default' }}
    >
      <div className="outcome-name-col">
        <div className="submarket-header">
          {marketImage && (
            <img 
              src={marketImage}
              alt={displayQuestion}
              className="submarket-image"
              onError={(e) => {
                e.currentTarget.src = getFallbackImage();
              }}
            />
          )}
          <div className="submarket-question" title={submarket.question}>
            {displayQuestion}
          </div>
        </div>
      </div>
      
      <div className="outcome-percentages-col">
        <div className="percentage-item" style={{ position: 'relative' }} title={
          hasSentiment 
            ? `Based on ${sentiment.yesCount + sentiment.noCount} AI-graded comments${isMultipleMarkets ? ' (Market share)' : ' (YES probability)'}` 
            : sentimentLoaded 
              ? 'No AI sentiment data available' 
              : 'Loading AI sentiment data'
        }>
          {hasSentiment ? (
            <>
              <div className="percentage-value" style={{ 
                color: getPercentageColor(displayPercentage!) 
              }}>
                {displayPercentage!.toFixed(0)}%
              </div>
              <div style={{ 
                fontSize: '10px', 
                color: '#8b5cf6', 
                position: 'absolute',
                top: '-18px',
                left: '50%',
                transform: 'translateX(-50%)',
                whiteSpace: 'nowrap',
                fontWeight: '500'
              }}>
                AI: {sentiment!.yesCount + sentiment!.noCount}
              </div>
            </>
          ) : sentimentLoaded ? (
            <div className="percentage-value" style={{ color: '#9ca3af' }}>
              -
            </div>
          ) : (
            <div className="percentage-loading">
              <div className="percentage-spinner"></div>
            </div>
          )}
        </div>
        
        <div className="percentage-item">
          <div className="percentage-value" style={{ color: '#9ca3af' }}>
            -
          </div>
        </div>
      </div>
    </div>

    {hasSentiment && (
      <div 
        style={{
          maxHeight: isExpanded ? '2000px' : '0',
          opacity: isExpanded ? 1 : 0,
          overflow: 'hidden',
          transition: 'max-height 0.5s ease-in-out, opacity 0.4s ease-in-out',
          background: '#f9fafb',
          borderRadius: '12px',
          marginTop: isExpanded ? '12px' : '0',
          marginBottom: isExpanded ? '16px' : '0',
        }}
      >
        <div style={{ padding: '20px' }}>
          <h4 style={{ 
            fontSize: '15px', 
            fontWeight: '600', 
            color: '#374151', 
            marginBottom: '16px',
            display: 'flex',
            alignItems: 'center',
            gap: '8px'
          }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#8b5cf6" strokeWidth="2">
              <path d="M22 12h-4l-3 9L9 3l-3 9H2"/>
            </svg>
            AI Sentiment Analysis ({yesComments.length + noComments.length} comments)
          </h4>

          {isMultipleMarkets && (
            <div style={{ 
              background: '#8b5cf620', 
              padding: '10px', 
              borderRadius: '8px', 
              marginBottom: '12px',
              border: '1px solid #8b5cf640'
            }}>
              <div style={{ 
                fontSize: '12px', 
                color: '#6b7280', 
                marginBottom: '4px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center'
              }}>
                <span style={{ fontWeight: '600', color: '#8b5cf6' }}>Market Share</span>
                <span style={{ fontWeight: '700', color: '#8b5cf6', fontSize: '14px' }}>
                  {sentiment!.marketPercentage.toFixed(1)}%
                </span>
              </div>
              <div style={{ fontSize: '11px', color: '#9ca3af' }}>
                Total Score: {sentiment!.totalScore} (YES: {sentiment!.yesTotal}, NO: {sentiment!.noTotal})
              </div>
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: '16px' }}>
            <div>
              <div style={{ 
                fontSize: '13px', 
                fontWeight: '600', 
                color: '#22c55e', 
                marginBottom: '12px',
                display: 'flex',
                alignItems: 'center',
                gap: '6px'
              }}>
                <span>✓ YES ({yesComments.length})</span>
                <span style={{ fontSize: '11px', color: '#6b7280', fontWeight: '400' }}>
                  {sentiment!.yesPercentage.toFixed(1)}%
                </span>
              </div>
              {yesComments.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {yesComments.map((comment) => (
                    <div key={comment.id} style={{
                      background: 'white',
                      padding: '10px',
                      borderRadius: '8px',
                      border: '1px solid #e5e7eb',
                      fontSize: '12px'
                    }}>
                        <div style={{ 
                          display: 'flex', 
                          justifyContent: 'space-between', 
                          alignItems: 'center',
                          marginBottom: '6px'
                        }}>
                          <span style={{ fontWeight: '600', color: '#111827' }}>
                            {comment.profile?.name || comment.profile?.username || 'User'}
                          </span>
                          <span style={{ 
                            fontSize: '11px', 
                            fontWeight: '700', 
                            color: getPercentageColor((comment.ai_grading!.grade || 0) * 10),
                            background: `${getPercentageColor((comment.ai_grading!.grade || 0) * 10)}20`,
                            padding: '2px 8px',
                            borderRadius: '6px'
                          }}>
                            {comment.ai_grading!.grade}/10
                          </span>
                        </div>
                        <p style={{ 
                          margin: 0, 
                          color: '#374151', 
                          lineHeight: '1.4',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          display: '-webkit-box',
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: 'vertical'
                        }}>
                          {comment.body}
                        </p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p style={{ fontSize: '12px', color: '#9ca3af', fontStyle: 'italic' }}>
                    No YES comments
                  </p>
                )}
              </div>

              <div>
                <div style={{ 
                  fontSize: '13px', 
                  fontWeight: '600', 
                  color: '#ef4444', 
                  marginBottom: '12px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px'
                }}>
                  <span>✗ NO ({noComments.length})</span>
                  <span style={{ fontSize: '11px', color: '#6b7280', fontWeight: '400' }}>
                    {sentiment!.noPercentage.toFixed(1)}%
                  </span>
                </div>
                {noComments.length > 0 ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {noComments.map((comment) => (
                      <div key={comment.id} style={{
                        background: 'white',
                        padding: '10px',
                        borderRadius: '8px',
                        border: '1px solid #e5e7eb',
                        fontSize: '12px'
                      }}>
                        <div style={{ 
                          display: 'flex', 
                          justifyContent: 'space-between', 
                          alignItems: 'center',
                          marginBottom: '6px'
                        }}>
                          <span style={{ fontWeight: '600', color: '#111827' }}>
                            {comment.profile?.name || comment.profile?.username || 'User'}
                          </span>
                          <span style={{ 
                            fontSize: '11px', 
                            fontWeight: '700', 
                            color: getPercentageColor((comment.ai_grading!.grade || 0) * 10),
                            background: `${getPercentageColor((comment.ai_grading!.grade || 0) * 10)}20`,
                            padding: '2px 8px',
                            borderRadius: '6px'
                          }}>
                            {comment.ai_grading!.grade}/10
                          </span>
                        </div>
                        <p style={{ 
                          margin: 0, 
                          color: '#374151', 
                          lineHeight: '1.4',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          display: '-webkit-box',
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: 'vertical'
                        }}>
                          {comment.body}
                        </p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p style={{ fontSize: '12px', color: '#9ca3af', fontStyle: 'italic' }}>
                    No NO comments
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
});

export default Market;