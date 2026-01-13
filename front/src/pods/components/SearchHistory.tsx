import React, { useState, useEffect } from 'react';
import { X, Clock, TrendingUp } from 'lucide-react';

interface SearchHistoryItem {
  id: string;
  title: string;
  slug: string;
  image: string;
  volume: string;
  liquidity: string;
  platform: 'polymarket' | 'kalshi';
  timestamp: number;
}

interface SearchHistoryProps {
  onItemClick: (slug: string) => void;
  searchQuery?: string;
  isVisible: boolean;
}

const STORAGE_KEY = 'polykoe-search-history';

const SearchHistory: React.FC<SearchHistoryProps> = ({ onItemClick, isVisible }) => {
  const [history, setHistory] = useState<SearchHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Load history from localStorage on mount and when visible
  useEffect(() => {
    if (isVisible) {
      loadHistory();
    }
  }, [isVisible]);

  // Listen for updates to search history
  useEffect(() => {
    const handleUpdate = () => {
      console.log('Search history updated, reloading...');
      loadHistory();
    };

    window.addEventListener('search-history-updated', handleUpdate);
    return () => window.removeEventListener('search-history-updated', handleUpdate);
  }, []);

  const loadHistory = () => {
    setLoading(true);
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        setHistory(parsed);
        console.log('✅ Loaded from localStorage:', parsed.length, 'items');
      } else {
        setHistory([]);
        console.log('No history found in localStorage');
      }
    } catch (error) {
      console.error('Error loading search history:', error);
      setHistory([]);
    } finally {
      setLoading(false);
    }
  };

  const removeItem = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const updated = history.filter(item => item.id !== id);
    setHistory(updated);
    
    try {
      if (updated.length > 0) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
        console.log('✅ Removed item from localStorage');
      } else {
        localStorage.removeItem(STORAGE_KEY);
        console.log('✅ Deleted empty history from localStorage');
      }
    } catch (error) {
      console.error('Failed to update localStorage:', error);
    }
  };

  const clearAll = () => {
    setHistory([]);
    try {
      localStorage.removeItem(STORAGE_KEY);
      console.log('✅ Cleared localStorage');
    } catch (error) {
      console.error('Failed to clear localStorage:', error);
    }
  };

  const formatVolume = (volume: string) => {
    const num = parseFloat(volume.replace(/[^0-9.]/g, ''));
    if (isNaN(num)) return volume;
    if (num >= 1000000) return `$${(num / 1000000).toFixed(1)}M`;
    if (num >= 1000) return `$${(num / 1000).toFixed(1)}K`;
    return `$${num.toFixed(0)}`;
  };

  const getLogoPath = (platform: 'polymarket' | 'kalshi') => {
    const currentPath = window.location.pathname;
    const isMarketRoute = currentPath.includes('/market/');
    const basePath = isMarketRoute ? '../logo/' : './logo/';
    return platform === 'polymarket' ? `${basePath}polymarket.jpg` : `${basePath}kalshi.jpg`;
  };

  if (loading) {
    return (
      <div className="search-history-container">
        <div className="search-history-loading">
          <div className="loading-dots">
            <div className="loading-dot"></div>
            <div className="loading-dot"></div>
            <div className="loading-dot"></div>
          </div>
          <span style={{ marginTop: '8px', fontSize: '14px', color: '#6b7280' }}>
            Loading history...
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="search-history-container">
      <div className="search-history-header">
        <div className="search-history-title">
          <Clock size={20} />
          <h3>Recent</h3>
        </div>
        {history.length > 0 && (
          <button className="clear-all-btn" onClick={clearAll}>
            Clear All
          </button>
        )}
      </div>

      {history.length === 0 ? (
        <div className="search-history-empty">
          <Clock size={48} color="#d1d5db" />
          <p>No recent searches</p>
          <span>Search and click on any market to add it to your history</span>
        </div>
      ) : (
        <div className="search-history-list">
          {history.map((item) => (
            <div
              key={item.id}
              className="search-history-item"
              onClick={() => onItemClick(item.slug)}
            >
              <div className="history-item-image">
                <img src={item.image} alt={item.title} />
              </div>
              
              <div className="history-item-content">
                <div className="history-item-header">
                  <h4 className="history-item-title">{item.title}</h4>
                  <button
                    className="remove-item-btn"
                    onClick={(e) => removeItem(item.id, e)}
                    aria-label="Remove from history"
                  >
                    <X size={16} />
                  </button>
                </div>
                
                <div className="history-item-stats">
                  <div className="history-stat">
                    <TrendingUp size={14} />
                    <span>Vol: {formatVolume(item.volume)}</span>
                  </div>
                  <div className="history-stat">
                    <span>Liq: {formatVolume(item.liquidity)}</span>
                  </div>
                  <div className="history-stat">
                    <img 
                      src={getLogoPath(item.platform)}
                      alt={item.platform === 'polymarket' ? 'Polymarket' : 'Kalshi'}
                      style={{
                        width: '16px',
                        height: '16px',
                        borderRadius: '4px',
                        objectFit: 'cover'
                      }}
                    />
                    <span>{item.platform === 'polymarket' ? 'Polymarket' : 'Kalshi'}</span>
                  </div>
                </div>
                
                <div className="history-item-footer">
                  <span className="history-time" style={{justifyContent: "flex-end"}}>
                    {formatTimeAgo(item.timestamp)}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

function formatTimeAgo(timestamp: number): string {
  const seconds = Math.floor((Date.now() - timestamp) / 1000);
  
  if (seconds < 60) return 'Just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  if (seconds < 604800) return `${Math.floor(seconds / 86400)}d ago`;
  return new Date(timestamp).toLocaleDateString();
}

// Export function to add items to history
export const addToSearchHistory = (item: Omit<SearchHistoryItem, 'timestamp'>) => {
  try {
    console.log('📝 Adding to search history:', item);
    
    // Load existing history
    let history: SearchHistoryItem[] = [];
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      history = JSON.parse(stored);
    }
    
    // Check if item already exists (by slug)
    const existingIndex = history.findIndex(h => h.slug === item.slug);
    
    if (existingIndex !== -1) {
      // Item exists - update timestamp and move to top
      const existingItem = history[existingIndex];
      history.splice(existingIndex, 1);
      history.unshift({
        ...existingItem,
        timestamp: Date.now()
      });
      console.log('✅ Updated existing item timestamp');
    } else {
      // New item - add at the beginning
      const newItem = {
        ...item,
        timestamp: Date.now()
      };
      history.unshift(newItem);
      console.log('✅ Added new item');
    }
    
    // Keep only last 20 searches
    history = history.slice(0, 20);
    
    // Save to localStorage
    localStorage.setItem(STORAGE_KEY, JSON.stringify(history));
    console.log('✅ Saved to localStorage');
    
    // Trigger refresh event
    window.dispatchEvent(new CustomEvent('search-history-updated'));
    
    return true;
  } catch (error) {
    console.error('❌ Failed to save search history:', error);
    return false;
  }
};

export default SearchHistory;

// Styles
const styles = `
.search-history-container {
  background: white;
  border-radius: 16px;
  padding: 24px;
  max-width: 800px;
  margin: 0 auto;
}

.search-history-loading {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 60px 20px;
}

.loading-dots {
  display: flex;
  gap: 8px;
}

.loading-dot {
  width: 8px;
  height: 8px;
  background: #351e54;
  border-radius: 50%;
  animation: pulse 1.5s ease-in-out infinite;
}

.loading-dot:nth-child(2) {
  animation-delay: 0.2s;
}

.loading-dot:nth-child(3) {
  animation-delay: 0.4s;
}

@keyframes pulse {
  0%, 100% {
    opacity: 0.3;
    transform: scale(0.8);
  }
  50% {
    opacity: 1;
    transform: scale(1.2);
  }
}

.search-history-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 20px;
  padding-bottom: 16px;
}

.search-history-title {
  display: flex;
  align-items: center;
  gap: 10px;
}

.search-history-title h3 {
  margin: 0;
  font-size: 20px;
  font-weight: 700;
  color: #111827;
}

.search-history-title svg {
  color: #351e54;
}

.clear-all-btn {
  padding: 8px 16px;
  background: #f3f4f6;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  font-size: 14px;
  font-weight: 600;
  color: #6b7280;
  cursor: pointer;
  transition: all 0.2s ease;
}

.clear-all-btn:hover {
  background: #fee2e2;
  border-color: #fecaca;
  color: #dc2626;
}

.search-history-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 60px 20px;
  gap: 12px;
}

.search-history-empty p {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  color: #374151;
}

.search-history-empty span {
  font-size: 14px;
  color: #9ca3af;
  text-align: center;
}

.search-history-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.search-history-item {
  display: flex;
  gap: 16px;
  padding: 16px;
  border-radius: 12px;
  cursor: pointer;
  transition: all 0.2s ease;
}

// .search-history-item:hover {
//   transform: translateY(-2px);
// }

.history-item-image {
  width: 80px;
  height: 80px;
  border-radius: 10px;
  overflow: hidden;
  flex-shrink: 0;
  background: #e5e7eb;
}

.history-item-image img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.history-item-content {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}

.history-item-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
}

.history-item-title {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  color: #111827;
  line-height: 1.4;
  overflow: hidden;
  text-overflow: ellipsis;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}

.remove-item-btn {
  background: white;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: all 0.2s ease;
  flex-shrink: 0;
  color: #6b7280;
  margin-bottom: -20px;
  border: none;
  padding: 0;
}

.remove-item-btn:hover {
  background: #fee2e2;
  border-color: #fecaca;
  color: #dc2626;
  border-radius: 4px;
}

.history-item-stats {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  font-size: 13px;
  color: #6b7280;
}

.history-stat {
  display: flex;
  align-items: center;
  gap: 4px;
}

.history-stat svg {
  color: #351e54;
}

.history-item-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-top: 4px;
}

.history-time {
  font-size: 12px;
  color: #9ca3af;
}

@media (max-width: 650px) {
  .search-history-container {
    border-radius: 0;
    padding: 16px;
  }

  .history-item-image {
    width: 60px;
    height: 60px;
  }

  .search-history-item {
    padding: 12px;
    gap: 12px;
  }

  .history-item-title {
    font-size: 14px;
  }

  .history-item-stats {
    font-size: 12px;
    gap: 8px;
  }
}

@media (max-width: 450px) {
  .history-item-image {
    width: 50px;
    height: 50px;
  }

  .history-item-stats {
    gap: 4px;
  }
}
`;

if (typeof document !== 'undefined') {
  const styleSheet = document.createElement('style');
  styleSheet.textContent = styles;
  document.head.appendChild(styleSheet);
}