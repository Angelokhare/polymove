// components/NotificationsList.tsx - FIXED: Separated loading and empty states
import React, { useMemo } from 'react';

interface Comment {
  id: string;
  userAddress: string;
  profile: {
    name: string | null;
    username: string | null;
    profileImage: string;
  };
  ai_grading?: {
    position: string;
    grade: number | null;
    score_valid: boolean;
  };
}

interface Props {
  comments?: Comment[];
  isLoading?: boolean;
}

const NotificationsList: React.FC<Props> = React.memo(({ comments = [], isLoading = false }) => {
  // Get top 3 users with YES/NO positions from AI grading
  const topUsers = useMemo(() => {
    if (!comments || comments.length === 0) return [];
    
    return comments
      .filter(c => 
        c.ai_grading && 
        c.ai_grading.grade !== null &&
        c.ai_grading.score_valid === true &&
        (c.ai_grading.position === 'YES' || c.ai_grading.position === 'NO')
      )
      .sort((a, b) => (b.ai_grading!.grade || 0) - (a.ai_grading!.grade || 0))
      .slice(0, 3)
      .map(c => {
        let name = c.profile.name || c.profile.username || 
          `${c.userAddress.slice(0, 6)}...${c.userAddress.slice(-4)}`;
        
        const username = c.profile.username || c.profile.name || name;
        
        return {
          id: c.id,
          name: name.length > 12 ? name.slice(0, 12) + '...' : name,
          username: username.length > 12 ? username.slice(0, 12) + '...' : username,
          profileImage: c.profile.profileImage,
          grade: c.ai_grading!.grade || 0
        };
      });
  }, [comments]);

  // Show loading spinner ONLY if actually loading
  if (isLoading) {
    return (
      <div className="narrative-movers">
        <h3 className="subscribe-title">Subscribe to Top Comments</h3>
        
        <div style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '30px 20px',
          gap: '12px'
        }}>
          {/* Rotating Spinner */}
          <div style={{ animation: 'notif-spin 1s linear infinite' }}>
            <svg width="36" height="36" viewBox="0 0 50 50">
              <circle cx="25" cy="25" r="20" fill="none" stroke="#e5e7eb" strokeWidth="4" />
              <circle cx="25" cy="25" r="20" fill="none" stroke="#351e54" strokeWidth="4"
                strokeLinecap="round" strokeDasharray="31.4 94.2" />
            </svg>
          </div>
          <p style={{ fontSize: '14px', color: '#6b7280', margin: 0 }}>
            Finding top users...
          </p>
        </div>
        
        <style>{`
          @keyframes notif-spin {
            from { transform: rotate(0deg); }
            to { transform: rotate(360deg); }
          }
        `}</style>
      </div>
    );
  }

  // Show empty state if no top users found
  if (topUsers.length === 0) {
    return (
      <div className="narrative-movers">
        <h3 className="subscribe-title">Subscribe to Top Comments</h3>
        <div style={{
          padding: '30px 20px',
          textAlign: 'center',
          color: '#6b7280',
          fontSize: '14px'
        }}>
          No top users available yet
        </div>
      </div>
    );
  }

  return (
    <div className="narrative-movers">
      <h3 className="subscribe-title">Subscribe to Top Comments</h3>
      
      <div className="notification-list">
        {topUsers.map((user) => (
          <div key={user.id} className="notification-item">
            <div className="notification-user">
              <div className="notification-avatar">
                <img 
                  src={user.profileImage}
                  alt={user.name}
                  loading="lazy"
                  onError={(e) => {
                    (e.target as HTMLImageElement).src = `https://ui-avatars.com/api/?name=${encodeURIComponent(user.name)}&background=random&size=128`;
                  }}
                />
              </div>
              <div className="notification-info">
                <div className="notification-name">{user.name}</div>
                <div className="notification-handle">@{user.username}</div>
              </div>
            </div>
            <button className="notification-button">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M13.73 21a2 2 0 0 1-3.46 0" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          </div>
        ))}
      </div>
    </div>
  );
});

export default NotificationsList;