// components/MarketList.tsx
import React, { useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { addToSearchHistory } from './SearchHistory';

interface MarketData {
  groupItemTitle: string;
  image: string;
  outcomePrices: string[];
  outcomes: string[];
  is_live: boolean;
  closed: boolean;
  active: boolean;
}

interface Market {
  id: string;
  title: string;
  slug: string;
  image: string;
  link?: string;
  volume?: number | string;
  liquidity?: number | string;
  markets?: MarketData[];
  [key: string]: any;
}

interface Props {
  markets: Market[];
}

const MarketList: React.FC<Props> = React.memo(({ markets }) => {
  const navigate = useNavigate();
  const containerRef = useRef<HTMLDivElement>(null);

  const handleScroll = useCallback((direction: 'left' | 'right') => {
    if (containerRef.current) {
      containerRef.current.scrollBy({ 
        left: direction === 'left' ? -320 : 320, 
        behavior: 'smooth' 
      });
    }
  }, []);

  const handleMarketClick = useCallback(async (market: Market) => {
    // Detect platform from link
    const platform = market.link?.includes('kalshi.com') ? 'kalshi' : 'polymarket';
    
    // Add to search history
    await addToSearchHistory({
      id: market.id,
      title: market.title,
      slug: market.slug,
      image: market.image,
      volume: typeof market.volume === 'number' ? market.volume.toString() : (market.volume || '0'),
      liquidity: typeof market.liquidity === 'number' ? market.liquidity.toString() : (market.liquidity || '0'),
      platform: platform
    });
    
    // Navigate to market page
    navigate(`/market/${market.slug}`);
  }, [navigate]);

  return (
    <div>
      <div className="description-header">
        <img src="../logo/logo-dark.jpg" style={{cursor : "pointer", marginLeft: "15px"}} alt="Logo" className="submarkets-icon" />
        <h3 className="description-title">Trending Markets</h3>
      </div>
      <div className="prediction-markets-section-main">
        <img 
          className="scroll-button scroll-left" 
          onClick={() => handleScroll('left')}
          src="./logo/previous.jpg" 
          alt="Previous" 
        />
    
        <div ref={containerRef} className="markets-scroll-container">
          {markets.map((market) => (
            <MarketCard 
              key={market.id} 
              market={market} 
              onMarketClick={handleMarketClick}
            />
          ))}
        </div>

        <img 
          className="scroll-button scroll-right" 
          onClick={() => handleScroll('right')}
          src="./logo/next.jpg" 
          alt="Next" 
        />
      </div>
    </div>
  );
});

const MarketCard = React.memo<{
  market: Market;
  onMarketClick: (market: Market) => void;
}>(({ market, onMarketClick }) => {
  return (
    <div className="market-card-main">
      <div className="market-header">
        <div className="market-icon">
          <img 
            src={market.image} 
            alt={market.title}
            style={{
              width: '40px',
              height: '40px',
              borderRadius: '8px',
              objectFit: 'cover'
            }}
            loading="lazy"
            onError={(e) => {
              (e.target as HTMLImageElement).src = 'https://via.placeholder.com/40';
            }}
          />
        </div>
        <div 
          className="market-title"
          onClick={() => onMarketClick(market)}
          style={{ cursor: 'pointer', textDecoration: 'underline' }}
        >
          {market.title}
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '25px', marginBottom: '-22px', marginRight: '5px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '2px', backgroundColor: '#3159ff', borderRadius: '8px', marginBottom: '12px', width: 'fit-content', padding: '2px' }}>
          <img 
            src={"./logo/polymarket.jpg"} 
            alt={"Polymarket"}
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
          market.markets.map((marketData, idx) => {
            const yesPrice = parseFloat(marketData.outcomePrices?.[0] || '0');
            const yesPercent = Math.round(yesPrice * 100);
            const noPercent = 100 - yesPercent;
            
            const displayTitle = marketData.groupItemTitle?.trim() === '' 
              ? 'Yes/No' 
              : (marketData.groupItemTitle || 'Market');
            
            return (
              <div key={idx} style={{display: 'flex', marginBottom: '-15px', alignItems: "center", justifyContent: "space-between"}}>
                <div className="option-header" style={{backgroundColor: '#fff', minWidth: '120px'}}>
                  <img 
                    src={marketData.image || './logo/polymarket.jpg'} 
                    alt={displayTitle}
                    loading="lazy"
                    className="option-icon"
                    onError={(e) => { (e.target as HTMLImageElement).src = './logo/polymarket.jpg'; }}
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
            <div className="option-header" style={{backgroundColor: '#3159ff'}}>
              <img src="./logo/polymarket.jpg" alt="PolyMarket Logo" className="option-icon" />
              <span className="option-text">PolyMarket</span>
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
    </div>
  );
});

export default MarketList;