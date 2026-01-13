import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer} from 'recharts';

interface Market {
  id: string;
  title: string;
  slug: string;
  image: string;
}

interface Outcome {
  name: string;
  current_probability: number;
  token_id: string;
  groupItemTitle?: string;
}

const API_BASE_URL = 'https://poly-chart-production.up.railway.app/api';

const COLORS = [
  '#351e54', '#e63946', '#2a9d8f', '#00bbf9', '#8338ec',
  '#fb5607', 
];

const CustomTooltip = ({ active, payload, coordinate, outcomes, chartData, yAxisDomain, viewBox, onActiveChange }: any) => {
  useEffect(() => {
    if (onActiveChange) {
      onActiveChange(active);
    }
  }, [active, onActiveChange]);

  if (!active || !payload || !payload.length || !chartData || chartData.length === 0 || !outcomes || !coordinate) return null;

  const label = payload[0]?.payload?.timeLabel;
  
  const currentDataIndex = chartData.findIndex((point: any) => point.timeLabel === label);
  const totalDataPoints = chartData.length;
  const percentagePosition = currentDataIndex / (totalDataPoints - 1);
  const isRightSide = percentagePosition > 0.6;
  
  const currentIndex = chartData.findIndex((point: any) => point.timeLabel === label);
  if (currentIndex === -1) return null;

  const getDisplayName = (outcome: Outcome): string => {
    if (outcome.groupItemTitle !== undefined && outcome.groupItemTitle.trim() !== '') {
      return outcome.groupItemTitle;
    }
    return 'Yes/No';
  };

  const getCurrentValue = (outcomeName: string): number | null => {
    const value = chartData[currentIndex][outcomeName];
    if (value !== undefined && value !== null) {
      return value;
    }
    for (let i = currentIndex - 1; i >= 0; i--) {
      const prevValue = chartData[i][outcomeName];
      if (prevValue !== undefined && prevValue !== null) {
        return prevValue;
      }
    }
    return null;
  };

  const [yMin, yMax] = yAxisDomain || [0, 100];
  const chartHeight = viewBox?.height || 300;
  const chartY = viewBox?.y || 5;

  let outcomePositions = outcomes.map((outcome: Outcome, index: number) => {
    const value = getCurrentValue(outcome.name);
    if (value === null) return null;

    const payloadItem = payload.find((p: any) => p.dataKey === outcome.name);
    
    let yPosition;
    if (payloadItem?.cy !== undefined) {
      yPosition = payloadItem.cy;
    } else {
      const valueRange = yMax - yMin;
      const normalizedPosition = (value - yMin) / valueRange;
      yPosition = chartY + (chartHeight * (1 - normalizedPosition));
    }

    return {
      outcome,
      value,
      yPosition,
      color: COLORS[index % COLORS.length],
      originalY: yPosition
    };
  }).filter((item: any) => item !== null);

  outcomePositions.sort((a: any, b: any) => a.yPosition - b.yPosition);

  const LABEL_HEIGHT = 32;
  const MIN_SPACING = 2;

  for (let i = 1; i < outcomePositions.length; i++) {
    const prev = outcomePositions[i - 1];
    const current = outcomePositions[i];
    
    const minAllowedY = prev.yPosition + LABEL_HEIGHT + MIN_SPACING;
    
    if (current.yPosition < minAllowedY) {
      current.yPosition = minAllowedY;
    }
  }

  return (
    <div style={{
      position: 'absolute',
      left: `${coordinate.x}px`,
      top: 0,
      pointerEvents: 'none',
      width: 0,
      height: '100%'
    }}>
      <div style={{
        position: 'absolute',
        top: '-40px',
        left: '50%',
        transform: 'translateX(-50%)',
        backgroundColor: 'rgba(255, 255, 255, 0.98)',
        border: '1px solid #e5e7eb',
        borderRadius: '8px',
        padding: '4px 10px',
        boxShadow: '0 2px 6px rgba(0,0,0,0.15)',
        whiteSpace: 'nowrap',
        zIndex: 1000
      }}>
        <p style={{ 
          fontSize: '11px', 
          fontWeight: 700, 
          margin: 0,
          color: '#111827',
          textAlign: 'center'
        }}>
          {label}
        </p>
      </div>

      {outcomePositions.map((item: any) => {
        const displayName = getDisplayName(item.outcome);
        
        return (
          <div
            key={item.outcome.token_id}
            style={{
              position: 'absolute',
              left: isRightSide ? 'auto' : '10px',
              right: isRightSide ? '10px' : 'auto',
              top: `${item.yPosition}px`,
              transform: 'translateY(-50%)',
              backgroundColor: item.color,
              borderRadius: '6px',
              padding: '2px 5px',
              boxShadow: '0 2px 8px rgba(0,0,0,0.25)',
              display: 'flex',
              alignItems: 'center',
              minWidth: '140px',
              zIndex: 1000,
            }}
          >
            <span style={{ 
              fontSize: '11px',
              color: 'white',
              fontWeight: 600,
              flex: 1,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              textShadow: '0 1px 2px rgba(0,0,0,0.3)'
            }}>
              {displayName}
            </span>
            <span style={{ 
              fontSize: '13px',
              fontWeight: 700,
              color: 'white',
              flexShrink: 0,
              textShadow: '0 1px 2px rgba(0,0,0,0.3)'
            }}>
              {item.value.toFixed(1)}%
            </span>
          </div>
        );
      })}
    </div>
  );
};

const FeaturedMarket: React.FC<{ market: Market }> = ({ market }) => {
  const navigate = useNavigate();
  const [activeTimeframe, setActiveTimeframe] = useState('1D');
  const [chartData, setChartData] = useState<any[]>([]);
  const [outcomes, setOutcomes] = useState<Outcome[]>([]);
  const [initialLoading, setInitialLoading] = useState(true);
  const [topN] = useState(4);
  const [selectedOptions, setSelectedOptions] = useState<string[]>(['no-change']);
  const [allTimeframeData, setAllTimeframeData] = useState<{[key: string]: {chartData: any[], outcomes: Outcome[]}}>({});
  const isDataLoaded = useRef(false);
  const [isTooltipActive, setIsTooltipActive] = useState(false);

  const handleTitleClick = useCallback(() => {
    navigate(`/market/${market.slug}`);
  }, [navigate, market.slug]);

  // Format chart data helper
  const formatChartData = useCallback((data: any[], timeframe: string, outcomes: Outcome[]) => {
    return data.map((point: any, index: number) => {
      const date = new Date(point.timestamp * 1000);
      let timeLabel = '';
      
      if (timeframe === '1H' || timeframe === '6H' || timeframe === '1D') {
        timeLabel = date.toLocaleTimeString('en-US', { 
          hour: '2-digit', 
          minute: '2-digit' 
        });
      } else {
        timeLabel = date.toLocaleDateString('en-US', { 
          month: 'short', 
          day: 'numeric' 
        });
      }
      
      const filledPoint: any = { ...point, timeLabel };
      
      // Fill null values with previous values
      outcomes.forEach((outcome: Outcome) => {
        if (filledPoint[outcome.name] === undefined || filledPoint[outcome.name] === null) {
          for (let i = index - 1; i >= 0; i--) {
            const prevValue = data[i][outcome.name];
            if (prevValue !== undefined && prevValue !== null) {
              filledPoint[outcome.name] = prevValue;
              break;
            }
          }
        }
      });
      
      return filledPoint;
    });
  }, []);
  // Load ALL timeframes at once on mount
  const loadAllTimeframesAtOnce = useCallback(async () => {
    if (isDataLoaded.current) return;
    
    setInitialLoading(true);
    const startTime = performance.now();
    
    try {
      const response = await fetch(
        `${API_BASE_URL}/market/${market.slug}/chart/all?top_n=${topN}`
      );
      
      const result = await response.json();
      const endTime = performance.now();
      console.log(`✅ All timeframes loaded in ${(endTime - startTime).toFixed(0)}ms`);
      
      if (result.success && result.timeframes) {
        const formattedData: {[key: string]: {chartData: any[], outcomes: Outcome[]}} = {};
        
        Object.entries(result.timeframes).forEach(([tf, data]: [string, any]) => {
          if (data.success && data.chart_data && data.chart_data.length > 0) {
            const outcomes = data.outcomes || [];
            formattedData[tf] = {
              chartData: formatChartData(data.chart_data, tf, outcomes),
              outcomes: outcomes
            };
          }
        });
        
        setAllTimeframeData(formattedData);
        
        // Set initial active timeframe
        if (formattedData[activeTimeframe]) {
          setChartData(formattedData[activeTimeframe].chartData);
          setOutcomes(formattedData[activeTimeframe].outcomes);
        }
        
        isDataLoaded.current = true;
      }
    } catch (err) {
      console.error('Error loading timeframes:', err);
    } finally {
      setInitialLoading(false);
    }
  }, [market.slug, topN, activeTimeframe, formatChartData]);

  // Load on mount
  useEffect(() => {
    if (market.slug) {
      loadAllTimeframesAtOnce();
    }
  }, [market.slug, loadAllTimeframesAtOnce]);

  // Switch timeframes
  useEffect(() => {
    if (allTimeframeData[activeTimeframe]) {
      setChartData(allTimeframeData[activeTimeframe].chartData);
      setOutcomes(allTimeframeData[activeTimeframe].outcomes);
    }
  }, [activeTimeframe, allTimeframeData]);

  const toggleOption = useCallback((option: string) => {
    setSelectedOptions(prev => {
      if (prev.includes(option)) {
        if (prev.length === 1) return prev;
        return prev.filter(o => o !== option);
      }
      return [...prev, option];
    });
  }, []);

  const yAxisDomain = useMemo(() => {
    if (chartData.length === 0 || outcomes.length === 0) {
      return [0, 100];
    }

    let maxValue = 0;
    
    chartData.forEach(point => {
      outcomes.forEach(outcome => {
        const value = point[outcome.name];
        if (value !== undefined && value > maxValue) {
          maxValue = value;
        }
      });
    });

    const roundedMax = Math.ceil(maxValue / 10) * 10;
    
    return [0, roundedMax];
  }, [chartData, outcomes]);

  // Show loading only on initial mount
  if (initialLoading) {
    return (
      <div className="fed-decision-section">
        <div className="fed-header">
          <img 
            src={market.image} 
            alt={market.title} 
            className="fed-image"
            onError={(e) => {
              (e.target as HTMLImageElement).src = 'https://via.placeholder.com/150';
            }}
          />
          <h2 
            className="fed-title" 
            onClick={handleTitleClick}
            style={{
              textDecoration: 'underline',
              cursor: 'pointer'
            }}
          >
            {market.title}
          </h2>
        </div>

        <div className="fed-options">
          {[
            { id: '25bps-decrease', icon: '../logo/polymarket.jpg', label: 'Comments' },
            { id: 'no-change', icon: '../logo/polymarket.jpg', label: 'Markets' },
            { id: '50plus-decrease', icon: '../logo/x.jpg', label: 'X Info' }
          ].map(opt => (
            <button 
              style={{backgroundColor: '#f9f9f9'}}
              key={opt.id}
              className={`fed-option-btn ${selectedOptions.includes(opt.id) ? 'selected' : ''}`}
              onClick={() => toggleOption(opt.id)}
            >
              {selectedOptions.includes(opt.id) && <span className="check-mark">✓</span>}
              <div className="option-content">
                <img src={opt.icon} alt={opt.label} className="option-content-icon" />
                <span className="option-list-text">{opt.label}</span>
              </div>
            </button>
          ))}
        </div>

        <div className='chart-cover'>
          <div className='recharts-container'>
            <div style={{ 
              display: 'flex', 
              flexDirection: 'column',
              alignItems: 'center', 
              justifyContent: 'center',   
              height: '100%',
              color: '#666'
            }}>
              <div style={{
                width: '40px',
                height: '40px',
                border: '4px solid #f0f0f0',
                borderTop: '4px solid #351e54',
                borderRadius: '50%',
                animation: 'spin 1s linear infinite',
                marginBottom: '12px'
              }} />
              <span style={{ fontSize: '14px', fontWeight: 500 }}>
                Loading chart data...
              </span>
            </div>
          </div>
        </div>

        <style>{`
          @keyframes spin {
            0% { transform: rotate(0deg); }
            100% { transform: rotate(360deg); }
          }
        `}</style>
      </div>
    );
  }

  return (
    <div className="fed-decision-section">
      <div className="fed-header">
        <img 
          src={market.image} 
          alt={market.title} 
          className="fed-image"
          onError={(e) => {
            (e.target as HTMLImageElement).src = 'https://via.placeholder.com/150';
          }}
        />
        <h2 
          className="fed-title" 
          onClick={handleTitleClick}
          style={{
            textDecoration: 'underline',
            cursor: 'pointer'
          }}
        >
          {market.title}
        </h2>
      </div>

      <div className="fed-options">
        {[
          { id: '25bps-decrease', icon: '../logo/polymarket.jpg', label: 'Comments' },
          { id: 'no-change', icon: '../logo/polymarket.jpg', label: 'Markets' },
          { id: '50plus-decrease', icon: '../logo/x.jpg', label: 'X Info' }
        ].map(opt => (
          <button 
            style={{backgroundColor: '#f9f9f9'}}
            key={opt.id}
            className={`fed-option-btn ${selectedOptions.includes(opt.id) ? 'selected' : ''}`}
            onClick={() => toggleOption(opt.id)}
          >
            {selectedOptions.includes(opt.id) && <span className="check-mark">✓</span>}
            <div className="option-content">
              <img src={opt.icon} alt={opt.label} className="option-content-icon" />
              <span className="option-list-text">{opt.label}</span>
            </div>
          </button>
        ))}
      </div>

      <div 
        className='chart-cover'
        onWheel={(e) => {
          e.stopPropagation();
        }}
        onTouchMove={(e) => {
          e.stopPropagation();
        }}
      >
        {/* Chart Legend */}
        {outcomes.length > 0 && (
          <div style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: '12px',
            borderRadius: '8px',
            marginBottom: '12px',
            alignItems: 'center'
          }}>
            {outcomes.map((outcome, index) => {
              const displayName = outcome.groupItemTitle !== undefined && outcome.groupItemTitle.trim() !== '' 
                ? outcome.groupItemTitle 
                : 'Yes/No';
              
              return (
                <div 
                  key={outcome.token_id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}
                >
                  <div style={{
                    width: '10px',
                    height: '10px',
                    borderRadius: '50%',
                    backgroundColor: COLORS[index % COLORS.length],
                    flexShrink: 0
                  }} />
                  <span style={{
                    fontSize: '13px',
                    fontWeight: '500',
                    color: "grey",
                    whiteSpace: 'nowrap'
                  }}>
                    {displayName}
                  </span>
                </div>
              );
            })}
          </div>
        )}
        
        <div className='recharts-container'>
          {chartData.length > 0 && outcomes.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart 
                data={chartData} 
                margin={{ top: 10, right: 10, left: 10, bottom: 5 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
                <XAxis 
                  dataKey="timeLabel" 
                  stroke="#9ca3af"
                  style={{ fontSize: '11px' }}
                  interval="preserveStartEnd"
                  minTickGap={50}
                  axisLine={{ stroke: '#e5e7eb' }}
                  tickLine={false}
                />
                <YAxis 
                  stroke="#9ca3af"
                  style={{ fontSize: '11px' }}
                  domain={yAxisDomain}
                  tickFormatter={(value) => `${value}%`}
                  orientation="right"
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip 
                  content={<CustomTooltip outcomes={outcomes} chartData={chartData} yAxisDomain={yAxisDomain} onActiveChange={setIsTooltipActive} />}
                  cursor={{ stroke: '#9ca3af', strokeWidth: 1, strokeDasharray: '5 5' }}
                />
                {outcomes.map((outcome, index) => (
                  <Line 
                    key={outcome.token_id}
                    type="monotone" 
                    dataKey={outcome.name}
                    stroke={COLORS[index % COLORS.length]}
                    strokeWidth={1.5}
                    dot={false}
                    activeDot={{ r: 5, strokeWidth: 2, stroke: '#fff' }}
                    name={outcome.name}
                    connectNulls={true}
                    isAnimationActive={true}
                    animationDuration={300}
                    animationEasing="ease-out"
                  />
                ))}
                
                {/* Render animated dots only for the last data point */}
                {!isTooltipActive && chartData.length > 0 && outcomes.map((outcome, index) => {
                  const lastDataPoint = chartData[chartData.length - 1];
                  const value = lastDataPoint[outcome.name];
                  
                  if (value === null || value === undefined) return null;
                  
                  const color = COLORS[index % COLORS.length];
                  
                  return (
                    <Line
                      key={`dot-${outcome.token_id}`}
                      type="monotone"
                      dataKey={outcome.name}
                      stroke="transparent"
                      strokeWidth={0}
                      isAnimationActive={false}
                      connectNulls={false}
                      dot={(props: any) => {
                        const { cx, cy, index: dotIndex } = props;
                        if (dotIndex !== chartData.length - 1) return null;
                        
                        return (
                          <g>
                            <circle cx={cx} cy={cy} r={12} fill={color} opacity={0}
                              style={{ animation: 'glow-pulse 2s ease-out infinite' }} />
                            <circle cx={cx} cy={cy} r={12} fill={color} opacity={0}
                              style={{ animation: 'glow-pulse 2s ease-out infinite', animationDelay: '0.66s' }} />
                            <circle cx={cx} cy={cy} r={12} fill={color} opacity={0}
                              style={{ animation: 'glow-pulse 2s ease-out infinite', animationDelay: '1.33s' }} />
                            <circle cx={cx} cy={cy} r={4.5} fill={color} stroke="#fff" strokeWidth={2}
                              style={{ animation: 'dot-pulse 2s ease-in-out infinite' }} />
                          </g>
                        );
                      }}
                    />
                  );
                })}
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <div style={{ 
              display: 'flex', 
              alignItems: 'center', 
              justifyContent: 'center', 
              height: '100%',
              color: '#999'
            }}>
              <p>No chart data available</p>
            </div>
          )}
        </div>

        <div className='time-chart-container'>
          {['1H', '6H', '1D', '1W', '1M', 'ALL'].map((tf) => (
            <button 
              key={tf}
              onClick={() => setActiveTimeframe(tf)}
              className={`time-chart-button ${activeTimeframe === tf ? 'active' : ''}`}
              disabled={!allTimeframeData[tf]}
              style={{
                opacity: allTimeframeData[tf] ? 1 : 0.4,
                cursor: allTimeframeData[tf] ? 'pointer' : 'not-allowed'
              }}
            >
              {tf}
            </button>
          ))}
        </div>
      </div>

      <style>{`
        @keyframes spin {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
        
        @keyframes glow-pulse {
          0% {
            r: 5;
            opacity: 0.6;
          }
          100% {
            r: 16;
            opacity: 0;
          }
        }
        
        @keyframes dot-pulse {
          0%, 100% {
            r: 4.5;
            opacity: 1;
          }
          50% {
            r: 5;
            opacity: 0.9;
          }
        }
      `}</style>
    </div>
  );
};

export default FeaturedMarket;