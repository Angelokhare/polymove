// components/CommentsList.tsx - FIXED v2: Use local progress, proper loading state
import React, { useState, useMemo, useCallback } from 'react';
import CommentItem from './CommentItem';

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
  comments: Comment[];
  allComments: Comment[];
  loading: boolean;
  sortOrder: 'recent' | 'oldest' | 'ai_picks';
  isGrading: boolean;
  gradingStatus: GradingStatus | null;
  localGradedCount: number;
  localTotalCount: number;
}

const CommentsList: React.FC<Props> = React.memo(({ 
  comments, allComments, loading, sortOrder, isGrading, gradingStatus,
  // localGradedCount, localTotalCount
}) => {
  const [activeReplyPopup, setActiveReplyPopup] = useState<string | null>(null);
  const [activeGradeReason, setActiveGradeReason] = useState<string | null>(null);

  const displayNameCache = useMemo(() => {
    const cache = new Map<string, string>();
    allComments.forEach(comment => {
      let name = comment.profile.name || comment.profile.username || 
        `${comment.userAddress.slice(0, 6)}...${comment.userAddress.slice(-4)}`;
      if (name.length > 14) name = name.slice(0, 14) + '...';
      cache.set(comment.id, name);
    });
    return cache;
  }, [allComments.length]);

  const timeAgoCache = useMemo(() => {
    const cache = new Map<string, string>();
    const now = Date.now();
    allComments.forEach(comment => {
      const seconds = Math.floor((now - new Date(comment.createdAt).getTime()) / 1000);
      let timeAgo: string;
      if (seconds < 60) timeAgo = `${seconds}s ago`;
      else if (seconds < 3600) timeAgo = `${Math.floor(seconds / 60)}m ago`;
      else if (seconds < 86400) timeAgo = `${Math.floor(seconds / 3600)}h ago`;
      else if (seconds < 604800) timeAgo = `${Math.floor(seconds / 86400)}d ago`;
      else if (seconds < 2592000) timeAgo = `${Math.floor(seconds / 604800)}w ago`;
      else timeAgo = `${Math.floor(seconds / 2592000)}mo ago`;
      cache.set(comment.id, timeAgo);
    });
    return cache;
  }, [allComments.length]);

  const repliesByCommentId = useMemo(() => {
    const map = new Map<string, Comment[]>();
    allComments.forEach(comment => {
      if (comment.parentCommentID) {
        const existing = map.get(comment.parentCommentID) || [];
        map.set(comment.parentCommentID, [...existing, comment]);
      }
    });
    return map;
  }, [allComments.length]);

  const aiGradedComments = useMemo(() => {
    return comments
      .filter(c => c.ai_grading?.grade !== null && c.ai_grading?.score_valid === true)
      .sort((a, b) => (b.ai_grading!.grade || 0) - (a.ai_grading!.grade || 0));
  }, [comments]);

  const handleReplyClick = useCallback((commentId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setActiveReplyPopup(prev => prev === commentId ? null : commentId);
  }, []);

  const handleGradeReasonClick = useCallback((commentId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setActiveGradeReason(prev => prev === commentId ? null : commentId);
  }, []);

  const getGradeColor = (grade: number): string => {
    if (grade >= 7) return '#22c55e';
    if (grade >= 4) return '#eab308';
    return '#ef4444';
  };

  if (loading) {
    return (
      <div className="feed-container">
        <div className="comments-loading"><p>Loading comments...</p></div>
      </div>
    );
  }

  if (comments.length === 0) {
    return (
      <div className="feed-container">
        <div className="comments-empty"><p>No comments yet</p></div>
      </div>
    );
  }

  // AI Picks view
  if (sortOrder === 'ai_picks') {
    // FIXED: Show loading ONLY if isGrading is true AND we have NO graded comments
    if (isGrading && aiGradedComments.length === 0) {
      // Use backend progress if available, otherwise show indeterminate
      const progress = gradingStatus && gradingStatus.total > 0
        ? Math.round((gradingStatus.graded / gradingStatus.total) * 100)
        : 0;
      
      return (
        <div className="feed-container">
          <div style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '40px 20px',
            gap: '16px'
          }}>
            {/* Rotating Spinner */}
            <div style={{ animation: 'spin 1s linear infinite' }}>
              <svg width="48" height="48" viewBox="0 0 50 50">
                <circle cx="25" cy="25" r="20" fill="none" stroke="#e9d5ff" strokeWidth="4" />
                <circle cx="25" cy="25" r="20" fill="none" stroke="#8b5cf6" strokeWidth="4"
                  strokeLinecap="round" strokeDasharray="31.4 94.2" />
              </svg>
            </div>
            
            <p style={{ fontSize: '16px', fontWeight: 600, color: '#8b5cf6', margin: 0 }}>
              Loading...
            </p>
            
            {gradingStatus && gradingStatus.total > 0 && (
              <>
                <div style={{
                  width: '200px',
                  height: '6px',
                  background: '#e9d5ff',
                  borderRadius: '3px',
                  overflow: 'hidden'
                }}>
                  <div style={{
                    width: `${progress}%`,
                    height: '100%',
                    background: 'linear-gradient(90deg, #8b5cf6, #7c3aed)',
                    borderRadius: '3px',
                    transition: 'width 0.3s ease'
                  }} />
                </div>
                <p style={{ fontSize: '13px', color: '#6b7280', margin: 0 }}>
                  {gradingStatus.graded} / {gradingStatus.total} comments ({progress}%)
                </p>
              </>
            )}
          </div>
          
          <style>{`
            @keyframes spin {
              from { transform: rotate(0deg); }
              to { transform: rotate(360deg); }
            }
          `}</style>
        </div>
      );
    }

    // FIXED: If we have graded comments, show them (even if grading is still happening)
    if (aiGradedComments.length === 0) {
      return (
        <div className="feed-container">
          <div className="ai-no-grades">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#9ca3af" strokeWidth="2">
              <circle cx="12" cy="12" r="10"/>
              <line x1="12" y1="8" x2="12" y2="12"/>
              <line x1="12" y1="16" x2="12.01" y2="16"/>
            </svg>
            <p>Nothing to detect</p>
          </div>
        </div>
      );
    }

    // Render graded comments
    return (
      <div className="feed-container">
        {aiGradedComments.map((comment) => {
          const grading = comment.ai_grading!;
          const replies = repliesByCommentId.get(comment.id) || [];
          
          return (
            <div key={comment.id} className="ai-comment-item">
              <div className="comment-header">
                <img 
                  src={comment.profile.profileImage} 
                  alt={displayNameCache.get(comment.id) || 'User'}
                  className="comment-avatar"
                  loading="lazy"
                  onError={(e) => {
                    (e.target as HTMLImageElement).src = `https://ui-avatars.com/api/?name=${encodeURIComponent(displayNameCache.get(comment.id) || 'User')}&background=random&size=128`;
                  }}
                />
                <div className="comment-user-info">
                  <span className="comment-username">{displayNameCache.get(comment.id)}</span>
                  
                  {grading.position && grading.position !== 'NONE' && grading.position !== 'MIXED' && (
                    <span className={`ai-position-badge ${grading.position.toLowerCase() === 'yes' ? 'position-yes' : 'position-no'}`}>
                      <span className="position-outcome">{grading.position}</span>
                      <span className="position-market">
                        {grading.market.length > 30 ? grading.market.slice(0, 30) + '...' : grading.market}
                      </span>
                    </span>
                  )}
                  
                  {comment.position && comment.position !== 'None' && comment.position_question && (
                    <span className={`comment-position ${comment.position.toLowerCase() === 'yes' ? 'position-yes' : 'position-no'}`}>
                      <span className="position-digit">
                        {comment.position_shares ? 
                          (comment.position_shares >= 1e9 ? (comment.position_shares / 1e9).toFixed(1) + 'k'
                            : comment.position_shares >= 1e6 ? Math.floor(comment.position_shares / 1e6).toString()
                            : comment.position_shares >= 1e3 ? Math.floor(comment.position_shares / 1e3).toString()
                            : comment.position_shares.toString()
                          ) : '0'}
                      </span>
                      <span className="position-question">{comment.position_question}</span>
                    </span>
                  )}
                  
                  <span className="comment-time">{timeAgoCache.get(comment.id)}</span>
                </div>
              </div>
              
              <p className="comment-body">{comment.body}</p>
              
              <div className="comment-actions">
                <button className="comment-action-btn">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" stroke="none">
                    <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
                  </svg>
                  {comment.likes > 0 && <span className="action-count">{comment.likes}</span>}
                </button>
                
                <div className="reply-button-container">
                  <button className="comment-action-btn" onClick={(e) => handleReplyClick(comment.id, e)}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    {replies.length > 0 && <span className="action-count">{replies.length}</span>}
                  </button>
                  
                  {activeReplyPopup === comment.id && (
                    <div className="replies-popup">
                      <div className="replies-popup-header">
                        <span className="replies-popup-title">
                          {replies.length === 0 ? 'No Replies' : `${replies.length} ${replies.length === 1 ? 'Reply' : 'Replies'}`}
                        </span>
                      </div>
                      {replies.length > 0 ? (
                        <div className="replies-list">
                          {replies.map((reply) => (
                            <div key={reply.id} className="reply-item">
                              <img src={reply.profile.profileImage} alt="" className="reply-avatar" loading="lazy"
                                onError={(e) => { (e.target as HTMLImageElement).src = `https://ui-avatars.com/api/?name=U&background=random&size=128`; }}
                              />
                              <div className="reply-content">
                                <div className="reply-header">
                                  <span className="reply-username">{displayNameCache.get(reply.id)}</span>
                                  <span className="reply-time">{timeAgoCache.get(reply.id)}</span>
                                </div>
                                <p className="reply-body">{reply.body}</p>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="no-replies-message"><p>No replies yet</p></div>
                      )}
                    </div>
                  )}
                </div>

                <div className="grade-reason-container">
                  <button className="grade-reason-btn" onClick={(e) => handleGradeReasonClick(comment.id, e)} title="Why this grade?">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                      <circle cx="12" cy="12" r="10" strokeWidth="2"/>
                      <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                      <line x1="12" y1="17" x2="12.01" y2="17" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                    </svg>
                  </button>
                  
                  {activeGradeReason === comment.id && (
                    <div className="grade-reason-popup">
                      <div className="grade-reason-header">
                        <span className="grade-reason-title">Grading Reason</span>
                        <span className="grade-reason-confidence">Confidence: {(grading.confidence * 100).toFixed(0)}%</span>
                      </div>
                      <p className="grade-reason-text">{grading.reason}</p>
                    </div>
                  )}
                </div>

                <div className="grade-badge-container">
                  <div className="grade-badge" style={{ backgroundColor: getGradeColor(grading.grade || 0) }} title={`Grade: ${grading.grade}/10`}>
                    {grading.grade}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  // Regular comments view
  return (
    <div className="feed-container">
      {comments.map((comment) => (
        <CommentItem
          key={comment.id}
          comment={comment}
          displayName={displayNameCache.get(comment.id) || 'User'}
          timeAgo={timeAgoCache.get(comment.id) || ''}
          replies={repliesByCommentId.get(comment.id) || []}
          repliesDisplayNames={displayNameCache}
          repliesTimeAgo={timeAgoCache}
          activeReplyPopup={activeReplyPopup}
          onReplyClick={handleReplyClick}
        />
      ))}
    </div>
  );
});

export default CommentsList;