// components/CommentsFeed.tsx - Removed market shortening logic
import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import CommentsList from './CommentsList';

interface Comment {
  id: string;
  body: string;
  createdAt: string;
  updatedAt: string;
  parentCommentID: string | null;
  userAddress: string;
  likes: number;
  profile: {
    name: string | null;
    username: string | null;
    bio: string;
    profileImage: string;
    profileImageOptimized: string | null;
  };
  position?: string;
  position_shares?: number;
  position_value?: number;
  position_question?: string;
  ai_grading?: {
    market: string;
    position: string;
    shares_detected: number;
    grade: number | null;
    score_valid: boolean;
    reason: string;
    engagement: { likes: number };
    confidence: number;
  };
}

interface GradingStatus {
  slug: string;
  total: number;
  graded: number;
  cache_size: number;
  graded_storage_size: number;
  currently_grading: string | null;
}

interface Props {
  marketSlug?: string;
  onCommentsUpdate?: (comments: Comment[]) => void;
  onLoadingChange?: (loading: boolean) => void;
  onAiGradingChange?: (grading: boolean) => void;
}

// const COMMENTS_API_URL = 'http://localhost:8400/api';
const COMMENTS_API_URL = 'https://poly-comment-production.up.railway.app/api';

const CommentsFeed: React.FC<Props> = React.memo(({ 
  marketSlug, 
  onCommentsUpdate, 
  onLoadingChange,
  onAiGradingChange 
}) => {
  const [comments, setComments] = useState<Comment[]>([]);
  const [commentsLoading, setCommentsLoading] = useState(true);
  const [sortOrder, setSortOrder] = useState<'recent' | 'oldest' | 'ai_picks'>('recent');
  const [showSortDropdown, setShowSortDropdown] = useState(false);
  const [gradingStatus, setGradingStatus] = useState<GradingStatus | null>(null);
  const [isGrading, setIsGrading] = useState(false);
  const [activeTab, setActiveTab] = useState<'comments' | 'info'>('comments');
  const lastGradedCountRef = useRef(0);
  const pollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const hasCheckedInitialSort = useRef(false);

  const fetchComments = useCallback(async () => {
    try {
      setCommentsLoading(true);
      onLoadingChange?.(true);
      
      const url = marketSlug 
        ? `${COMMENTS_API_URL}/comments?slug=${marketSlug}`
        : `${COMMENTS_API_URL}/comments`;
      
      const response = await fetch(url);
      const data = await response.json();
      
      if (data.success) {
        setComments(data.data);
        onCommentsUpdate?.(data.data);
        console.log(`📥 Fetched ${data.data.length} comments`);

        if (!hasCheckedInitialSort.current) {
          const hasGradedComments = data.data.some((c: Comment) => 
            c.ai_grading?.grade !== null && c.ai_grading?.score_valid === true
          );
          
          if (hasGradedComments) {
            console.log('✅ AI graded comments found, switching to AI Picks');
            setSortOrder('ai_picks');
          }
          hasCheckedInitialSort.current = true;
        }
      }
    } catch (err) {
      console.error('Error fetching comments:', err);
    } finally {
      setCommentsLoading(false);
      onLoadingChange?.(false);
    }
  }, [marketSlug, onCommentsUpdate, onLoadingChange]);

  useEffect(() => {
    setComments([]);
    setCommentsLoading(true);
    onLoadingChange?.(true);
    lastGradedCountRef.current = 0;
    hasCheckedInitialSort.current = false;
    
    fetchComments();
    const interval = setInterval(fetchComments, 5 * 60 * 1000);
    return () => clearInterval(interval);
  }, [marketSlug, fetchComments, onLoadingChange]);

  useEffect(() => {
    const checkStatus = async () => {
      try {
        const url = marketSlug 
          ? `${COMMENTS_API_URL}/grading-status?slug=${marketSlug}`
          : `${COMMENTS_API_URL}/grading-status`;
        
        const response = await fetch(url);
        const data: GradingStatus = await response.json();
        
        setGradingStatus(data);
        
        const isCurrentlyGrading = data.currently_grading !== null;
        const hasUngraded = data.total > data.graded;
        const stillGrading = isCurrentlyGrading || hasUngraded;
        
        setIsGrading(stillGrading);
        onAiGradingChange?.(stillGrading);
        
        if (data.graded > lastGradedCountRef.current) {
          console.log(`🔄 Graded count increased: ${lastGradedCountRef.current} → ${data.graded}, refreshing...`);
          lastGradedCountRef.current = data.graded;
          await fetchComments();
        }
        
        if (!stillGrading && data.graded === data.total && data.total > 0) {
          console.log('✅ Grading complete, stopping poll');
          onAiGradingChange?.(false);
          if (pollIntervalRef.current) {
            clearInterval(pollIntervalRef.current);
            pollIntervalRef.current = null;
          }
        }
      } catch (err) {
        console.error('Error checking grading status:', err);
      }
    };

    checkStatus();
    pollIntervalRef.current = setInterval(checkStatus, 1500);
    
    return () => {
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
        pollIntervalRef.current = null;
      }
    };
  }, [marketSlug, fetchComments, onAiGradingChange]);

  const sortedComments = useMemo(() => {
    const directComments = comments.filter(c => !c.parentCommentID);
    
    if (sortOrder === 'ai_picks') {
      return directComments;
    }
    
    return [...directComments].sort((a, b) => {
      const dateA = new Date(a.createdAt).getTime();
      const dateB = new Date(b.createdAt).getTime();
      return sortOrder === 'oldest' ? dateA - dateB : dateB - dateA;
    });
  }, [comments, sortOrder]);

  const getSortLabel = () => {
    switch (sortOrder) {
      case 'ai_picks': return 'AI Picks';
      case 'oldest': return 'Oldest First';
      default: return 'Most Recent';
    }
  };

  return (
    <div className="social-feed">
      <div className="section-header">
        <div className="tab-switcher">
          <div className={`tab-background ${activeTab === 'comments' ? 'tab-left' : 'tab-right'}`}></div>
          <button 
            className={`tab-button ${activeTab === 'comments' ? 'active' : ''}`}
            onClick={() => setActiveTab('comments')}
          >
            <img src="../logo/polymarket.jpg" style={{ cursor: "pointer" }} alt="Logo" className="option-content-icon" />
            <span>Comments</span>
          </button>
          <button 
            className={`tab-button ${activeTab === 'info' ? 'active' : ''}`}
            onClick={() => setActiveTab('info')}
          >
            <img src="../logo/x.jpg" style={{ cursor: "pointer" }} alt="Logo" className="option-content-icon" />
            <span>X Info</span>
          </button>
        </div>
      </div>

      {activeTab === 'comments' ? (
        <>
          <div className="comments-header">
            <div className="comments-count">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" stroke="#351e54" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <span className="comments-total">{sortedComments.length}</span>
            </div>
            
            <div className="sort-dropdown-container">
              <button 
                className="sort-button"
                onClick={() => setShowSortDropdown(!showSortDropdown)}
              >
                <span className="sort-text">{getSortLabel()}</span>
                <svg 
                  width="16" height="16" viewBox="0 0 24 24" fill="none"
                  style={{ transform: showSortDropdown ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.2s' }}
                >
                  <path d="M6 9l6 6 6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
              
              {showSortDropdown && (
                <div className="sort-dropdown">
                  <button 
                    className={`sort-option ${sortOrder === 'recent' ? 'active' : ''}`}
                    onClick={() => { setSortOrder('recent'); setShowSortDropdown(false); }}
                  >
                    Most Recent
                  </button>
                  <button 
                    className={`sort-option ${sortOrder === 'oldest' ? 'active' : ''}`}
                    onClick={() => { setSortOrder('oldest'); setShowSortDropdown(false); }}
                  >
                    Oldest First
                  </button>
                  <button 
                    className={`sort-option sort-option-ai ${sortOrder === 'ai_picks' ? 'active' : ''}`}
                    onClick={() => {
                      setSortOrder('ai_picks');
                      setShowSortDropdown(false);
                      lastGradedCountRef.current = 0;
                    }}
                  >
                    AI Picks
                  </button>
                </div>
              )}
            </div>
          </div>
          
          <CommentsList 
            comments={sortedComments}
            allComments={comments}
            loading={commentsLoading}
            sortOrder={sortOrder}
            isGrading={isGrading}
            gradingStatus={gradingStatus}
            localGradedCount={0}
            localTotalCount={0}
          />
        </>
      ) : (
        <div className="info-content">
          <div className="info-placeholder">
            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#9ca3af" strokeWidth="2">
              <circle cx="12" cy="12" r="10"/>
              <line x1="12" y1="16" x2="12" y2="12"/>
              <line x1="12" y1="8" x2="12.01" y2="8"/>
            </svg>
            <p>X Info content coming soon</p>
          </div>
        </div>
      )}

      <div className="feed-footer"></div>
    </div>
  );
});

export default CommentsFeed;