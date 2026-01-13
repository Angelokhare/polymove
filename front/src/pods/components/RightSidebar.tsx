// components/RightSidebar.tsx - FIXED: Better loading state management
import React, { useState, useCallback, useMemo } from 'react';
import NotificationsList from './NotificationsList';
import CommentsFeed from './CommentsFeed';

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

interface Props {
  marketSlug?: string;
}

// const COMMENTS_API_URL = 'http://localhost:8400/api';

const RightSidebar: React.FC<Props> = React.memo(({ marketSlug }) => {
  const [comments, setComments] = useState<Comment[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isAiGrading, setIsAiGrading] = useState<boolean>(false);

  // Check if we have any AI graded comments
  const hasGradedComments = useMemo(() => {
    return comments.some(c => 
      c.ai_grading && 
      c.ai_grading.grade !== null && 
      c.ai_grading.score_valid === true &&
      (c.ai_grading.position === 'YES' || c.ai_grading.position === 'NO')
    );
  }, [comments]);

  // Callback to receive comments from CommentsFeed
  const handleCommentsUpdate = useCallback((updatedComments: Comment[]) => {
    setComments(updatedComments);
    setIsLoading(false);
  }, []);

  // Callback to receive loading state from CommentsFeed
  const handleLoadingChange = useCallback((loading: boolean) => {
    setIsLoading(loading);
  }, []);

  // Callback to receive AI grading state from CommentsFeed
  const handleAiGradingChange = useCallback((grading: boolean) => {
    setIsAiGrading(grading);
  }, []);

  // NotificationsList should show loading ONLY if:
  // 1. Initial comments are loading (isLoading = true), OR
  // 2. AI is grading AND we don't have any graded comments yet
  const notificationsLoading = isLoading || (isAiGrading && !hasGradedComments);

  return (
    <div className="right-sidebar">
      <NotificationsList comments={comments} isLoading={notificationsLoading} />
      <CommentsFeed 
        marketSlug={marketSlug} 
        onCommentsUpdate={handleCommentsUpdate}
        onLoadingChange={handleLoadingChange}
        onAiGradingChange={handleAiGradingChange}
      />
    </div>
  );
});

export default RightSidebar;