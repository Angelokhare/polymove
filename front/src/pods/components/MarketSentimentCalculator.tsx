// MarketSentimentCalculator.tsx - FIXED: Proper percentage calculation
import React, { useState, useEffect, useMemo } from 'react';

interface Comment {
  id: string;
  body: string;
  ai_grading?: {
    market: string;
    position: string;
    grade: number | null;
    score_valid: boolean;
  };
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
  marketPercentage: number; // New: percentage relative to all markets
}

interface Props {
  marketSlug?: string;
  onSentimentUpdate?: (sentiments: Map<string, MarketSentiment>) => void;
}

const COMMENTS_API_URL = 'https://poly-comment-production.up.railway.app/api';
// const COMMENTS_API_URL = 'http://localhost:8400/api';


const MarketSentimentCalculator: React.FC<Props> = ({ marketSlug, onSentimentUpdate }) => {
  const [comments, setComments] = useState<Comment[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchComments = async () => {
      try {
        setLoading(true);
        const url = marketSlug 
          ? `${COMMENTS_API_URL}/comments?slug=${marketSlug}`
          : `${COMMENTS_API_URL}/comments`;
        
        const response = await fetch(url);
        const data = await response.json();
        
        if (data.success) {
          setComments(data.data);
        }
      } catch (err) {
        console.error('Error fetching comments for sentiment:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchComments();
    
    const interval = setInterval(fetchComments, 5000);
    return () => clearInterval(interval);
  }, [marketSlug]);

  const marketSentiments = useMemo(() => {
    const sentimentMap = new Map<string, MarketSentiment>();
    
    const gradedComments = comments.filter(c => 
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

    // First pass: calculate totals for each market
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

    // Second pass: calculate percentages
    const isMultipleMarkets = marketGroups.size > 1;

    marketTotals.forEach((totals, marketQuestion) => {
      const { yesTotal, noTotal, totalScore, yesCount, noCount } = totals;

      let yesPercentage: number;
      let noPercentage: number;
      let marketPercentage: number;

      if (isMultipleMarkets) {
        // Multiple markets: calculate percentage based on total score relative to all markets
        marketPercentage = grandTotal > 0 ? (totalScore / grandTotal) * 100 : 0;
        // For YES/NO, still show internal distribution
        yesPercentage = totalScore > 0 ? (yesTotal / totalScore) * 100 : 0;
        noPercentage = totalScore > 0 ? (noTotal / totalScore) * 100 : 0;
      } else {
        // Single market: use normal YES vs NO calculation
        yesPercentage = totalScore > 0 ? (yesTotal / totalScore) * 100 : 0;
        noPercentage = totalScore > 0 ? (noTotal / totalScore) * 100 : 0;
        marketPercentage = yesPercentage; // For single market, market percentage = YES percentage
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

    if (onSentimentUpdate) {
      onSentimentUpdate(sentimentMap);
    }

    return sentimentMap;
  }, [comments, onSentimentUpdate]);

  if (loading) {
    return (
      <div style={{ padding: '12px', textAlign: 'center', color: '#6b7280', fontSize: '14px' }}>
        Calculating sentiment...
      </div>
    );
  }

  if (marketSentiments.size === 0) {
    return (
      <div style={{ padding: '12px', textAlign: 'center', color: '#6b7280', fontSize: '14px' }}>
        No AI sentiment data available
      </div>
    );
  }

  const isMultipleMarkets = marketSentiments.size > 1;

  return (
    <div style={{ padding: '16px', background: '#f9fafb', borderRadius: '12px', marginBottom: '16px' }}>
      <h3 style={{ 
        fontSize: '16px', 
        fontWeight: '600', 
        color: '#374151', 
        marginBottom: '12px',
        display: 'flex',
        alignItems: 'center',
        gap: '8px'
      }}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#8b5cf6" strokeWidth="2">
          <path d="M22 12h-4l-3 9L9 3l-3 9H2"/>
        </svg>
        AI Sentiment Analysis
      </h3>
      
      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        {Array.from(marketSentiments.entries()).map(([market, sentiment]) => (
          <div key={market} style={{
            background: 'white',
            padding: '12px',
            borderRadius: '8px',
            border: '1px solid #e5e7eb'
          }}>
            <div style={{ fontSize: '13px', fontWeight: '500', color: '#374151', marginBottom: '8px' }}>
              {market.length > 60 ? market.slice(0, 60) + '...' : market}
            </div>
            
            {isMultipleMarkets && (
              <div style={{ marginBottom: '10px' }}>
                <div style={{ 
                  fontSize: '11px', 
                  color: '#6b7280', 
                  marginBottom: '4px',
                  display: 'flex',
                  justifyContent: 'space-between'
                }}>
                  <span>Market Share</span>
                  <span style={{ fontWeight: '600', color: '#8b5cf6' }}>
                    {sentiment.marketPercentage.toFixed(1)}%
                  </span>
                </div>
                <div style={{ 
                  height: '8px', 
                  background: '#e5e7eb', 
                  borderRadius: '4px',
                  overflow: 'hidden'
                }}>
                  <div style={{
                    width: `${sentiment.marketPercentage}%`,
                    height: '100%',
                    background: 'linear-gradient(90deg, #8b5cf6, #7c3aed)',
                    borderRadius: '4px',
                    transition: 'width 0.3s ease'
                  }} />
                </div>
              </div>
            )}

            <div style={{ display: 'flex', gap: '8px', marginBottom: '6px' }}>
              <div style={{ flex: 1 }}>
                <div style={{ 
                  fontSize: '11px', 
                  color: '#6b7280', 
                  marginBottom: '4px',
                  display: 'flex',
                  justifyContent: 'space-between'
                }}>
                  <span>YES ({sentiment.yesCount} comments)</span>
                  <span style={{ fontWeight: '600', color: '#22c55e' }}>
                    {sentiment.yesPercentage.toFixed(1)}%
                  </span>
                </div>
                <div style={{ 
                  height: '6px', 
                  background: '#e5e7eb', 
                  borderRadius: '3px',
                  overflow: 'hidden'
                }}>
                  <div style={{
                    width: `${sentiment.yesPercentage}%`,
                    height: '100%',
                    background: 'linear-gradient(90deg, #22c55e, #16a34a)',
                    borderRadius: '3px',
                    transition: 'width 0.3s ease'
                  }} />
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '8px' }}>
              <div style={{ flex: 1 }}>
                <div style={{ 
                  fontSize: '11px', 
                  color: '#6b7280', 
                  marginBottom: '4px',
                  display: 'flex',
                  justifyContent: 'space-between'
                }}>
                  <span>NO ({sentiment.noCount} comments)</span>
                  <span style={{ fontWeight: '600', color: '#ef4444' }}>
                    {sentiment.noPercentage.toFixed(1)}%
                  </span>
                </div>
                <div style={{ 
                  height: '6px', 
                  background: '#e5e7eb', 
                  borderRadius: '3px',
                  overflow: 'hidden'
                }}>
                  <div style={{
                    width: `${sentiment.noPercentage}%`,
                    height: '100%',
                    background: 'linear-gradient(90deg, #ef4444, #dc2626)',
                    borderRadius: '3px',
                    transition: 'width 0.3s ease'
                  }} />
                </div>
              </div>
            </div>

            <div style={{ 
              fontSize: '11px', 
              color: '#9ca3af', 
              marginTop: '6px',
              textAlign: 'right'
            }}>
              Total score: {sentiment.totalScore}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default MarketSentimentCalculator;