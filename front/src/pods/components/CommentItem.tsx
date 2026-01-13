// components/CommentItem.tsx
import React, { useCallback } from 'react';

interface Comment {
  id: string;
  body: string;
  createdAt: string;
  userAddress: string;
  likes: number;
  profile: {
    name: string | null;
    username: string | null;
    profileImage: string;
  };
  position?: string;
  position_shares?: number;
  position_question?: string;
}

interface Props {
  comment: Comment;
  displayName: string;
  timeAgo: string;
  replies: Comment[];
  repliesDisplayNames: Map<string, string>;
  repliesTimeAgo: Map<string, string>;
  activeReplyPopup: string | null;
  onReplyClick: (id: string, e: React.MouseEvent) => void;
}

const CommentItem = React.memo<Props>(({ 
  comment, displayName, timeAgo, replies, 
  repliesDisplayNames, repliesTimeAgo, activeReplyPopup, onReplyClick 
}) => {
  
  const formatPosition = useCallback(() => {
    if (!comment.position || comment.position === 'None') {
      return null;
    }
    
    const shares = comment.position_shares || 0;
    const outcome = comment.position;
    const question = comment.position_question || '';
    
    const formatShares = (num: number): string => {
      const absNum = Math.abs(num);
      
      if (absNum < 1_000) {
        return num.toString();
      }
    
      if (absNum < 1_000_000) {
        // Thousands → whole number
        return Math.floor(num / 1_000).toString();
      }
    
      if (absNum < 1_000_000_000) {
        // Millions → whole number
        return Math.floor(num / 1_000_000).toString();
      }
    
      // Billions and above → scale to 'k' with 1 decimal
      const val = num / 1_000_000_000;
      return val.toFixed(1) + 'k';
    
    };
    
    const formattedShares = formatShares(shares);
    
    return (
      <span 
        className={`comment-position ${outcome.toLowerCase() === 'yes' ? 'position-yes' : 'position-no'}`}
        title={`${shares.toLocaleString()} shares in ${question}`}
      >
        <span className="position-digit">{formattedShares}</span>
        {question && <span className="position-question">{question}</span>}
      </span>
    );
  }, [comment.position, comment.position_shares, comment.position_question]);
  
  const handleReplyClickLocal = useCallback((e: React.MouseEvent) => {
    onReplyClick(comment.id, e);
  }, [comment.id, onReplyClick]);
  
  return (
    <div className="comment-item">
      <div className="comment-header">
        <img 
          src={comment.profile.profileImage} 
          alt={displayName}
          className="comment-avatar"
          loading="lazy"
          onError={(e) => {
            (e.target as HTMLImageElement).src = `https://ui-avatars.com/api/?name=${encodeURIComponent(displayName)}&background=random&size=128`;
          }}
        />
        <div className="comment-user-info">
          <span className="comment-username">{displayName}</span>
          {formatPosition()}
          <span className="comment-time">{timeAgo}</span>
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
          <button 
            className="comment-action-btn"
            onClick={handleReplyClickLocal}
          >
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
                      <img 
                        src={reply.profile.profileImage}
                        alt={repliesDisplayNames.get(reply.id) || 'User'}
                        className="reply-avatar"
                        loading="lazy"
                        onError={(e) => {
                          (e.target as HTMLImageElement).src = `https://ui-avatars.com/api/?name=${encodeURIComponent(repliesDisplayNames.get(reply.id) || 'User')}&background=random&size=128`;
                        }}
                      />
                      <div className="reply-content">
                        <div className="reply-header">
                          <span className="reply-username">{repliesDisplayNames.get(reply.id)}</span>
                          <span className="reply-time">{repliesTimeAgo.get(reply.id)}</span>
                        </div>
                        <p className="reply-body">{reply.body}</p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="no-replies-message">
                  <p>No replies yet</p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}, (prevProps, nextProps) => {
  // Custom comparison for better performance
  return (
    prevProps.comment.id === nextProps.comment.id &&
    prevProps.comment.likes === nextProps.comment.likes &&
    prevProps.activeReplyPopup === nextProps.activeReplyPopup &&
    prevProps.replies.length === nextProps.replies.length
  );
});

export default CommentItem;